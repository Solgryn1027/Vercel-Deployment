// lib/insights.ts
// 차트 옆에 띄울 짧은 해설을 만든다.
//
// ── 지금은 규칙 기반이다 ───────────────────────────────────────
// "매출이 전월 대비 얼마 변했나" 같은 뻔한 규칙 몇 개로 문장을 만든다.
// 문장 틀은 목업이지만 **숫자는 진짜다** — 화면의 payload에서 그대로 뽑는다.
// 가짜 숫자를 적어두면 옆의 차트와 어긋나서, 보는 사람이 둘 중
// 무엇을 믿어야 할지 몰라 화면 전체를 못 믿게 된다.
//
// ── 나중에 AI로 바꿀 때 ────────────────────────────────────────
// buildInsights 하나만 AI 호출로 바꾸면 된다. Insight 모양만 지키면
// InsightPanel은 손대지 않는다.
//
// ⚠️ 그때 두 가지가 함께 바뀌어야 한다:
//   1. AI 호출은 **서버에서** 해야 한다 (API 키가 브라우저로 나가면 안 된다).
//      → 이 파일은 lib/data-source.ts 쪽으로 옮기고, insights를 API 응답에 실어 보낸다
//   2. 그러면 응답 모양이 바뀌므로 **PRD 부록 A(계약)를 먼저 고친다**

import { formatRatio } from "./formatters";
import type { DashboardPayload } from "./types";

/** 문장의 성격. 색을 고르는 데만 쓴다 (뜻은 문장이 전달한다) */
export type InsightTone = "positive" | "negative" | "neutral";

export type Insight = {
  id: string;
  /** 화면에 그대로 찍는 한 문장 */
  text: string;
  tone: InsightTone;
};

/** 부호를 붙인 퍼센트. 8.1 → "+8.1%" / -1.2 → "-1.2%" */
function signed(value: number): string {
  return `${value > 0 ? "+" : ""}${value.toFixed(1)}%`;
}

/**
 * 낱말 끝에 받침이 있는지 본다.
 * 한글 한 글자는 (초성·중성·종성)이 한 덩어리라, 종성 자리가 비었는지로 알 수 있다.
 */
function hasFinalConsonant(word: string): boolean {
  const last = word.charCodeAt(word.length - 1);

  // 한글 음절(가~힣) 범위가 아니면 받침을 따질 수 없다
  if (last < 0xac00 || last > 0xd7a3) {
    return false;
  }

  return (last - 0xac00) % 28 !== 0;
}

/**
 * 낱말에 맞는 조사를 붙인다.
 *   "신규가입" + 이/가 → "신규가입이"   (받침 ㅂ 있음)
 *   "활성사용자" + 이/가 → "활성사용자가" (받침 없음)
 *
 * 이걸 안 하면 "활성사용자이 늘었습니다" 같은 문장이 나온다.
 */
function withJosa(word: string, withBatchim: string, without: string): string {
  return `${word}${hasFinalConsonant(word) ? withBatchim : without}`;
}

function toneOf(value: number): InsightTone {
  if (value > 0) {
    return "positive";
  }
  if (value < 0) {
    return "negative";
  }
  return "neutral";
}

/** 라인 차트의 마지막 두 점을 비교한다 — "12월 매출, 전월 대비 -3.5%" */
function trendInsight(payload: DashboardPayload): Insight | null {
  const points = payload.monthly;

  // 점이 2개는 있어야 '전월 대비'를 말할 수 있다.
  // 길이를 재는 것만으로는 부족하다 — 꺼낸 값이 정말 있는지 확인한다
  const last = points.at(-1);
  const before = points.at(-2);

  if (last === undefined || before === undefined) {
    return null;
  }

  // 0으로 나누면 Infinity가 나온다. "전월 대비 Infinity%"를 띄울 수는 없다
  if (before.value === 0) {
    return null;
  }

  const change = (last.value / before.value - 1) * 100;

  return {
    id: "trend",
    text: `${last.label} 매출, 전월 대비 ${signed(change)}`,
    tone: toneOf(change),
  };
}

/** 증감이 가장 큰 KPI를 짚는다 — "신규가입이 가장 크게 움직였습니다 (-11.5%)" */
function kpiInsight(payload: DashboardPayload): Insight | null {
  const moved = [...payload.kpis].sort(
    (a, b) => Math.abs(b.changeRate) - Math.abs(a.changeRate),
  )[0];

  if (moved === undefined || moved.changeRate === 0) {
    return null;
  }

  const direction = moved.changeRate > 0 ? "늘었습니다" : "줄었습니다";

  return {
    id: "kpi",
    text: `${withJosa(moved.label, "이", "가")} 직전 기간보다 ${direction} (${signed(moved.changeRate)})`,
    tone: toneOf(moved.changeRate),
  };
}

/** 1위 부서의 쏠림을 짚는다 — "영업팀이 전체 매출의 38.0%" */
function departmentInsight(payload: DashboardPayload): Insight | null {
  // 값 큰 순으로 이미 정렬되어 온다 (백엔드 책임)
  const top = payload.departments[0];

  if (top === undefined) {
    return null;
  }

  return {
    id: "department",
    text: `${withJosa(top.name, "이", "가")} 전체 매출의 ${formatRatio(top.ratio)}를 차지합니다`,
    tone: "neutral",
  };
}

/** 가장 큰 카테고리를 짚는다 — "구독이 44.9%로 가장 큽니다" */
function categoryInsight(payload: DashboardPayload): Insight | null {
  const top = [...payload.categories].sort((a, b) => b.ratio - a.ratio)[0];

  if (top === undefined) {
    return null;
  }

  return {
    id: "category",
    text: `카테고리는 ${withJosa(top.name, "이", "가")} ${formatRatio(top.ratio)}로 가장 큽니다`,
    tone: "neutral",
  };
}

/**
 * 화면에 띄울 해설을 만든다.
 * 말할 거리가 없으면 빈 배열을 돌려준다 — 억지로 문장을 지어내지 않는다.
 */
export function buildInsights(payload: DashboardPayload): Insight[] {
  return [
    trendInsight(payload),
    kpiInsight(payload),
    departmentInsight(payload),
    categoryInsight(payload),
  ].filter((insight): insight is Insight => insight !== null);
}
