"use client";

/**
 * DashboardHeader — 화면 맨 위 줄 (PRD §11-2)
 *
 * 제목 + 기간 필터 + 새로고침이 한 줄에 모인다.
 * 이 화면의 조작 장치는 전부 여기 있다. 아래는 전부 '보기'만 하는 영역이다.
 *
 * 좁은 화면에서는 제목과 조작 장치가 위아래로 나뉜다 (flex-wrap).
 */

import DateFilter from "@/components/DateFilter";
import { formatUpdatedAt } from "@/lib/formatters";
import { PERIOD_MONTHS, type Period } from "@/lib/types";

type DashboardHeaderProps = {
  title: string;
  period: Period;
  onPeriodChange: (period: Period) => void;
  /** 지금 조건 그대로 데이터를 다시 읽는다 */
  onRefresh: () => void;
  /** 읽는 중이면 조작 장치를 잠근다 (연타로 요청이 겹치는 것을 막는다) */
  isLoading: boolean;
  /** 마지막으로 데이터를 읽은 시각. 아직 안 읽었으면 null */
  lastUpdated: Date | null;
};

export default function DashboardHeader({
  title,
  period,
  onPeriodChange,
  onRefresh,
  isLoading,
  lastUpdated,
}: DashboardHeaderProps) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-base">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-text-ink">
          {title}
        </h1>

        <p className="mt-xxs text-sm text-text-muted">
          {/*
            "주간"이 실제로 몇 개월치인지 적어준다.
            라벨과 실제 구간이 다르면 사용자가 숫자를 오해한다.
          */}
          최근 {PERIOD_MONTHS[period]}개월 기준
          {lastUpdated !== null ? (
            <span className="text-text-muted-soft">
              {" · "}
              {formatUpdatedAt(lastUpdated)} 기준
            </span>
          ) : null}
        </p>
      </div>

      <div className="flex items-center gap-sm">
        <DateFilter
          value={period}
          onChange={onPeriodChange}
          disabled={isLoading}
        />

        <button
          type="button"
          onClick={onRefresh}
          disabled={isLoading}
          className="flex items-center gap-xs rounded-full border border-border-strong bg-surface-card px-base py-sm text-sm font-semibold text-text-body transition-colors hover:bg-surface-strong disabled:cursor-not-allowed disabled:opacity-50"
        >
          <RefreshIcon spinning={isLoading} />
          {/* 좁은 화면에서는 아이콘만 남긴다 */}
          <span className="hidden sm:inline">
            {isLoading ? "불러오는 중" : "새로고침"}
          </span>
        </button>
      </div>
    </header>
  );
}

function RefreshIcon({ spinning }: { spinning: boolean }) {
  return (
    <svg
      aria-hidden="true"
      width={15}
      height={15}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      // 움직임을 불편해하는 사용자에게는 돌지 않는다 (motion-safe)
      className={spinning ? "motion-safe:animate-spin" : undefined}
    >
      <path d="M20 12a8 8 0 1 1-2.3-5.6" />
      <path d="M20 4v4h-4" />
    </svg>
  );
}
