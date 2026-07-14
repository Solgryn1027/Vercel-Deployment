"use client";
/**
 * KpiCard — 지표 1개를 큰 숫자로 보여주는 카드 (PRD F-002)
 *
 * 카드 한 장에 ① 지표 이름 ② 큰 숫자 ③ 직전 동일 기간 대비 증감률이 모두 보인다.
 *
 * 색만으로 뜻을 전달하지 않는다:
 *   증감률은 색(녹색/빨강)과 함께 **화살표(↑↓)를 항상 붙인다.**
 *   색을 구분하기 어려운 사람도 오르내림을 알 수 있어야 하기 때문이다.
 *
 * 색은 토큰만 쓴다 (globals.css). 컴포넌트에 hex를 직접 쓰지 않는다.
 */

import { memo, type ReactNode } from "react";
import DashboardCard from "@/components/DashboardCard";
import { formatChange, formatKpiValue } from "@/lib/formatters";
import type { KpiUnit } from "@/lib/types";

type KpiCardProps = {
  /** 지표 이름 (예: "총매출") */
  label: string;
  /** 지표 값. 단위는 unit이 정한다 */
  value: number;
  /** 직전 동일 기간 대비 증감률(%). 상승 +8.1 / 하락 -1.2 / 변화없음 0 */
  change: number;
  /**
   * 값의 단위.
   *
   * 요청받은 props는 label/value/change/icon 네 개였지만, 이것 없이는
   * 숫자를 포맷할 수 없다 — 값이 `3.2`일 때 그게 3.2%인지 ₩3인지 3명인지
   * 숫자만 봐서는 알 수 없다. 추측해서 찍는 대신 호출하는 쪽이 알려준다.
   */
  unit: KpiUnit;
  /** 카드 우측 상단 아이콘 (없어도 된다) */
  icon?: ReactNode;
};

function KpiCard({
  label,
  value,
  change,
  unit,
  icon,
}: KpiCardProps) {
  const direction = getDirection(change);

  return (
    <DashboardCard
      title={label}
      action={
        icon ? (
          // 아이콘은 장식이다. 뜻은 옆의 글자가 전달하므로 읽어주지 않는다
          <span aria-hidden="true" className="text-text-muted-soft">
            {icon}
          </span>
        ) : undefined
      }
    >
      <p className="tabular text-3xl font-bold tracking-tight text-text-ink">
        {formatKpiValue(value, unit)}
      </p>

      <p
        className={`tabular mt-xs text-sm font-semibold ${direction.className}`}
      >
        <span aria-hidden="true">{direction.arrow} </span>
        {formatChange(change)}
        {/* 화면에는 안 보이지만 스크린리더는 읽는 설명 */}
        <span className="sr-only">
          {` 직전 동일 기간 대비 ${direction.readAs}`}
        </span>
        <span className="ml-xs font-normal text-text-muted-soft">
          직전 기간 대비
        </span>
      </p>
    </DashboardCard>
  );
}

/* ────────────────── 증감 방향 ────────────────── */

type Direction = {
  /** 색 토큰 클래스 */
  className: string;
  /** 색을 못 보는 사람을 위한 두 번째 신호 */
  arrow: string;
  /** 스크린리더가 읽을 문구 */
  readAs: string;
};

/**
 * 이 대시보드에는 '낮을수록 좋은 지표'가 없다.
 * 그래서 오르면 언제나 녹색, 내리면 언제나 빨강이다.
 */
function getDirection(change: number): Direction {
  if (change > 0) {
    return { className: "text-delta-up", arrow: "↑", readAs: "상승" };
  }
  if (change < 0) {
    return { className: "text-delta-down", arrow: "↓", readAs: "하락" };
  }
  return { className: "text-text-muted", arrow: "–", readAs: "변화 없음" };
}


/*
  memo — 받은 props가 그대로면 다시 그리지 않는다.

  부모(DashboardView)는 isLoading·lastUpdated가 바뀔 때도 리렌더된다.
  그때 이 컴포넌트의 데이터는 하나도 안 바뀌었는데 따라 그리는 것은 낭비다.
  (Recharts는 SVG를 통째로 다시 계산하므로 특히 비싸다)
*/
export default memo(KpiCard);
