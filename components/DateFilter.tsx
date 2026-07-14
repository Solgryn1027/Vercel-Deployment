"use client";

/**
 * DateFilter — 기간(주간/월간/분기) 토글 그룹 (PRD F-003)
 *
 * 이 화면에서 유일한 조작 장치다. 여기서 고른 값 하나가
 * KPI 카드 4장과 차트 3개를 **동시에** 갈아끼운다. 차트별 개별 필터는 없다.
 *
 * 값을 직접 들고 있지 않는다 (controlled component):
 *   선택값은 부모가 들고, 여기서는 클릭을 알려주기만 한다.
 *   그래야 "필터 하나가 화면 전체를 지배한다"는 규칙이 코드로도 지켜진다.
 *
 * 키보드로도 고를 수 있다:
 *   라디오 버튼과 같은 규칙을 따른다 — ←/→ 로 옮기면 바로 선택된다.
 */

import type { Period } from "@/lib/types";

/** 화면에 보일 이름. 순서가 곧 화면에 놓이는 순서다 */
const OPTIONS: ReadonlyArray<{ value: Period; label: string }> = [
  { value: "weekly", label: "주간" },
  { value: "monthly", label: "월간" },
  { value: "quarterly", label: "분기" },
];

type DateFilterProps = {
  /** 지금 선택된 기간 */
  value: Period;
  /** 사용자가 다른 기간을 골랐을 때 */
  onChange: (period: Period) => void;
  /** 데이터를 불러오는 중이면 못 누르게 막는다 (연타로 요청이 겹치는 것을 막는다) */
  disabled?: boolean;
};

export default function DateFilter({
  value,
  onChange,
  disabled = false,
}: DateFilterProps) {
  /** ←/→ 로 옆 칸으로 옮긴다. 양 끝에서는 반대편으로 돌아간다 */
  function handleKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (disabled) {
      return;
    }

    const step =
      event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;

    if (step === 0) {
      return;
    }

    event.preventDefault();

    const current = OPTIONS.findIndex((option) => option.value === value);
    const next = (current + step + OPTIONS.length) % OPTIONS.length;
    const target = OPTIONS[next];

    // 계산상 항상 있어야 하지만, 없으면 조용히 아무것도 하지 않는다
    if (target === undefined) {
      return;
    }

    onChange(target.value);
  }

  return (
    <div
      role="radiogroup"
      aria-label="조회 기간"
      onKeyDown={handleKeyDown}
      className="inline-flex gap-xxs rounded-xl border border-border-hairline bg-surface-soft p-xxs"
    >
      {OPTIONS.map((option) => {
        const selected = option.value === value;

        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            // 선택된 칸만 키보드 순회에 들어간다 (라디오 그룹의 규칙)
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(option.value)}
            className={[
              "rounded-xl px-base py-sm text-sm font-semibold transition-colors",
              "disabled:cursor-not-allowed disabled:opacity-50",
              selected
                ? // '완료/확정' 성격의 선택은 브랜드 레드가 아니라 ink 블랙이다 (DESIGN_SYSTEM)
                  "bg-text-ink text-text-on-primary"
                : "text-text-muted hover:bg-surface-strong hover:text-text-body",
            ].join(" ")}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
