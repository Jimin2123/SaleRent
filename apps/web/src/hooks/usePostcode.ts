import { useCallback, useEffect } from 'react';

export interface PostcodeResult {
  zonecode: string;
  address: string; // 사용자가 고른 주소 (도로명 또는 지번)
  roadAddress: string;
  jibunAddress: string;
  buildingName: string;
}

// 카카오 우편번호 팝업을 여는 함수를 돌려준다
function usePostcode(onSelect: (result: PostcodeResult) => void) {
  // 클릭 시점에 스크립트가 로드돼 있어야 팝업 차단을 피할 수 있어 미리 받는다
  useEffect(() => {
    void loadPostcodeScript();
  }, []);

  return useCallback(async () => {
    await loadPostcodeScript();
    const { Postcode } = window.kakao!;

    new Postcode({
      oncomplete: (data) => {
        onSelect({
          zonecode: data.zonecode,
          address: data.userSelectedType === 'R' ? data.roadAddress : data.jibunAddress,
          roadAddress: data.roadAddress,
          jibunAddress: data.jibunAddress,
          buildingName: data.buildingName,
        });
      },
    }).open();
  }, [onSelect]);
}

export default usePostcode;

let scriptPromise: Promise<void> | undefined;

// 스크립트는 앱 전체에서 한 번만 로드한다
function loadPostcodeScript() {
  scriptPromise ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js';
    script.onload = () => resolve();
    script.onerror = () => {
      scriptPromise = undefined;
      reject(new Error('우편번호 스크립트를 불러오지 못했습니다'));
    };
    document.head.append(script);
  });
  return scriptPromise;
}
