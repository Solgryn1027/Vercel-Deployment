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

/*
  ⚠️ 이 줄이 없으면 Next.js가 **빌드 시점에 HTML을 구워** 정적 파일로 서빙한다.
     그러면 배포된 화면이 영원히 '빌드할 때의 데이터'를 보여준다 —
     DB를 고쳐도, DATA_SOURCE를 바꿔도 첫 화면은 그대로다.
     매출은 계속 바뀌는 값이므로 요청마다 새로 그려야 한다.
     (실제로 이 문제를 겪었다: Supabase가 죽었는데도 화면엔 옛 Mock 데이터가 떴다)
*/
export const dynamic = "force-dynamic";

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
