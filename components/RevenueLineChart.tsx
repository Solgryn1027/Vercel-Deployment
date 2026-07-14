"use client";

import { memo } from "react";

/**
 * RevenueLineChart — 기간별 매출 추이 라인 차트 (PRD F-004)
 *
 * "매출이 오르는 중인가 꺾였나"를 한눈에 보는 것이 목적이다.
 *
 * 지켜야 할 규칙 (PRD §6-3, CLAUDE.md §6):
 *  - 세로축은 0에서 시작한다. 0을 자르면 작은 변화가 급등락처럼 보인다
 *  - 이중축(y축 2개)을 쓰지 않는다
 *  - 색은 토큰만 쓴다. 선은 chart-1이다
 *    (accent-primary(레드)는 이 화면에서 '하락'을 뜻하므로 데이터 선에 쓰지 않는다)
 *  - 글자는 text 토큰으로 쓴다. 차트 색을 글자에 칠하지 않는다
 *
 * "use client": Recharts는 브라우저에서 크기를 재서 그리므로 클라이언트 컴포넌트여야 한다.
 */

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AXIS_TICK,
  CHART_AXIS,
  CHART_GRID,
  SERIES_REVENUE,
} from "@/components/chartColors";
import { formatWon, formatWonShort } from "@/lib/formatters";
import type { MonthlyPoint } from "@/lib/types";

type RevenueLineChartProps = {
  /** 라인 차트의 점들. 백엔드가 기간에 맞게 잘라서 보낸 그대로 그린다 */
  data: MonthlyPoint[];
  /** 차트 높이(px). 모바일에서는 낮게 준다 */
  height?: number;
};

function RevenueLineChart({
  data,
  height = 320,
}: RevenueLineChartProps) {
  return (
    // ResponsiveContainer는 부모의 너비를 재서 채운다.
    // 그래서 부모에게 반드시 너비가 있어야 하고, 높이는 여기서 정해준다.
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={data}
          margin={{ top: 8, right: 16, bottom: 4, left: 8 }}
        >
          <CartesianGrid
            stroke={CHART_GRID}
            strokeDasharray="4 4"
            vertical={false}
          />

          <XAxis
            dataKey="label"
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={{ stroke: CHART_AXIS }}
            // 모바일에서 라벨이 겹치면 Recharts가 알아서 몇 개를 건너뛴다
            interval="preserveStartEnd"
            minTickGap={12}
          />

          <YAxis
            // 0에서 시작한다 — 0을 자르면 정체가 급등락처럼 보인다
            domain={[0, "auto"]}
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={false}
            tickFormatter={formatWonShort}
            width={48}
          />

          <Tooltip
            content={<RevenueTooltip />}
            // 선 위 아무 데나 올려도 가장 가까운 점을 잡아준다
            cursor={{ stroke: CHART_AXIS, strokeDasharray: "4 4" }}
          />

          <Line
            type="monotone"
            dataKey="value"
            name="매출"
            stroke={SERIES_REVENUE}
            strokeWidth={2}
            // 점이 많으면 동그라미가 다닥다닥 붙어 지저분해진다
            dot={data.length <= 12 ? { r: 3, fill: SERIES_REVENUE } : false}
            activeDot={{ r: 5 }}
            // 움직임을 불편해하는 사용자를 위해 그리는 애니메이션은 켜지 않는다
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

/* ────────────────── 툴팁 ────────────────── */

/** Recharts가 툴팁에 넘겨주는 값의 모양 (any를 쓰지 않기 위해 직접 적는다) */
type TooltipPayloadItem = {
  value: number;
};

type RevenueTooltipProps = {
  active?: boolean;
  label?: string;
  payload?: TooltipPayloadItem[];
};

/**
 * 툴팁도 토큰으로 그린다.
 * 숫자는 축약하지 않고 원 단위로 다 보여준다 — 정확한 값을 보려고 올리는 것이므로.
 */
function RevenueTooltip({ active, label, payload }: RevenueTooltipProps) {
  // 길이를 재지 않고 값을 직접 꺼내 확인한다 — 배열이 비어 있으면 undefined다
  const item = payload?.[0];

  if (!active || item === undefined) {
    return null;
  }

  return (
    <div className="rounded-sm border border-border-hairline bg-surface-card px-md py-sm shadow-card-hover">
      <p className="text-xs text-text-muted">{label}</p>
      <p className="tabular mt-xxs text-sm font-semibold text-text-ink">
        {formatWon(item.value)}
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
export default memo(RevenueLineChart);
