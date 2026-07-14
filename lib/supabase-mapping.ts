// lib/supabase-mapping.ts
// Supabase 테이블의 '한 행'을 우리 코드가 쓰는 MonthlyRecord 로 옮긴다.
//
// ── 왜 data-source.ts 밖으로 뺐나 ──────────────────────────────
// data-source.ts 는 server-only 라서 테스트 스크립트에서 부를 수 없다.
// 이 변환은 열쇠도 네트워크도 필요 없는 **순수한 계산**이라, 따로 두면
// Supabase 없이도 "행이 제대로 옮겨지는지" 검사할 수 있다.
// (검사: npx tsx scripts/check-mapping.ts)
//
// ⚠️ 여기엔 키가 없다. 접속은 lib/supabase-server.ts 가 한다.

import type { CategoryName, DepartmentName } from "./types";
import type { MonthlyRecord } from "./mockData";

/** 테이블 이름 (0001 마이그레이션) */
export const METRICS_TABLE = "dashboard_metrics";

/**
 * Supabase에서 가져올 컬럼.
 *
 * `select("*")` 를 쓰지 않는다 — 나중에 컬럼이 추가되면 쓰지도 않을 데이터를
 * 매번 실어 나르게 되고, 컬럼 이름이 바뀌어도 조용히 undefined 가 된다.
 */
export const METRICS_COLUMNS = [
  "recorded_at",
  "revenue",
  "signups",
  "active_users",
  "visits",
  "conversions",
  "dept_sales",
  "dept_marketing",
  "dept_product",
  "dept_support",
  "cat_subscription",
  "cat_license",
  "cat_consulting",
  "cat_etc",
].join(",");

/**
 * 테이블 한 행의 모양.
 *
 * ⚠️ 숫자 컬럼을 number 가 아니라 `number | string` 으로 받는다.
 *    Postgres 의 numeric 은 자릿수가 아주 큰 값을 다루려고 만든 타입이라,
 *    상황에 따라 문자열("243251000")로 실려 올 수 있다.
 *    "243251000" + 100 = "243251000100" 이 되는 사고를 막으려면 여기서 못 박아야 한다.
 */
export type MetricRow = {
  recorded_at: string;
  revenue: number | string;
  signups: number | string;
  active_users: number | string;
  visits: number | string;
  conversions: number | string;
  dept_sales: number | string;
  dept_marketing: number | string;
  dept_product: number | string;
  dept_support: number | string;
  cat_subscription: number | string;
  cat_license: number | string;
  cat_consulting: number | string;
  cat_etc: number | string;
};

/** 문자열로 와도 숫자로 바꾼다. 숫자가 아니면 **조용히 넘기지 않고 멈춘다** */
function toNumber(value: number | string, column: string, at: string): number {
  const parsed = typeof value === "number" ? value : Number(value);

  if (!Number.isFinite(parsed)) {
    throw new Error(`${at} 행의 ${column} 값이 숫자가 아닙니다: ${String(value)}`);
  }

  return parsed;
}

/** 테이블의 영어 컬럼명 → 화면이 쓰는 한국어 부서명 */
const DEPT_COLUMN: Record<DepartmentName, keyof MetricRow> = {
  영업팀: "dept_sales",
  마케팅팀: "dept_marketing",
  제품팀: "dept_product",
  고객지원팀: "dept_support",
};

/** 테이블의 영어 컬럼명 → 화면이 쓰는 한국어 카테고리명 */
const CATEGORY_COLUMN: Record<CategoryName, keyof MetricRow> = {
  구독: "cat_subscription",
  라이선스: "cat_license",
  컨설팅: "cat_consulting",
  기타: "cat_etc",
};

/**
 * 한 행 → MonthlyRecord.
 *
 * recorded_at 은 '그 달의 1일 00:00 UTC'다. 시간대를 잘못 읽으면
 * 1월 1일이 전년 12월로 밀린다. 그래서 UTC 기준으로만 읽는다.
 */
export function toMonthlyRecord(row: MetricRow): MonthlyRecord {
  const at = row.recorded_at;
  const date = new Date(at);

  if (Number.isNaN(date.getTime())) {
    throw new Error(`recorded_at 을 날짜로 읽지 못했습니다: ${String(at)}`);
  }

  const num = (column: keyof MetricRow) =>
    toNumber(row[column] as number | string, String(column), at);

  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1, // getUTCMonth()는 0부터 센다
    revenue: num("revenue"),
    signups: num("signups"),
    activeUsers: num("active_users"),
    visits: num("visits"),
    conversions: num("conversions"),
    departments: {
      영업팀: num(DEPT_COLUMN.영업팀),
      마케팅팀: num(DEPT_COLUMN.마케팅팀),
      제품팀: num(DEPT_COLUMN.제품팀),
      고객지원팀: num(DEPT_COLUMN.고객지원팀),
    },
    categories: {
      구독: num(CATEGORY_COLUMN.구독),
      라이선스: num(CATEGORY_COLUMN.라이선스),
      컨설팅: num(CATEGORY_COLUMN.컨설팅),
      기타: num(CATEGORY_COLUMN.기타),
    },
  };
}
