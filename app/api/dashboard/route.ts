// app/api/dashboard/route.ts
// GET /api/dashboard?period=weekly|monthly|quarterly
//
// 이 화면의 유일한 API다. KPI 4개와 차트 3개를 **한 번에** 돌려준다.
// 카드마다·차트마다 따로 부르지 않는다 (부록 A 규칙 4).

import { NextResponse } from "next/server";
import { getDashboardData } from "@/lib/data-source";
import type { Period } from "@/lib/types";

const PERIODS = ["weekly", "monthly", "quarterly"] as const;

/** 기본값. period가 없거나 이상하면 이걸로 본다 */
const DEFAULT_PERIOD: Period = "weekly";

function isPeriod(value: string | null): value is Period {
  return value !== null && (PERIODS as readonly string[]).includes(value);
}

export async function GET(request: Request) {
  const raw = new URL(request.url).searchParams.get("period");

  /*
    이상한 값이 와도 에러를 내지 않고 기본값으로 본다.
    프론트는 Period 타입에 묶여 세 값만 보내지만, 주소창은 누구나 고칠 수 있다.
    (?period=yearly 하나로 화면이 죽으면 안 된다)
  */
  const period = isPeriod(raw) ? raw : DEFAULT_PERIOD;

  const response = await getDashboardData(period);

  /*
    상태 코드는 모니터링용 참고값이다.
    본문은 성공·실패와 무관하게 항상 DashboardResponse 모양이고,
    **프론트는 상태 코드가 아니라 본문의 error 필드로 분기한다** (부록 A-4).
  */
  return NextResponse.json(response, {
    status: response.error === null ? 200 : 502,
    // 대시보드는 늘 최신을 봐야 한다. 중간에서 캐시하지 않는다
    headers: { "Cache-Control": "no-store" },
  });
}
