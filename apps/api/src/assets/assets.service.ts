import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';

import type { Asset, Prisma } from '../generated/prisma/client.js';
import type { AssetList, AssetWithProduct } from '../interfaces/asset.interface.js';
import type { AuthMember } from '../interfaces/auth.interface.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { isUniqueViolation, jsonOrDbNull, toDate } from '../utils/prisma.util.js';
import { CreateAssetDto } from './dto/create-asset.dto.js';
import { ListAssetsDto } from './dto/list-assets.dto.js';
import { UpdateAssetDto } from './dto/update-asset.dto.js';

// 장비 한 대씩. 모든 조회·수정은 companyId로 범위를 좁히고, 다른 회사 자산은 404
@Injectable()
export class AssetsService {
  // 자동 관리번호: AS-00001부터 회사마다 하나씩 올린다
  private static readonly AUTO_PREFIX = 'AS-';
  private static readonly AUTO_DIGITS = 5;
  // 동시에 등록해 같은 번호가 나오면 다시 뽑는 횟수
  private static readonly AUTO_RETRIES = 3;

  private static readonly INCLUDE = {
    product: { select: { id: true, name: true, spec: true, productType: true } },
    purchasedFromPartner: { select: { id: true, name: true } },
  } satisfies Prisma.AssetInclude;

  constructor(private readonly prisma: PrismaService) {}

  // 최초 등록 이력을 함께 남긴다
  async create(member: AuthMember, dto: CreateAssetDto): Promise<AssetWithProduct> {
    const { companyId } = member;
    const product = await this.prisma.product.findFirst({ where: { id: dto.productId, companyId } });
    if (!product) throw new NotFoundException('품목을 찾을 수 없습니다');
    if (product.trackingType !== 'SERIAL') throw new BadRequestException('한 대씩 관리하는 품목만 자산으로 등록합니다');
    if (product.status !== 'ACTIVE') throw new BadRequestException('단종한 품목은 새로 등록할 수 없습니다');
    await this.assertPartner(companyId, dto.purchasedFromPartnerId);

    const { status = 'AVAILABLE', assetNo, ...rest } = dto;
    for (let attempt = 1; ; attempt++) {
      const no = assetNo || (await this.nextAssetNo(companyId));
      try {
        return await this.prisma.$transaction(async (tx) => {
          const asset = await tx.asset.create({
            data: {
              ...rest,
              ...this.normalize(rest),
              assetNo: no,
              status,
              companyId,
            },
            include: AssetsService.INCLUDE,
          });
          await tx.assetStatusHistory.create({
            data: {
              assetId: asset.id,
              companyId,
              toStatus: status,
              sourceType: 'MANUAL',
              reason: '최초 등록',
              actorMemberId: member.memberId,
            },
          });
          await this.updateLastPurchasePrice(tx, asset);
          return asset;
        });
      } catch (e) {
        // 자동 번호가 겹치면 다시 뽑는다
        if (!assetNo && attempt < AssetsService.AUTO_RETRIES && isUniqueViolation(e, 'uk_assets_company_asset_no')) {
          continue;
        }
        this.rethrowDuplicate(e);
      }
    }
  }

