import type { Company } from '../generated/prisma/client.js';

// 새 계약에 처음 채우는 점검 주기(개월). null이면 점검하지 않는다
export type InspectionSettings = Pick<Company, 'inspectionMonths'>;
