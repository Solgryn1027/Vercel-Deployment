// lib/mockData.ts
// 대시보드 시드 데이터 (Day 2 전반). Supabase로 갈아탈 때 이 파일만 버린다.
//
// ── 왜 24개월인가 ──────────────────────────────────────────────
// 화면에 보이는 건 2025년 12개월뿐이다. 2024년 12개월은 **증감률 비교용**이다.
// KPI 카드는 "직전 동일 기간 대비" 증감률을 보여줘야 하는데,
// 12개월만 있으면 '분기(=12개월 전체)'의 비교 대상이 시드에 없어서 계산이 불가능하다.
// 그래서 직전 기간을 항상 찾을 수 있도록 한 해치를 더 깔아뒀다.
//
// ── 정합성 (깨뜨리지 말 것) ────────────────────────────────────
// 부서 4개의 합 = 카테고리 4개의 합 = 그 달의 revenue.
// 부서와 카테고리는 **같은 매출을 다른 각도로 쪼갠 것**이므로 합이 같아야 한다.
// 값을 손으로 고치면 이 관계가 깨진다 — 고칠 일이 있으면 아래 검증식을 먼저 보라.

import type { CategoryName, DepartmentName } from "./types";

/** 시드 한 달치 (원본 데이터. 화면에 그대로 나가지 않는다) */
export type MonthlyRecord = {
  year: number;
  /** 1~12 */
  month: number;
  /** 그 달의 매출 (원) */
  revenue: number;
  /** 그 달의 신규가입 (명) */
  signups: number;
  /** 그 달의 활성 사용자 (명). 합치는 게 아니라 평균 내는 지표다 */
  activeUsers: number;
  /** 그 달의 방문 수 (명) — 전환율의 분모 */
  visits: number;
  /** 그 달의 전환 수 (건) — 전환율의 분자 */
  conversions: number;
  departments: Record<DepartmentName, number>;
  categories: Record<CategoryName, number>;
};

/*
  ⚠️ 기간이 몇 개월인지(PERIOD_MONTHS)는 여기 없다. types.ts에 있다.
  그건 Mock의 설정이 아니라 **계약**이다 — Supabase로 바뀌어도 뜻이 같아야 한다.

  ⚠️ 다만 이 시드는 24개월뿐이므로, PERIOD_MONTHS의 최댓값이 12를 넘으면
  '직전 동일 기간'이 시드 밖으로 나가 증감률을 계산할 수 없다.
*/

/** 부서 4개 (고정). 바 차트의 색은 이 이름에 묶인다 */
export const DEPARTMENT_NAMES: readonly DepartmentName[] = [
  "영업팀",
  "마케팅팀",
  "제품팀",
  "고객지원팀",
] as const;

/** 상품 카테고리 4개 (고정). 파이 차트의 색은 이 이름에 묶인다 */
export const CATEGORY_NAMES: readonly CategoryName[] = [
  "구독",
  "라이선스",
  "컨설팅",
  "기타",
] as const;

/**
 * 24개월 시드 (2024-01 ~ 2025-12). 과거 → 최신 순서로 정렬돼 있다.
 * 이 순서에 기대는 코드가 있으니 재정렬하지 말 것.
 */
