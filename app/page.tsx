/*
  대시보드 페이지 (서버 컴포넌트).

  하는 일은 하나뿐이다: **첫 데이터를 서버에서 미리 채워** 화면에 넘긴다.
  비워두고 브라우저에서 채우면, 자바스크립트가 도착할 때까지 빈 화면이 보인다.

  첫 조회는 API를 거치지 않고 데이터 소스를 직접 부른다.
  서버가 자기 자신에게 HTTP 요청을 보낼 이유가 없기 때문이다.
  이후 기간 변경·새로고침은 브라우저가 /api/dashboard 를 부른다 (DashboardView).
*/

import DashboardView from "@/components/DashboardView";
import { getDashboardData } from "@/lib/data-source";
import type { Period } from "@/lib/types";

/** 첫 화면의 기본 기간 */
const INITIAL_PERIOD: Period = "weekly";

export default async function Home() {
  const initial = await getDashboardData(INITIAL_PERIOD);

  return (
    <DashboardView
      initialPeriod={INITIAL_PERIOD}
      initialPayload={initial.data}
      initialError={initial.error}
    />
  );
}
