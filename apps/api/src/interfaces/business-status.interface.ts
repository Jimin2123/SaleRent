// 국세청 사업자 상태조회 응답 (https://www.data.go.kr/data/15081808/openapi.do)
export interface BusinessStatusResponse {
  status_code?: string;
  data?: {
    b_no: string;
    // 01 계속사업자, 02 휴업자, 03 폐업자. 국세청에 없는 번호면 빈 문자열
    b_stt_cd: string;
  }[];
}
