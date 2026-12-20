// 카카오(다음) 우편번호 서비스에서 쓰는 부분만 선언
// https://postcode.map.kakao.com/guide

interface KakaoPostcodeData {
  zonecode: string;
  roadAddress: string;
  jibunAddress: string;
  buildingName: string;
  userSelectedType: 'R' | 'J';
}

interface KakaoPostcodeOptions {
  oncomplete: (data: KakaoPostcodeData) => void;
}

interface Window {
  kakao?: {
    Postcode: new (options: KakaoPostcodeOptions) => { open: () => void };
  };
}
