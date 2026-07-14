"use client";

import { memo } from "react";

/**
 * DepartmentBarChart — 부서별 실적을 막대로 비교한다 (PRD F-005)
 *
 * 어느 부서가 매출을 만들고 있는지 바로 보는 것이 목적이다.
 *
 * 왜 가로 막대인가:
 *   부서명이 한글 3~5자('고객지원팀')라 세로 막대로 그리면 좁은 화면에서
 *   축 라벨이 겹치거나 잘린다. 가로로 눕히면 이름이 왼쪽에 온전히 들어간다.
 *
 * 왜 막대가 전부 같은 색인가:
 *   막대 옆에 부서명이 이미 적혀 있다. 여기에 색까지 다르게 주면 같은 정보를
 *   두 번 칠하는 셈이고, 옆의 파이 차트(카테고리별)와 색이 겹쳐
 *   "이 파랑은 영업팀인가 구독인가"라는 혼란을 만든다.
 *   → 이 화면에서 '여러 색'은 파이 차트(카테고리)만 쓴다.
 *
 * 정렬은 하지 않는다:
 *   데이터는 값 큰 순으로 이미 정렬되어 온다 (백엔드 책임). 받은 순서대로 그린다.
 */

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AXIS_TICK,
  CHART_AXIS,
  CHART_GRID,
  HOVER_FILL,
  SERIES_REVENUE,
} from "@/components/chartColors";
import { formatRatio, formatWon, formatWonShort } from "@/lib/formatters";
import type { DepartmentSlice } from "@/lib/types";

type DepartmentBarChartProps = {
  /** 부서별 실적. 값 큰 순으로 이미 정렬되어 온다 */
  data: DepartmentSlice[];
  /** 차트 높이(px) */
  height?: number;
};

function DepartmentBarChart({
  data,
  height = 280,
}: DepartmentBarChartProps) {
  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          // layout="vertical" = 막대가 가로로 눕는다 (Recharts의 이름이 헷갈린다)
          layout="vertical"
          margin={{ top: 4, right: 56, bottom: 4, left: 8 }}
        >
          <CartesianGrid
            stroke={CHART_GRID}
            strokeDasharray="4 4"
            horizontal={false}
          />

          <XAxis
            type="number"
            // 0에서 시작한다 — 0을 자르면 막대 길이 비교가 거짓말이 된다
            domain={[0, "auto"]}
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={{ stroke: CHART_AXIS }}
            tickFormatter={formatWonShort}
          />

          <YAxis
            type="category"
            dataKey="name"
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={false}
            width={72}
          />

          <Tooltip
            content={<DepartmentTooltip />}
            cursor={{ fill: HOVER_FILL }}
          />

          <Bar dataKey="value" name="실적" isAnimationActive={false} radius={4}>
            {data.map((slice) => (
              // 색은 전부 같지만, Cell을 써야 나중에 강조(선택된 부서만 진하게)를 붙이기 쉽다
              <Cell key={slice.name} fill={SERIES_REVENUE} />
            ))}

            {/*
              막대 끝에 금액을 직접 적는다.
              팔레트 검증(PRD §6-3)에서 일부 색이 배경 대비 3:1을 못 넘겨,
              "색 말고 다른 수단으로도 읽을 수 있어야 한다"는 의무가 걸렸다.
              이 라벨은 장식이 아니라 그 의무를 채우는 장치다.
            */}
            <LabelList
              dataKey="value"
              position="right"
              formatter={formatBarLabel}
              className="tabular"
              fill="var(--text-ink)"
              fontSize={12}
              fontWeight={600}
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/* ────────────────── 라벨·툴팁 ────────────────── */

/**
 * 막대 끝 라벨.
 * Recharts는 값이 undefined일 수도 있다고 넘겨주므로, 숫자일 때만 금액으로 찍는다.
 */
function formatBarLabel(value: unknown): string {
  return typeof value === "number" ? formatWonShort(value) : "";
}

/** Recharts가 툴팁에 넘겨주는 값의 모양 (any를 쓰지 않기 위해 직접 적는다) */
type TooltipPayloadItem = {
  payload: DepartmentSlice;
};

type DepartmentTooltipProps = {
  active?: boolean;
  payload?: TooltipPayloadItem[];
};

function DepartmentTooltip({ active, payload }: DepartmentTooltipProps) {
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
export default memo(DepartmentBarChart);