  async list(companyId: string, query: ListAssetsDto): Promise<AssetList> {
    const where: Prisma.AssetWhereInput = {
      companyId,
      productId: query.productId,
      status: query.status,
      ...(query.rentable && {
        product: { isRentable: true },
        NOT: { status: { in: ['SOLD' as const, 'DISPOSED' as const] } },
      }),
      ...(query.q && {
        OR: [
          { assetNo: { contains: query.q, mode: 'insensitive' as const } },
          { serialNo: { contains: query.q, mode: 'insensitive' as const } },
          { product: { name: { contains: query.q, mode: 'insensitive' as const } } },
        ],
      }),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.asset.findMany({
        where,
        include: AssetsService.INCLUDE,
        orderBy: { assetNo: 'asc' },
        skip: (query.page - 1) * query.size,
        take: query.size,
      }),
      this.prisma.asset.count({ where }),
    ]);
    return { items, total, page: query.page, size: query.size };
  }

  async get(companyId: string, id: string): Promise<AssetWithProduct> {
    const asset = await this.prisma.asset.findFirst({ where: { id, companyId }, include: AssetsService.INCLUDE });
    if (!asset) throw new NotFoundException('자산을 찾을 수 없습니다');
    return asset;
  }

  async update(companyId: string, id: string, dto: UpdateAssetDto): Promise<AssetWithProduct> {
    await this.findOwn(companyId, id);
    await this.assertPartner(companyId, dto.purchasedFromPartnerId);
    return this.prisma.asset
      .update({ where: { id }, data: { ...dto, ...this.normalize(dto) }, include: AssetsService.INCLUDE })
      .catch((e: unknown) => this.rethrowDuplicate(e));
  }

  // 이 회사 자산이 아니면 404. 상태 변경도 이걸로 회사 범위를 좁힌다
  async findOwn(companyId: string, id: string): Promise<Asset> {
    const asset = await this.prisma.asset.findFirst({ where: { id, companyId } });
    if (!asset) throw new NotFoundException('자산을 찾을 수 없습니다');
    return asset;
  }

  // 매입가를 적은 장비면 품목의 최종매입단가로 쓴다. 더 나중에 산 장비가 있으면 그대로 둔다
  private async updateLastPurchasePrice(
    tx: Prisma.TransactionClient,
    { id, productId, purchasePrice, purchasedAt }: Asset,
  ) {
    if (purchasePrice === null) return;
    const newer =
      purchasedAt &&
      (await tx.asset.findFirst({
        where: { productId, id: { not: id }, purchasePrice: { not: null }, purchasedAt: { gt: purchasedAt } },
        select: { id: true },
      }));
    if (!newer) await tx.product.update({ where: { id: productId }, data: { lastPurchasePrice: purchasePrice } });
  }

  // DB에 맞게 바꾼다: 빈 시리얼은 모름(null), 날짜 문자열은 Date, Json null은 DB NULL
  private normalize(dto: Pick<UpdateAssetDto, 'serialNo' | 'purchasedAt' | 'specs'>) {
    return {
      serialNo: dto.serialNo === '' ? null : dto.serialNo,
      purchasedAt: toDate(dto.purchasedAt),
      specs: jsonOrDbNull(dto.specs) as Prisma.InputJsonValue | typeof Prisma.DbNull | undefined,
    };
  }

  // 지금 쓰인 가장 큰 자동 번호 + 1. 직접 넣은 다른 형식의 번호는 건너뛴다
  // 위치 값은 ::int로 못 박는다. 문자열로 넘어가면 substring이 정규식 형태로 동작해 늘 NULL이 된다
  private async nextAssetNo(companyId: string): Promise<string> {
    const { AUTO_PREFIX: prefix, AUTO_DIGITS: digits } = AssetsService;
    const [row] = await this.prisma.$queryRaw<{ max: number | null }[]>`
      SELECT max(substring(asset_no from ${prefix.length + 1}::int)::int) AS max
      FROM assets
      WHERE company_id = ${companyId}::uuid AND asset_no ~ ${`^${prefix}[0-9]+$`}`;
    return `${prefix}${String((row?.max ?? 0) + 1).padStart(digits, '0')}`;
  }

  // 매입처는 이 회사 거래처만. 비우는 것(null)은 언제나 된다
  private async assertPartner(companyId: string, partnerId: string | null | undefined) {
    if (!partnerId) return;
    const partner = await this.prisma.partner.findFirst({ where: { id: partnerId, companyId }, select: { id: true } });
    if (!partner) throw new BadRequestException('이 회사 거래처만 매입처로 정할 수 있습니다');
  }

  private rethrowDuplicate(e: unknown): never {
    if (isUniqueViolation(e, 'uk_assets_company_asset_no')) {
      throw new ConflictException('같은 관리번호의 자산이 이미 있습니다');
    }
    if (isUniqueViolation(e, 'uk_assets_product_serial')) {
      throw new ConflictException('같은 품목에 같은 시리얼의 자산이 이미 있습니다');
    }
    throw e;
  }
}
