/**
 * KpiIcons — KPI 카드 4장의 아이콘
 *
 * 뜻은 각각 ₩(총매출) · 사람(신규가입) · 상승 그래프(활성사용자) · 과녁(전환율)이다.
 *
 * 왜 이모지(₩ 👤 📈 🎯)를 쓰지 않았나:
 *   이모지는 자기 색을 갖고 있다. 📈은 초록·파랑, 🎯은 빨강·흰색이라
 *   CSS로 바꿀 수 없다 — "토큰 외 색상 금지" 규칙을 어기게 되고,
 *   다크모드에서도 색이 그대로라 배경과 따로 논다.
 *   그래서 같은 뜻을 선으로 그리고 currentColor로 칠한다.
 *   → 부모의 글자색(토큰)을 그대로 따라가고, 다크모드도 자동으로 대응된다.
 *
 * 아이콘은 장식이다. 뜻은 옆의 글자가 전달하므로 낭독기는 읽지 않는다.
 */

import type { ReactNode } from "react";
import type { KpiId } from "@/lib/types";

/** 선으로만 그린다. 색은 부모가 정한다 (currentColor) */
const strokeIcon = {
  width: 18,
  height: 18,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

/** ₩ — 총매출 */
function WonIcon() {
  return (
    <svg {...strokeIcon}>
      {/* 원화 기호의 두 다리와 가운데 획 */}
      <path d="M4 6l3.5 11L12 8l4.5 9L20 6" />
      {/* ₩를 가로지르는 두 줄 */}
      <path d="M3.5 11h17M3.5 14.5h17" />
    </svg>
  );
}

/** 👤 — 신규가입 */
function UserIcon() {
  return (
    <svg {...strokeIcon}>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20a7 7 0 0 1 14 0" />
    </svg>
  );
}

/** 📈 — 활성사용자 (우상향 꺾은선 + 화살촉) */
function TrendUpIcon() {
  return (
    <svg {...strokeIcon}>
      {/* 왼쪽 아래에서 오른쪽 위로 올라가는 선 */}
      <path d="M3 17l5.5-5.5 3.5 3.5L21 6" />
      {/* 오른쪽 끝 화살촉 */}
      <path d="M15.5 6H21v5.5" />
    </svg>
  );
}

/** 🎯 — 전환율 */
function TargetIcon() {
  return (
    <svg {...strokeIcon}>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="3.5" />
      <path d="M12 4v2M12 18v2M4 12h2M18 12h2" />
    </svg>
  );
}

/** KPI 종류별 아이콘. 지표가 늘면 여기만 고친다 */
export const KPI_ICON: Record<KpiId, ReactNode> = {
  revenue: <WonIcon />,
  signups: <UserIcon />,
  activeUsers: <TrendUpIcon />,
  conversionRate: <TargetIcon />,
};
