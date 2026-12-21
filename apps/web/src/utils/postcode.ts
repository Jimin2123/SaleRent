import type { PostcodeResult } from '@/hooks/usePostcode';

type SavedAddress = Record<keyof PostcodeResult, string | null>;

// 저장된 주소(거래처·장소)를 우편번호 검색 결과 모양으로 바꾼다. 주소가 없으면 null
export function savedPostcode(saved: SavedAddress): PostcodeResult | null {
  if (!saved.zonecode || !saved.address) return null;
  return {
    zonecode: saved.zonecode,
    address: saved.address,
    roadAddress: saved.roadAddress ?? '',
    jibunAddress: saved.jibunAddress ?? '',
    buildingName: saved.buildingName ?? '',
  };
}
