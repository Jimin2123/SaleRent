import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';

import type { Prisma } from '../generated/prisma/client.js';
import type { AssetStatus } from '../generated/prisma/enums.js';
import type { AssetHistoryItem, AssetWithProduct } from '../interfaces/asset.interface.js';
import type { AuthMember } from '../interfaces/auth.interface.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AssetsService } from './assets.service.js';
import { ChangeAssetStatusDto } from './dto/change-asset-status.dto.js';
import { RevertAssetHistoryDto } from './dto/revert-asset-history.dto.js';

// 화면에서 직접 하는 상태 변경과 그 정정, 계약의 출고·반납으로 바뀌는 상태. 바꿀 때마다 이력을 한 줄씩 쌓는다 (수정·삭제 없음)
// 자산 행을 잠그고 바꿔서, 동시에 바꿔도 자산 상태와 마지막 이력이 어긋나지 않는다
@Injectable()
export class AssetStatusService {
  // 지금 상태 → 직접 바꿀 수 있는 상태. 임대중·판매완료·폐기에서는 직접 바꿀 수 없다 (폐기 취소는 정정으로)
  private static readonly MANUAL_TRANSITIONS: Partial<Record<AssetStatus, AssetStatus[]>> = {
    AVAILABLE: ['INSPECTING', 'DISPOSED'],
    INSPECTING: ['AVAILABLE', 'DISPOSED'],
  };

  // 매니저 이상만 할 수 있는 변경
  private static readonly MANAGER_ONLY: AssetStatus[] = ['DISPOSED'];

  private static readonly HISTORY_INCLUDE = {
    actorMember: { select: { id: true, user: { select: { name: true } } } },
    revertedBy: { select: { id: true } },
  } satisfies Prisma.AssetStatusHistoryInclude;

  constructor(
    private readonly prisma: PrismaService,
    private readonly assets: AssetsService,
  ) {}

  async change(member: AuthMember, assetId: string, dto: ChangeAssetStatusDto): Promise<AssetWithProduct> {
    if (AssetStatusService.MANAGER_ONLY.includes(dto.status) && member.role === 'STAFF') {
      throw new ForbiddenException('폐기는 매니저 이상만 할 수 있습니다');
    }
    await this.prisma.$transaction(async (tx) => {
      const current = await this.lockStatus(tx, member.companyId, assetId);
      if (!AssetStatusService.MANUAL_TRANSITIONS[current]?.includes(dto.status)) {
        throw new BadRequestException('지금 상태에서는 이 상태로 바꿀 수 없습니다');
      }
      await this.record(tx, member, assetId, current, dto.status, { reason: dto.reason });
    });
    return this.assets.get(member.companyId, assetId);
  }

  // 최신순
  async histories(companyId: string, assetId: string): Promise<AssetHistoryItem[]> {
    await this.assets.findOwn(companyId, assetId);
    return this.prisma.assetStatusHistory.findMany({
      where: { assetId, companyId },
      include: AssetStatusService.HISTORY_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
  }

  // 마지막 직접 변경을 되돌린다. 이력은 지우지 않고 되돌린 줄을 새로 남긴다
  async revert(
    member: AuthMember,
    assetId: string,
    historyId: string,
    dto: RevertAssetHistoryDto,
  ): Promise<AssetWithProduct> {
    await this.prisma.$transaction(async (tx) => {
      const current = await this.lockStatus(tx, member.companyId, assetId);
      const target = await tx.assetStatusHistory.findFirst({
        where: { id: historyId, assetId },
        include: { revertedBy: { select: { id: true } } },
      });
      if (!target) throw new NotFoundException('이력을 찾을 수 없습니다');
      const latest = await tx.assetStatusHistory.findFirst({
        where: { assetId },
        orderBy: { createdAt: 'desc' },
        select: { id: true },
      });
      if (latest?.id !== target.id) throw new BadRequestException('마지막 변경만 정정할 수 있습니다');
      if (target.fromStatus === null) throw new BadRequestException('최초 등록은 정정할 수 없습니다');
      if (target.sourceType !== 'MANUAL') throw new BadRequestException('계약·판매에서 바뀐 상태는 정정할 수 없습니다');
      if (target.revertsId || target.revertedBy) throw new BadRequestException('이미 정정한 변경입니다');
      await this.record(tx, member, assetId, current, target.fromStatus, {
        reason: dto.reason,
        revertsId: target.id,
      });
    });
    return this.assets.get(member.companyId, assetId);
  }

  // 계약의 출고·반납으로 상태를 바꾼다. 지금 상태가 from이 아니면 error 문구로 400
  async changeByContract(
    tx: Prisma.TransactionClient,
    member: AuthMember,
    assetId: string,
    change: { from: AssetStatus; to: AssetStatus; contractId: string; reason: string; error: string },
  ) {
    const current = await this.lockStatus(tx, member.companyId, assetId);
    if (current !== change.from) throw new BadRequestException(change.error);
    await this.record(tx, member, assetId, current, change.to, {
      reason: change.reason,
      contractId: change.contractId,
    });
  }

  // 계약의 출고를 취소해 출고 전 상태로 되돌린다. 임대중에는 다른 변경이 없어서 마지막 이력이 그 출고다
  async revertByContract(
    tx: Prisma.TransactionClient,
    member: AuthMember,
    assetId: string,
    { contractId, reason }: { contractId: string; reason: string },
  ) {
    const current = await this.lockStatus(tx, member.companyId, assetId);
    const target = await tx.assetStatusHistory.findFirst({ where: { assetId }, orderBy: { createdAt: 'desc' } });
    if (current !== 'RENTED' || !target?.fromStatus || target.sourceId !== contractId) {
      throw new BadRequestException('이 계약으로 출고한 장비가 아닙니다');
    }
    await this.record(tx, member, assetId, current, target.fromStatus, { reason, contractId, revertsId: target.id });
  }

  // 여러 자산을 id 순으로 잠근다. 한 번에 두 대를 바꿀 때 먼저 부른다
  async lock(tx: Prisma.TransactionClient, companyId: string, assetIds: string[]) {
    for (const id of [...assetIds].sort()) await this.lockStatus(tx, companyId, id);
  }

  // 자산 행을 잠그고 지금 상태를 읽는다. 다른 회사 자산이면 404
  private async lockStatus(tx: Prisma.TransactionClient, companyId: string, assetId: string): Promise<AssetStatus> {
    const [row] = await tx.$queryRaw<{ status: AssetStatus }[]>`
      SELECT status FROM assets WHERE id = ${assetId}::uuid AND company_id = ${companyId}::uuid FOR UPDATE`;
    if (!row) throw new NotFoundException('자산을 찾을 수 없습니다');
    return row.status;
  }

  // contractId가 있으면 계약에서, 없으면 화면에서 직접 바꾼 이력으로 남긴다
  private async record(
    tx: Prisma.TransactionClient,
    member: AuthMember,
    assetId: string,
    fromStatus: AssetStatus,
    toStatus: AssetStatus,
    extra: { reason?: string; revertsId?: string; contractId?: string },
  ) {
    await tx.asset.update({ where: { id: assetId }, data: { status: toStatus } });
    await tx.assetStatusHistory.create({
      data: {
        assetId,
        companyId: member.companyId,
        fromStatus,
        toStatus,
        sourceType: extra.contractId ? 'RENTAL_CONTRACT' : 'MANUAL',
        sourceId: extra.contractId,
        reason: extra.reason || null,
        revertsId: extra.revertsId,
        actorMemberId: member.memberId,
      },
    });
  }
}
