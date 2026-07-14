// lib/data-source.ts
// 데이터를 가져와 화면이 쓸 모양으로 만들어 주는 곳. **서버에서만 돈다.**
//
// ── 이 파일의 존재 이유 ────────────────────────────────────────
// Day 2 후반에 Mock을 Supabase로 갈아끼운다. 그때 **이 파일만** 고친다.
// 화면(components/, app/)은 한 줄도 바뀌지 않아야 한다. 그것이 성공 판정이다.
//
// ── 여기가 계산을 끝낸다 ───────────────────────────────────────
// 증감률 · 정렬 · 비율 · 축 라벨을 전부 여기서 만들어 내보낸다.
// 화면은 받은 대로 그리기만 한다 (계약: PRD 부록 A).
//
// ── "server-only" 가 하는 일 ───────────────────────────────────
// 이 파일을 클라이언트 컴포넌트에서 import하면 **빌드가 실패한다.**
// 부탁하는 주석 대신 컴파일러가 막는다.
// Supabase 키가 브라우저 번들에 딸려 들어가는 사고를 원천 차단하기 위함이다.
import "server-only";

import {
  CATEGORY_NAMES,
  DEPARTMENT_NAMES,
  MONTHLY_RECORDS,
  type MonthlyRecord,
} from "./mockData";
import { getSupabaseServerClient } from "./supabase-server";
import {
  METRICS_COLUMNS,
  METRICS_TABLE,
  toMonthlyRecord,
  type MetricRow,
} from "./supabase-mapping";
import {
  PERIOD_MONTHS,
  type CategorySlice,
  type DashboardPayload,
  type DashboardResponse,
  type DepartmentSlice,
  type Kpi,
  type MonthlyPoint,
  type Period,
} from "./types";

/** 화면에 그대로 띄울 수 있는 문구 (PRD §7-3) */
const FETCH_FAILED_MESSAGE =
  "데이터를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.";

/* ═══════════ 바깥에 내보내는 것 ═══════════ */

/**
 * 대시보드 데이터를 읽는다. 화면이 부르는 유일한 함수다.
 *
 * 실패해도 예외를 밖으로 던지지 않는다. 계약대로 항상 DashboardResponse
 * 모양으로 돌려준다 — 화면은 본문의 error만 보면 된다.
 */
export async function getDashboardData(
  period: Period,
): Promise<DashboardResponse> {
  try {
    return await readFrom(period);
  } catch (cause) {
    // 진짜 원인은 서버 로그에만 남긴다. 사용자에게는 안내 문구만 보여준다
    console.error("[dashboard] 데이터를 읽지 못했습니다:", cause);

    return {
      data: null,
      error: { code: "FETCH_FAILED", message: FETCH_FAILED_MESSAGE },
    };
  }
}

/**
 * 어디서 읽을지 정한다.
 *
 * 환경변수는 `DATA_SOURCE`다. **`NEXT_PUBLIC_` 접두어를 붙이지 않는다** —
 * 붙이면 값이 브라우저 번들에 실려 나간다.
 */
async function readFrom(period: Period): Promise<DashboardResponse> {
  if (process.env.DATA_SOURCE === "supabase") {
    const records = await fetchFromSupabase();
    return { data: buildPayload(period, records), error: null };
  }

  return { data: buildPayload(period, MONTHLY_RECORDS), error: null };
}

/* ═══════════ Supabase 조회 ═══════════ */

/**
 * 36개월치를 통째로 읽는다.
 *
 * 기간별로 나눠 읽지 않는 이유: 분기(12개월)의 증감률을 내려면 직전 12개월도 필요해서
 * 어차피 24개월을 읽어야 한다. 36행은 아주 작아서 한 번에 읽는 게 더 싸고 단순하다.
 * (데이터가 몇 년치로 커지면 그때 기간별 조회로 바꾼다)
 *
 * 과거 → 최신 순으로 정렬해서 돌려준다. 아래 계산들이 그 순서를 전제한다.
 */
async function fetchFromSupabase(): Promise<MonthlyRecord[]> {
  const supabase = getSupabaseServerClient();

  const { data, error } = await supabase
    .from(METRICS_TABLE)
    .select(METRICS_COLUMNS)
    .order("recorded_at", { ascending: true })
    .returns<MetricRow[]>();

  // 여기서 던지면 getDashboardData 가 받아서 계약대로 error 응답으로 바꾼다
  if (error) {
    throw new Error(`Supabase 조회 실패: ${error.message}`);
  }

  const records = (data ?? []).map(toMonthlyRecord);

  // 데이터가 아예 없으면 화면이 텅 빈 채로 "정상"처럼 보인다. 그건 사고다.
  // (0건이 에러가 아닌 건 '이 기간에 데이터가 없을 때' 이야기이고, 테이블이 비어 있는 건 다르다)
  if (records.length === 0) {
    throw new Error(
      `${METRICS_TABLE} 테이블이 비어 있습니다. 시드를 넣었는지 확인하세요 (supabase/migrations/0002_*.sql).`,
    );
  }

  return records;
}

