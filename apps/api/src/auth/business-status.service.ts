import { Injectable, Logger, ServiceUnavailableException, UnprocessableEntityException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { BusinessStatusResponse } from '../interfaces/business-status.interface.js';

// 국세청 사업자등록 상태조회로 가입하려는 사업자가 계속사업자인지 확인한다
// 번호의 실제 주인인지는 확인하지 못하므로 회사를 인증됨(bizVerifiedAt)으로 표시하지 않는다
@Injectable()
export class BusinessStatusService {
  // 국세청이 응답하지 않아도 가입 요청이 끝없이 걸려 있지 않게 한다
  static readonly TIMEOUT_MS = 10_000;

  private readonly logger = new Logger(BusinessStatusService.name);
  private readonly serviceKey: string | undefined;
  private readonly statusUrl: string;

  constructor(config: ConfigService) {
    this.serviceKey = config.get<string>('NTS_SERVICE_KEY') || undefined;
    this.statusUrl = config.getOrThrow<string>('NTS_STATUS_URL');
    if (!this.serviceKey) this.logger.warn('NTS_SERVICE_KEY가 없어 사업자 상태조회를 건너뜁니다');
  }

  // 계속사업자가 아니면 422, 국세청 조회에 실패하면 503
  async assertActive(businessRegistrationNo: string): Promise<void> {
    if (!this.serviceKey) return;

    let code: string | undefined;
    try {
      code = await this.fetchStatusCode(this.serviceKey, businessRegistrationNo);
    } catch (e) {
      this.logger.error(`사업자 상태조회 실패: ${String(e)}`);
      throw new ServiceUnavailableException('사업자 상태를 확인할 수 없습니다. 잠시 후 다시 시도하세요');
    }
    if (code === '01') return;
    if (code === '02') throw new UnprocessableEntityException('휴업 중인 사업자는 가입할 수 없습니다');
    if (code === '03') throw new UnprocessableEntityException('폐업한 사업자는 가입할 수 없습니다');
    throw new UnprocessableEntityException('국세청에 등록되지 않은 사업자등록번호입니다');
  }

  // 상태 코드를 돌려준다. 국세청에 없는 번호면 빈 문자열
  private async fetchStatusCode(serviceKey: string, businessRegistrationNo: string): Promise<string | undefined> {
    const res = await fetch(`${this.statusUrl}?serviceKey=${encodeURIComponent(serviceKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ b_no: [businessRegistrationNo] }),
      signal: AbortSignal.timeout(BusinessStatusService.TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = (await res.json()) as BusinessStatusResponse;
    if (body.status_code !== 'OK') throw new Error(`status_code ${body.status_code}`);
    return body.data?.find((d) => d.b_no === businessRegistrationNo)?.b_stt_cd;
  }
}
