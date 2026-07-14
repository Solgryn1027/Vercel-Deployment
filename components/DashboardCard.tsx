/**
 * DashboardCard — 대시보드의 모든 칸이 입는 공통 껍데기
 *
 * KPI 카드도, 차트도 전부 이 안에 들어간다.
 * 카드의 배경·테두리·모서리·여백을 여기 한 곳에서만 정하므로,
 * 나중에 카드 모양을 바꿀 때 이 파일만 고치면 화면 전체가 따라온다.
 *
 * 슬롯은 셋이다:
 *   header — 제목(title) + 우측 자리(action: 아이콘·작은 버튼)
 *   body   — 본문 (children). 큰 숫자든 차트든 여기 들어간다
 *   footer — 아래쪽 자리. '표로 보기'(F-009) 같은 것이 붙는다
 *
 * header와 footer는 내용이 없으면 아예 그리지 않는다.
 * 빈 줄이 남아 카드마다 높이가 들쭉날쭉해지는 것을 막기 위함이다.
 */

import type { ReactNode } from "react";

type DashboardCardProps = {
  /** 카드 제목. 없으면 헤더를 그리지 않는다 */
  title?: string;
  /**
   * 제목 태그의 단계.
   * 페이지 제목이 h1이므로, 큰 구역은 h2 · 그 안의 카드는 h3를 쓴다.
   * 단계를 건너뛰면 화면 낭독기가 구조를 잘못 읽는다.
   */
  headingLevel?: 2 | 3;
  /** 헤더 오른쪽 자리 (아이콘, 작은 버튼 등) */
  action?: ReactNode;
  /** 본문 */
  children: ReactNode;
  /** 아래쪽 자리 ('표로 보기' 등). 없으면 그리지 않는다 */
  footer?: ReactNode;
};

export default function DashboardCard({
  title,
  headingLevel = 3,
  action,
  children,
  footer,
}: DashboardCardProps) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const hasHeader = title !== undefined || action !== undefined;

  /*
    제목의 무게를 단계에 따라 나눈다.
    h2(차트 섹션)는 그 칸의 주인공이라 또렷하게(ink),
    h3(KPI 라벨)는 바로 아래 큰 숫자가 주인공이라 뒤로 물러난다(muted).
    둘 다 진하게 하면 숫자와 이름이 서로 시선을 뺏는다.
  */
  const headingClass =
    headingLevel === 2
      ? "text-base font-semibold text-text-ink"
      : "text-sm font-semibold text-text-muted";

  return (
    <section
      className={[
        "flex flex-col rounded-md border border-border-hairline bg-surface-card p-lg",
        // 마우스를 올리면 카드가 살짝 떠오른다.
        // 그림자 값은 토큰(--shadow-card)이라 다크모드에서는 자동으로
        // '검은 그림자' 대신 '밝은 테두리'로 바뀐다 — 어두운 배경에서는
        // 검은 그림자가 보이지 않기 때문이다.
        "transition-[box-shadow,transform] duration-200 hover:shadow-card-hover",
        // 뜨는 움직임은 motion-safe에서만. 멀미를 느끼는 사용자에겐 그림자만 준다
        "motion-safe:hover:-translate-y-0.5",
      ].join(" ")}
    >
      {hasHeader ? (
        <header className="flex items-start justify-between gap-sm">
          {title !== undefined ? (
            <Heading className={headingClass}>{title}</Heading>
          ) : null}
          {action}
        </header>
      ) : null}

      {/* 본문은 남는 세로 공간을 다 쓴다. 옆 카드와 키가 맞는다 */}
      <div className={hasHeader ? "mt-md flex-1" : "flex-1"}>{children}</div>

      {footer !== undefined ? (
        // 본문과 푸터 사이는 선 하나로만 나눈다 (그림자 대신 옅은 선 — DESIGN_SYSTEM)
        <footer className="mt-md border-t border-border-hairline-soft pt-md">
          {footer}
        </footer>
      ) : null}
    </section>
  );
}
