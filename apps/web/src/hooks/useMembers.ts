import { useEffect, useState } from 'react';

import { api } from '@/api/client';
import type { Member } from '@/api/members';

// 퇴사자를 뺀 직원 목록 (담당 직원 고르기·필터용). 못 불러오면 빈 목록으로 둔다
function useMembers() {
  const [members, setMembers] = useState<Member[]>([]);

  useEffect(() => {
    let ignore = false;
    api
      .get<Member[]>('/members')
      .then(({ data }) => {
        if (!ignore) setMembers(data);
      })
      .catch(() => {});
    return () => {
      ignore = true;
    };
  }, []);

  return members;
}

export default useMembers;
