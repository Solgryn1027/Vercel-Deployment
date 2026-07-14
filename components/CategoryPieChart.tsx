"use client";

import { memo } from "react";

/**
 * CategoryPieChart — 상품 카테고리별 매출 비중 (PRD F-006)
 *
 * 매출이 어느 카테고리에 쏠려 있는지 보는 것이 목적이다.
 *
 * 조각은 4개까지만이다:
 *   사람은 5개 넘는 조각의 크기를 눈으로 비교하지 못한다.
 *   카테고리가 5개 이상으로 늘어나면 파이를 버리고 바 차트로 바꾼다.
 *
 * 색은 '카테고리 이름'에 고정한다:
 *   정렬 순서나 값 크기가 바뀌어도 '구독'은 언제나 같은 색이다.
 *   색이 순위를 따라가면, 데이터가 바뀔 때마다 색이 춤을 춘다.
 *
 * 색만으로 구분하게 두지 않는다:
 *   팔레트 검증(PRD §6-3)에서 chart-2·chart-3이 흰 배경 대비 3:1을 못 넘겼다.
 *   그래서 조각마다 이름과 %를 직접 붙이고, 범례도 함께 둔다.
 */

import {
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import {
  CATEGORY_COLOR,
  CHART_AXIS,
  SLICE_GAP,
} from "@/components/chartColors";
import { formatRatio, formatWon } from "@/lib/formatters";
import type { CategorySlice } from "@/lib/types";

type CategoryPieChartProps = {
  /** 카테고리별 비중. ratio 합은 1이다 */
  data: CategorySlice[];
  /** 차트 높이(px) */
  height?: number;
};

function CategoryPieChart({
  data,
  height = 280,
}: CategoryPieChartProps) {
  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart margin={{ top: 4, right: 4, bottom: 4, left: 4 }}>
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            cx="50%"
            cy="50%"
            // 가운데를 비운 도넛. 조각 크기를 각도로만 읽게 되어 비교가 쉬워진다
            innerRadius="45%"
            outerRadius="72%"
            // 조각 사이를 살짝 띄워 경계가 색에 기대지 않게 한다
            paddingAngle={2}
            stroke={SLICE_GAP}
            strokeWidth={2}
            isAnimationActive={false}
            label={renderSliceLabel}
            labelLine={{ stroke: CHART_AXIS }}
          >
            {data.map((slice) => (
              <Cell key={slice.name} fill={CATEGORY_COLOR[slice.name]} />
            ))}
          </Pie>

          <Tooltip content={<CategoryTooltip />} />

          <Legend
            verticalAlign="bottom"
            height={28}
            iconType="circle"
            iconSize={9}
            // 범례 글자는 차트 색이 아니라 text 토큰으로 쓴다
            formatter={(value: string) => (
              <span className="text-xs text-text-body">{value}</span>
            )}
          />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

/* ────────────────── 조각 라벨 ────────────────── */

/**
 * Recharts가 라벨 함수에 넘겨주는 값 (필요한 것만 적는다).
 * 전부 optional이다 — Recharts가 값이 없을 수도 있다고 선언해 두었다.
 */
type SliceLabelProps = {
  name?: string;
  percent?: number;
  x?: number;
  y?: number;
  textAnchor?: string;
};

/**
 * 조각 바깥에 "구독 45.0%"를 직접 적는다.
 * 범례만 두고 색으로 찾게 하면, 색을 구분 못 하는 사람은 읽을 수 없다.
 */
function renderSliceLabel({
  name,
  percent,
  x,
  y,
  textAnchor,
}: SliceLabelProps) {
  // 하나라도 비면 라벨을 그리지 않는다 (틀린 자리에 글자가 찍히는 것보다 낫다)
  if (
    name === undefined ||
    percent === undefined ||
    x === undefined ||
    y === undefined
  ) {
    return null;
  }

  return (
    <text
      x={x}
      y={y}
      // Recharts는 그냥 string으로 넘겨주는데 SVG는 정해진 값만 받는다. 걸러서 쓴다
      textAnchor={toAnchor(textAnchor)}
      dominantBaseline="central"
      fill="var(--text-ink)"
      fontSize={12}
      fontWeight={600}
    >
      {`${name} ${(percent * 100).toFixed(1)}%`}
    </text>
  );
}

/** SVG의 text-anchor는 정해진 값만 받는다. 그 외에는 가운데 정렬로 둔다 */
function toAnchor(value: string | undefined): "start" | "middle" | "end" {
  if (value === "start" || value === "end") {
    return value;
  }
  return "middle";
}

/* ────────────────── 툴팁 ────────────────── */

type TooltipPayloadItem = {
  payload: CategorySlice;
};

type CategoryTooltipProps = {
  active?: boolean;
  payload?: TooltipPayloadItem[];
};

function CategoryTooltip({ active, payload }: CategoryTooltipProps) {
  // 길이를 재지 않고 값을 직접 꺼내 확인한다 — 배열이 비어 있으면 undefined다
  const item = payload?.[0];

  if (!active || item === undefined) {
    return null;
  }

  const slice = item.payload;

  return (
    <div className="rounded-sm border border-border-hairline bg-surface-card px-md py-sm shadow-card-hover">
      <p className="text-xs text-text-muted">{slice.name}</p>
      <p className="tabular mt-xxs text-sm font-semibold text-text-ink">
        {formatWon(slice.value)}
      </p>
      <p className="tabular text-xs text-text-muted">
        전체의 {formatRatio(slice.ratio)}
      </p>
    </div>
  );
}


/*
  memo — 받은 props가 그대로면 다시 그리지 않는다.

  부모(DashboardView)는 isLoading·lastUpdated가 바뀔 때도 리렌더된다.
  그때 이 컴포넌트의 데이터는 하나도 안 바뀌었는데 따라 그리는 것은 낭비다.
  (Recharts는 SVG를 통째로 다시 계산하므로 특히 비싸다)
*/
export default memo(CategoryPieChart);
