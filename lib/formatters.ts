// lib/formatters.ts
// 숫자·날짜를 화면에 찍을 문자열로 바꾸는 함수들.
//
// 표시 형식은 화면 책임이다 — 백엔드는 숫자를 숫자로만 보낸다.
// 여러 화면이 같은 규칙을 써야 하므로 여기 한 곳에 모아둔다.
// (예전에는 format.ts / KpiCard.tsx / DashboardHeader.tsx 세 곳에 흩어져 있었다)

import type { KpiUnit } from "./types";

/* ────────────────── 금액 ────────────────── */

/** 원 단위 전체 금액. 358374000 → "₩358,374,000" */
export function formatWon(value: number): string {
  return `₩${Math.round(value).toLocaleString("ko-KR")}`;
}

/**
 * 짧게 줄인 금액. 축 눈금이나 막대 끝처럼 자리가 좁은 곳에 쓴다.
 *   358,374,000 → "3.6억"
 *    12,500,000 → "1250만"
 *         8,200 → "8,200"
 */
export function formatWonShort(value: number): string {
  if (value === 0) {
    return "0";
  }
  if (Math.abs(value) >= 100_000_000) {
    return `${trimZero(value / 100_000_000)}억`;
  }
  if (Math.abs(value) >= 10_000) {
    return `${trimZero(value / 10_000)}만`;
  }
  return Math.round(value).toLocaleString("ko-KR");
}

/* ────────────────── 비율 ────────────────── */

/** 비율(0~1)을 퍼센트로. 0.45 → "45.0%" */
export function formatRatio(ratio: number): string {
  return `${(ratio * 100).toFixed(1)}%`;
}

/* ────────────────── KPI ────────────────── */

/**
 * KPI 값을 단위에 맞는 문자열로 바꾼다.
 *   KRW     → ₩1,200,000  (원 단위, 천단위 콤마)
 *   count   → 1.5K        (천 단위부터 줄여 쓴다)
 *   percent → 3.2%        (소수점 1자리)
 *
 * 단위 없이는 포맷할 수 없다 — 값이 3.2일 때 그게 3.2%인지 ₩3인지 3명인지
 * 숫자만 봐서는 알 수 없기 때문이다.
 */
export function formatKpiValue(value: number, unit: KpiUnit): string {
  switch (unit) {
    case "KRW":
      return formatWon(value);
    case "percent":
      return `${value.toFixed(1)}%`;
    case "count":
      return formatCompactCount(value);
  }
}

/** 증감률은 부호를 화살표가 대신하므로, 숫자는 절댓값으로 찍는다 */
export function formatChange(change: number): string {
  return `${Math.abs(change).toFixed(1)}%`;
}

/** 1,500 → "1.5K" / 43,080 → "43.1K" / 820 → "820" */
function formatCompactCount(value: number): string {
  const abs = Math.abs(value);

  if (abs >= 1_000_000) {
    return `${trimZero(value / 1_000_000)}M`;
  }
  if (abs >= 1_000) {
    return `${trimZero(value / 1_000)}K`;
  }
  return Math.round(value).toLocaleString("ko-KR");
}

/* ────────────────── 날짜·시각 ────────────────── */

/** 마지막 갱신 시각. "09:12" 처럼 시:분만 보여준다 */
export function formatUpdatedAt(date: Date): string {
  return date.toLocaleTimeString("ko-KR", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

/* ────────────────── 공용 ────────────────── */

/** 소수점 1자리로 줄이되, 2.0 같은 껍데기 0은 떼어낸다 (2.0 → "2") */
function trimZero(value: number): string {
  return String(Math.round(value * 10) / 10);
}