/* ═══════════ 시드를 잘라 페이로드로 ═══════════ */

/** 한 기간에 필요한 데이터 전부를 한 덩어리로 만든다 */
function buildPayload(period: Period, all: readonly MonthlyRecord[]): DashboardPayload {
  const { current, previous } = sliceWindows(period, all);

  return {
    period,
    kpis: buildKpis(current, previous),
    monthly: buildMonthly(current),
    departments: buildDepartments(current),
    categories: buildCategories(current),
  };
}

/**
 * 기간에 해당하는 구간과, 증감률 비교에 쓸 '직전 동일 기간' 구간을 함께 잘라낸다.
 *
 * 데이터가 24개월 이상이어야 하는 이유가 여기 있다. 분기(12개월)를 보고 있어도
 * 직전 12개월이 있어야 증감률을 계산할 수 있다. (Supabase 시드는 36개월)
 */
function sliceWindows(
  period: Period,
  all: readonly MonthlyRecord[],
): {
  current: MonthlyRecord[];
  previous: MonthlyRecord[];
} {
  const months = PERIOD_MONTHS[period];

  return {
    current: all.slice(all.length - months),
    previous: all.slice(all.length - months * 2, all.length - months),
  };
}

function buildKpis(current: MonthlyRecord[], previous: MonthlyRecord[]): Kpi[] {
  const revenue = sum(current, (r) => r.revenue);
  const signups = sum(current, (r) => r.signups);
  const activeUsers = average(current, (r) => r.activeUsers);
  const rate = conversionRate(current);

  return [
    {
      id: "revenue",
      label: "총매출",
      value: revenue,
      unit: "KRW",
      changeRate: changeRate(revenue, sum(previous, (r) => r.revenue)),
    },
    {
      id: "signups",
      label: "신규가입",
      value: signups,
      unit: "count",
      changeRate: changeRate(signups, sum(previous, (r) => r.signups)),
    },
    {
      id: "activeUsers",
      label: "활성사용자",
      value: activeUsers,
      unit: "count",
      changeRate: changeRate(
        activeUsers,
        average(previous, (r) => r.activeUsers),
      ),
    },
    {
      id: "conversionRate",
      label: "전환율",
      value: rate,
      unit: "percent",
      // 전환율은 이미 %라, 증감은 '%의 몇 % 변화'가 아니라 차이(%p)로 보는 게 맞다
      changeRate: round1(rate - conversionRate(previous)),
    },
  ];
}

/** 라인 차트 — 받은 순서 그대로 그려지도록 과거 → 최신 순으로 내보낸다 */
function buildMonthly(current: MonthlyRecord[]): MonthlyPoint[] {
  return current.map((record) => ({
    label: `${record.month}월`,
    value: record.revenue,
  }));
}

/** 바 차트 — 값 큰 순으로 정렬해서 내보낸다. 화면은 재정렬하지 않는다 */
function buildDepartments(current: MonthlyRecord[]): DepartmentSlice[] {
  const total = sum(current, (r) => r.revenue);

  return DEPARTMENT_NAMES.map((name) => {
    const value = sum(current, (r) => r.departments[name]);
    return { name, value, ratio: total === 0 ? 0 : value / total };
  }).sort((a, b) => b.value - a.value);
}

/**
 * 파이 차트 — 선언된 순서를 지킨다. 정렬하지 않는다.
 * 색이 이름에 묶여 있으므로 순서를 바꿔도 색은 안 바뀌지만,
 * 조각 순서가 매번 달라지면 사람이 화면을 다시 읽어야 한다.
 */
function buildCategories(current: MonthlyRecord[]): CategorySlice[] {
  const total = sum(current, (r) => r.revenue);

  return CATEGORY_NAMES.map((name) => {
    const value = sum(current, (r) => r.categories[name]);
    return { name, value, ratio: total === 0 ? 0 : value / total };
  });
}

/* ═══════════ 계산 도구 ═══════════ */

/** 증감률(%). 비교 대상이 0이면 계산할 수 없으므로 0으로 둔다 */
function changeRate(current: number, previous: number): number {
  if (previous === 0) {
    return 0;
  }
  return round1((current / previous - 1) * 100);
}

function sum(records: MonthlyRecord[], pick: (r: MonthlyRecord) => number) {
  return records.reduce((total, record) => total + pick(record), 0);
}

/** 활성 사용자는 더하는 게 아니라 평균 내는 지표다 (같은 사람이 매달 또 세어진다) */
function average(records: MonthlyRecord[], pick: (r: MonthlyRecord) => number) {
  if (records.length === 0) {
    return 0;
  }
  return Math.round(sum(records, pick) / records.length);
}

/** 전환율 = 그 구간의 전환 수 ÷ 방문 수. 달마다의 전환율을 평균 내면 안 된다 */
function conversionRate(records: MonthlyRecord[]): number {
  const visits = sum(records, (r) => r.visits);

  if (visits === 0) {
    return 0;
  }
  return round1((sum(records, (r) => r.conversions) / visits) * 100);
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}
