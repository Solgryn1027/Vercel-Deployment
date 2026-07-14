// components/chartColors.ts
// 차트가 쓰는 색을 여기서만 정한다.
//
// 색값(hex)은 여기에도 없다 — app/globals.css의 토큰을 가리키기만 한다.
// 그래서 다크모드는 자동으로 따라온다: 토큰의 값이 바뀌면 차트도 함께 바뀐다.
// (CSS 변수라 자바스크립트가 다시 그릴 필요조차 없다)
//
// 원칙 두 가지:
//   1. 색은 '항목 이름'에 묶인다. 순위나 정렬을 따라가지 않는다.
//      바 차트를 값 큰 순으로 정렬해도 '구독'은 언제나 같은 색이다.
//   2. 데이터에는 색을 담지 않는다. 이름 → 색 매핑은 화면이 들고 있는다.

import type { CategoryName } from "@/lib/types";

/**
 * 매출 계열의 색.
 *
 * 라인 차트의 선과 바 차트의 막대가 **같은 색**이다.
 * 둘 다 '매출'이라는 같은 것을 재고 있기 때문이다.
 * 화면에서 파랑을 보면 언제나 매출이다.
 */
export const SERIES_REVENUE = "var(--chart-1)";

/**
 * 카테고리별 색 (파이 차트).
 *
 * 파이에서만 여러 색을 쓴다 — 조각을 구분할 수단이 색밖에 없기 때문이다.
 * 바 차트는 축에 이름이 적혀 있어 색이 정보를 더하지 않으므로 단색이다.
 * (이 화면에서 '여러 색' = 카테고리 라는 뜻이 하나로 유지된다)
 */
export const CATEGORY_COLOR: Record<CategoryName, string> = {
  구독: "var(--chart-1)",
  라이선스: "var(--chart-2)",
  컨설팅: "var(--chart-3)",
  기타: "var(--chart-4)",
};

/** 차트의 배경 장치들 — 데이터가 아니라 거들기만 하므로 옅게 */
export const CHART_GRID = "var(--chart-grid)";
export const CHART_AXIS = "var(--chart-axis)";

/** 축 눈금·라벨 글자. 차트 색을 글자에 칠하지 않는다 (text 토큰만) */
export const AXIS_TICK = {
  fill: "var(--text-muted)",
  fontSize: 12,
} as const;

/** 조각 사이를 벌리는 테두리. 카드 면과 같은 색이라 '틈'처럼 보인다 */
export const SLICE_GAP = "var(--surface-card)";

/** 마우스를 올린 막대 뒤에 깔리는 배경 */
export const HOVER_FILL = "var(--surface-strong)";
