"use client";

import { memo } from "react";
/**
 * InsightPanel — 차트 옆에 붙는 짧은 해설 (예: "12월 매출, 전월 대비 -3.5%")
 *
 * 이 컴포넌트는 문장을 만들지 않는다. 받은 문장을 그리기만 한다.
 * 문장을 만드는 곳은 lib/insights.ts 하나뿐이고, 나중에 그 파일만 AI로 바꾼다.
 *
 * 색에 뜻을 싣지 않는다:
 *   초록/빨강 점은 거들 뿐이고, 오르내림은 **문장 안의 숫자와 낱말**이 말한다
 *   ("+8.1%", "줄었습니다"). 색을 못 봐도 내용이 전부 읽힌다.
 *
 * 출처를 밝힌다:
 *   맨 아래에 "자동 생성" 이라고 적는다. 사람이 검토해 쓴 문장으로
 *   오해하면, 틀렸을 때 사용자가 그대로 믿고 판단하게 된다.
 */

import DashboardCard from "@/components/DashboardCard";
import type { Insight, InsightTone } from "@/lib/insights";

/** 점 색깔. 뜻은 문장이 전달하므로, 색은 훑어보기를 돕는 정도다 */
const TONE_DOT: Record<InsightTone, string> = {
  positive: "bg-delta-up",
  negative: "bg-delta-down",
  neutral: "bg-text-muted-soft",
};

type InsightPanelProps = {
  /** 보여줄 해설들. 비어 있으면 "말할 거리가 없다"고 안내한다 */
  insights: Insight[];
};

function InsightPanel({ insights }: InsightPanelProps) {
  return (
    <DashboardCard
      title="인사이트"
      headingLevel={2}
      footer={
        <p className="text-xs text-text-muted-soft">
          규칙 기반 자동 생성 · 추후 AI 연동 예정
        </p>
      }
    >
      {insights.length === 0 ? (
        <p className="text-sm text-text-muted">
          이 기간에는 짚을 만한 변화가 없습니다.
        </p>
      ) : (
        <ul className="flex flex-col gap-md">
          {insights.map((insight) => (
            <li key={insight.id} className="flex items-start gap-sm">
              {/* 점은 장식이다. 낭독기는 문장만 읽으면 된다 */}
              <span
                aria-hidden="true"
                className={`mt-xs size-2 shrink-0 rounded-full ${TONE_DOT[insight.tone]}`}
              />
              <p className="text-sm leading-relaxed text-text-body">
                {insight.text}
              </p>
            </li>
          ))}
        </ul>
      )}
    </DashboardCard>
  );
}


/*
  memo — 받은 props가 그대로면 다시 그리지 않는다.

  부모(DashboardView)는 isLoading·lastUpdated가 바뀔 때도 리렌더된다.
  그때 이 컴포넌트의 데이터는 하나도 안 바뀌었는데 따라 그리는 것은 낭비다.
  (Recharts는 SVG를 통째로 다시 계산하므로 특히 비싸다)
*/
export default memo(InsightPanel);