export const MONTHLY_RECORDS: readonly MonthlyRecord[] = [
  {
    year: 2024,
    month: 1,
    revenue: 243251000,
    signups: 2601,
    activeUsers: 43080,
    visits: 68581,
    conversions: 2601,
    departments: { 영업팀: 98015000, 마케팅팀: 55455000, 제품팀: 58718000, 고객지원팀: 31063000 },
    categories: { 구독: 103363000, 라이선스: 71860000, 컨설팅: 43245000, 기타: 24783000 },
  },
  {
    year: 2024,
    month: 2,
    revenue: 261929000,
    signups: 2643,
    activeUsers: 48097,
    visits: 73360,
    conversions: 2643,
    departments: { 영업팀: 92570000, 마케팅팀: 59794000, 제품팀: 64684000, 고객지원팀: 44881000 },
    categories: { 구독: 124484000, 라이선스: 78216000, 컨설팅: 46927000, 기타: 12302000 },
  },
  {
    year: 2024,
    month: 3,
    revenue: 290218000,
    signups: 2710,
    activeUsers: 51779,
    visits: 86258,
    conversions: 2710,
    departments: { 영업팀: 108776000, 마케팅팀: 70426000, 제품팀: 73481000, 고객지원팀: 37535000 },
    categories: { 구독: 126084000, 라이선스: 78724000, 컨설팅: 54948000, 기타: 30462000 },
  },
  {
    year: 2024,
    month: 4,
    revenue: 267345000,
    signups: 2257,
    activeUsers: 46707,
    visits: 75512,
    conversions: 2257,
    departments: { 영업팀: 94537000, 마케팅팀: 68121000, 제품팀: 65658000, 고객지원팀: 39029000 },
    categories: { 구독: 127330000, 라이선스: 70051000, 컨설팅: 48991000, 기타: 20973000 },
  },
  {
    year: 2024,
    month: 5,
    revenue: 272151000,
    signups: 2258,
    activeUsers: 49566,
    visits: 77215,
    conversions: 2258,
    departments: { 영업팀: 99572000, 마케팅팀: 70458000, 제품팀: 73674000, 고객지원팀: 28447000 },
    categories: { 구독: 121667000, 라이선스: 70223000, 컨설팅: 50388000, 기타: 29873000 },
  },
  {
    year: 2024,
    month: 6,
    revenue: 292562000,
    signups: 2518,
    activeUsers: 52500,
    visits: 88810,
    conversions: 2518,
    departments: { 영업팀: 102536000, 마케팅팀: 68565000, 제품팀: 72178000, 고객지원팀: 49283000 },
    categories: { 구독: 140741000, 라이선스: 78575000, 컨설팅: 59381000, 기타: 13865000 },
  },
  {
    year: 2024,
    month: 7,
    revenue: 271061000,
    signups: 2900,
    activeUsers: 44136,
    visits: 78794,
    conversions: 2900,
    departments: { 영업팀: 106408000, 마케팅팀: 64737000, 제품팀: 68995000, 고객지원팀: 30921000 },
    categories: { 구독: 131667000, 라이선스: 70520000, 컨설팅: 52096000, 기타: 16778000 },
  },
  {
    year: 2024,
    month: 8,
    revenue: 282640000,
    signups: 2771,
    activeUsers: 47202,
    visits: 80993,
    conversions: 2771,
    departments: { 영업팀: 99975000, 마케팅팀: 67970000, 제품팀: 76860000, 고객지원팀: 37835000 },
    categories: { 구독: 130427000, 라이선스: 77489000, 컨설팅: 54059000, 기타: 20665000 },
  },
  {
    year: 2024,
    month: 9,
    revenue: 306823000,
    signups: 2773,
    activeUsers: 57526,
    visits: 94547,
    conversions: 2773,
    departments: { 영업팀: 119724000, 마케팅팀: 76326000, 제품팀: 82879000, 고객지원팀: 27894000 },
    categories: { 구독: 135165000, 라이선스: 86079000, 컨설팅: 59527000, 기타: 26052000 },
  },
  {
    year: 2024,
    month: 10,
    revenue: 302230000,
    signups: 3499,
    activeUsers: 57790,
    visits: 92212,
    conversions: 3499,
    departments: { 영업팀: 110206000, 마케팅팀: 77070000, 제품팀: 79812000, 고객지원팀: 35142000 },
    categories: { 구독: 131400000, 라이선스: 82640000, 컨설팅: 59215000, 기타: 28975000 },
  },
  {
    year: 2024,
    month: 11,
    revenue: 321273000,
    signups: 2608,
    activeUsers: 53978,
    visits: 91511,
    conversions: 2608,
    departments: { 영업팀: 127304000, 마케팅팀: 81764000, 제품팀: 86031000, 고객지원팀: 26174000 },
    categories: { 구독: 148061000, 라이선스: 96143000, 컨설팅: 57164000, 기타: 19905000 },
  },
  {
    year: 2024,
    month: 12,
    revenue: 292908000,
    signups: 2709,
    activeUsers: 51089,
    visits: 82146,
    conversions: 2709,
    departments: { 영업팀: 114790000, 마케팅팀: 66629000, 제품팀: 75438000, 고객지원팀: 36051000 },
    categories: { 구독: 123756000, 라이선스: 76469000, 컨설팅: 55607000, 기타: 37076000 },
  },
  {
    year: 2025,
    month: 1,
    revenue: 296190000,
    signups: 2401,
    activeUsers: 47536,
    visits: 85488,
    conversions: 2401,
    departments: { 영업팀: 117925000, 마케팅팀: 75703000, 제품팀: 76301000, 고객지원팀: 26261000 },
    categories: { 구독: 133069000, 라이선스: 88995000, 컨설팅: 55475000, 기타: 18651000 },
  },
  {
    year: 2025,
    month: 2,
    revenue: 290990000,
    signups: 2716,
    activeUsers: 49833,
    visits: 88023,
    conversions: 2716,
    departments: { 영업팀: 107579000, 마케팅팀: 71391000, 제품팀: 75844000, 고객지원팀: 36176000 },
    categories: { 구독: 126055000, 라이선스: 76447000, 컨설팅: 55603000, 기타: 32885000 },
  },
  {
    year: 2025,
    month: 3,
    revenue: 337973000,
    signups: 3254,
    activeUsers: 56633,
    visits: 98393,
    conversions: 3254,
    departments: { 영업팀: 120258000, 마케팅팀: 82818000, 제품팀: 89773000, 고객지원팀: 45124000 },
    categories: { 구독: 155190000, 라이선스: 92028000, 컨설팅: 64720000, 기타: 26035000 },
  },
  {
    year: 2025,
    month: 4,
    revenue: 305630000,
    signups: 3081,
    activeUsers: 55948,
    visits: 85763,
    conversions: 3081,
    departments: { 영업팀: 112791000, 마케팅팀: 70493000, 제품팀: 77282000, 고객지원팀: 45064000 },
    categories: { 구독: 136197000, 라이선스: 79082000, 컨설팅: 58191000, 기타: 32160000 },
  },
  {
    year: 2025,
    month: 5,
    revenue: 313056000,
    signups: 3448,
    activeUsers: 59216,
    visits: 92188,
    conversions: 3448,
    departments: { 영업팀: 111629000, 마케팅팀: 79367000, 제품팀: 79677000, 고객지원팀: 42383000 },
    categories: { 구독: 138384000, 라이선스: 89159000, 컨설팅: 55715000, 기타: 29798000 },
  },
  {
    year: 2025,
    month: 6,
    revenue: 348252000,
    signups: 4143,
    activeUsers: 64467,
    visits: 100736,
    conversions: 4143,
    departments: { 영업팀: 140155000, 마케팅팀: 81518000, 제품팀: 97373000, 고객지원팀: 29206000 },
    categories: { 구독: 150079000, 라이선스: 93939000, 컨설팅: 70132000, 기타: 34102000 },
  },
  {
    year: 2025,
    month: 7,
    revenue: 312349000,
    signups: 3591,
    activeUsers: 56140,
    visits: 89543,
    conversions: 3591,
    departments: { 영업팀: 126349000, 마케팅팀: 74111000, 제품팀: 79026000, 고객지원팀: 32863000 },
    categories: { 구독: 132291000, 라이선스: 84982000, 컨설팅: 59657000, 기타: 35419000 },
  },
  {
    year: 2025,
    month: 8,
    revenue: 315442000,
    signups: 3600,
    activeUsers: 59485,
    visits: 90667,
    conversions: 3600,
    departments: { 영업팀: 110814000, 마케팅팀: 74286000, 제품팀: 77838000, 고객지원팀: 52504000 },
    categories: { 구독: 147825000, 라이선스: 81768000, 컨설팅: 63021000, 기타: 22828000 },
  },
  {
    year: 2025,
    month: 9,
    revenue: 358374000,
    signups: 4299,
    activeUsers: 73412,
    visits: 108702,
    conversions: 4299,
    departments: { 영업팀: 144949000, 마케팅팀: 86109000, 제품팀: 99976000, 고객지원팀: 27340000 },
    categories: { 구독: 149874000, 라이선스: 96696000, 컨설팅: 66214000, 기타: 45590000 },
  },
  {
    year: 2025,
    month: 10,
    revenue: 323251000,
    signups: 3112,
    activeUsers: 55382,
    visits: 92123,
    conversions: 3112,
    departments: { 영업팀: 119753000, 마케팅팀: 81431000, 제품팀: 83217000, 고객지원팀: 38850000 },
    categories: { 구독: 156149000, 라이선스: 93889000, 컨설팅: 60957000, 기타: 12256000 },
  },
  {
    year: 2025,
    month: 11,
    revenue: 357098000,
    signups: 3307,
    activeUsers: 67429,
    visits: 102692,
    conversions: 3307,
    departments: { 영업팀: 141984000, 마케팅팀: 87833000, 제품팀: 96918000, 고객지원팀: 30363000 },
    categories: { 구독: 168378000, 라이선스: 99822000, 컨설팅: 72947000, 기타: 15951000 },
  },
  {
    year: 2025,
    month: 12,
    revenue: 347048000,
    signups: 3747,
    activeUsers: 68005,
    visits: 100344,
    conversions: 3747,
    departments: { 영업팀: 130001000, 마케팅팀: 79612000, 제품팀: 95387000, 고객지원팀: 42048000 },
    categories: { 구독: 161340000, 라이선스: 103899000, 컨설팅: 67953000, 기타: 13856000 },
  },
] as const;

/** 화면에 보이는 최신 구간 = 2025년 12개월 */
export const VISIBLE_YEAR = 2025;
