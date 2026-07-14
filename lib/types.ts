// lib/types.ts
// 프론트 ↔ 백엔드 계약. Mock과 Supabase 양쪽이 이 형태를 지킨다.
// 원본은 dashboard-PRD.md 부록 A다. 여기를 고치면 PRD도 함께 고친다.

/** 기간 필터. 전역으로 하나만 선택된다 */
export type Period = "weekly" | "monthly" | "quarterly";

/**
 * 기간이 실제로 '몇 개월'을 뜻하는지.
 *
 * 계약의 일부라서 여기 둔다 — 화면도 서버도 이 값을 봐야 하고,
 * Mock이 Supabase로 바뀌어도 뜻은 그대로여야 한다.
 * (예전엔 mockData.ts에 있어서, Mock이 사라지면 화면이 함께 깨질 자리였다)
 *
 * ⚠️ 주간이 3개월인 이유: 점이 1개면 라인 차트에 선이 그려지지 않는다
 * (선을 그으려면 최소 2점). 값을 바꾸려면 여기만 고치면 된다.
 */
export const PERIOD_MONTHS: Record<Period, number> = {
  weekly: 3,
  monthly: 6,
  quarterly: 12,
};

/* ────────────────── KPI ────────────────── */

/** KPI 카드 4종 */
export type KpiId = "revenue" | "signups" | "activeUsers" | "conversionRate";

/** 값의 단위. 화면이 표시 형식(₩·콤마·%)을 정하는 근거 */
export type KpiUnit = "KRW" | "count" | "percent";

/** KPI 카드 1장 */
export type Kpi = {
  id: KpiId;
  /** 카드에 찍을 이름 (예: "총매출") */
  label: string;
  /** 지표 값. 매출=원, 가입·활성=명, 전환율=퍼센트 숫자(3.2) */
  value: number;
  unit: KpiUnit;
  /** 직전 동일 기간 대비 증감률(%). 상승 +8.1 / 하락 -1.2 / 변화없음 0 */
  changeRate: number;
};

/* ────────────────── 차트 ────────────────── */

/**
 * 라인 차트의 점 1개.
 *
 * ⚠️ 이름은 Monthly지만 "월별"로 못박힌 게 아니라 **선택한 기간의 시계열**이다.
 * 지금 Mock은 세 기간 모두 월 단위로 자르지만, 나중에 일별·주별로 바뀌어도
 * 이 타입은 그대로 쓴다. 그래서 value 옆에 단위를 두지 않고 label을 문자열로 받는다.
 */
export type MonthlyPoint = {
  /** 가로축에 그대로 찍을 문자열 (예: "3월") */
  label: string;
  /** 그 시점의 매출 (원) */
  value: number;
};

/** 바 차트 — 부서 4개 (고정) */
export type DepartmentName = "영업팀" | "마케팅팀" | "제품팀" | "고객지원팀";

/** 파이 차트 — 상품 카테고리 4개 (고정) */
export type CategoryName = "구독" | "라이선스" | "컨설팅" | "기타";

/** 바 차트의 막대 1개. 값 큰 순으로 이미 정렬되어 온다 */
export type DepartmentSlice = {
  name: DepartmentName;
  /** 매출 (원) */
  value: number;
  /** 전체 대비 비율 (0~1) */
  ratio: number;
};

/** 파이 차트의 조각 1개. ratio 합은 항상 1 */
export type CategorySlice = {
  name: CategoryName;
  /** 매출 (원) */
  value: number;
  /** 전체 대비 비율 (0~1) */
  ratio: number;
};

/* ────────────────── 페이로드 ────────────────── */

/**
 * 대시보드 한 화면에 필요한 데이터 전부.
 * 카드마다·차트마다 따로 부르지 않고 이 덩어리 하나로 받는다.
 */
export type DashboardPayload = {
  /** 조회한 기간 */
  period: Period;
  /** KPI 카드 4장 (revenue · signups · activeUsers · conversionRate 순) */
  kpis: Kpi[];
  /** 라인 차트 — 기간별 매출 시계열 */
  monthly: MonthlyPoint[];
  /** 바 차트 — 부서별 매출. **값 큰 순 정렬 완료** */
  departments: DepartmentSlice[];
  /** 파이 차트 — 카테고리별 매출. **ratio 합 = 1** */
  categories: CategorySlice[];
};

/* ────────────────── 에러 ────────────────── */

/** 데이터 조회 실패 (네트워크·DB 오류) */
export type DashboardErrorCode = "FETCH_FAILED";

/** 화면에 그대로 띄울 수 있는 한국어 문구를 함께 담는다 */
export type DashboardError = {
  code: DashboardErrorCode;
  message: string;
};

/**
 * 백엔드 응답. 성공·실패 모두 이 형태다.
 *
 * 규칙:
 *  - 최상위는 data / error 두 개뿐이고, 상황과 무관하게 둘 다 항상 존재한다
 *  - 데이터 0건은 에러가 아니다 (배열이 비고 error는 null)
 *  - undefined를 쓰지 않는다
 */
export type DashboardResponse = {
  data: DashboardPayload | null;
  error: DashboardError | null;
};

/** Mock과 Supabase가 똑같이 구현하는 인터페이스 */
export interface DashboardRepository {
  getDashboardData(period: Period): Promise<DashboardResponse>;
}
