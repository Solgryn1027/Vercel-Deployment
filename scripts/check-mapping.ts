/*
  체크포인트 — Supabase 행이 Mock과 똑같이 변환되는지 검사한다.

  실행: npx tsx scripts/check-mapping.ts

  ── Supabase 없이 어떻게 검사하나 ─────────────────────────────
  진짜 DB에 붙지 않는다. 대신 **DB에 넣을 시드 SQL을 그대로 읽어** 행으로 되돌리고,
  그 행을 lib/supabase-mapping.ts 의 변환기에 넣는다.
  나온 결과가 lib/mockData.ts 와 한 자리도 안 틀리면, 조회·변환은 옳다.

  ── 왜 이걸로 충분한가 ────────────────────────────────────────
  KPI·차트를 만드는 함수들은 전부 MonthlyRecord[] 하나만 받는다.
  입력 배열이 같다면 나오는 KPI도 차트도 **같을 수밖에 없다.**
  그래서 "행 변환이 맞나"만 증명하면 나머지는 따라온다.

  ⚠️ 이 검사가 통과해도 확인 못 하는 것: 진짜 접속, RLS, 키 설정.
     그건 실제 Supabase에 붙여봐야 안다.
*/

import { readFileSync } from "node:fs";
import { MONTHLY_RECORDS, type MonthlyRecord } from "../lib/mockData";
import { toMonthlyRecord, type MetricRow } from "../lib/supabase-mapping";
import { PERIOD_MONTHS, type Period } from "../lib/types";

const SEED = "supabase/migrations/0002_seed_dashboard_metrics.sql";

/** 시드 SQL의 VALUES 한 줄을, Supabase가 돌려줄 행 모양으로 되돌린다 */
function parseSeedRows(): MetricRow[] {
  const sql = readFileSync(SEED, "utf8");
  const lines = sql.split("\n").filter((l) => /^ {2}\('\d{4}-/.test(l));

  return lines.map((line) => {
    const inner = line.trim().replace(/^\(/, "").replace(/\),?$/, "");
    const parts = inner.split(",").map((p) => p.trim().replace(/^'|'$/g, ""));

    const n = (i: number): number | string => {
      const raw = parts[i];
      if (raw === undefined) throw new Error(`컬럼 ${i} 가 없습니다: ${line}`);
      // 절반은 일부러 문자열로 넘긴다 — Postgres numeric 이 문자열로 올 수 있기 때문.
      // 변환기가 그걸 제대로 처리하는지 여기서 같이 검사한다.
      return i % 2 === 0 ? Number(raw) : raw;
    };

    return {
      recorded_at: String(parts[0]),
      revenue: n(1),
      signups: n(2),
      active_users: n(3),
      visits: n(4),
      conversions: n(5),
      dept_sales: n(6),
      dept_marketing: n(7),
      dept_product: n(8),
      dept_support: n(9),
      cat_subscription: n(10),
      cat_license: n(11),
      cat_consulting: n(12),
      cat_etc: n(13),
    };
  });
}

/** 두 레코드가 완전히 같은지. 다르면 어디가 다른지 말해준다 */
function diff(a: MonthlyRecord, b: MonthlyRecord): string[] {
  const problems: string[] = [];
  const at = `${a.year}-${String(a.month).padStart(2, "0")}`;

  // ⚠️ year·month 를 반드시 비교한다.
  //    처음엔 숫자(매출·가입)만 비교했는데, 그러면 getUTCMonth()+1 에서 +1 을 빠뜨린
  //    버그를 못 잡는다 — 값은 다 맞고 달만 1씩 밀리기 때문이다.
  //    그 버그는 라인 차트 x축에 "0월"을 찍는다. 실제로 심어보고 확인했다.
  const when = ["year", "month"] as const;
  for (const key of when) {
    if (a[key] !== b[key]) problems.push(`${at} ${key}: DB ${a[key]} ≠ Mock ${b[key]}`);
  }

  const plain = ["revenue", "signups", "activeUsers", "visits", "conversions"] as const;
  for (const key of plain) {
    if (a[key] !== b[key]) problems.push(`${at} ${key}: DB ${a[key]} ≠ Mock ${b[key]}`);
  }

  for (const name of Object.keys(b.departments) as (keyof typeof b.departments)[]) {
    if (a.departments[name] !== b.departments[name]) {
      problems.push(`${at} 부서 ${name}: DB ${a.departments[name]} ≠ Mock ${b.departments[name]}`);
    }
  }
  for (const name of Object.keys(b.categories) as (keyof typeof b.categories)[]) {
    if (a.categories[name] !== b.categories[name]) {
      problems.push(`${at} 카테고리 ${name}: DB ${a.categories[name]} ≠ Mock ${b.categories[name]}`);
    }
  }

  return problems;
}

/* ── 검사 ── */

const rows = parseSeedRows();
const mapped = rows.map(toMonthlyRecord);

const problems: string[] = [];

// ① 개수: 3년치 36행
if (mapped.length !== 36) problems.push(`행 수가 36이 아니라 ${mapped.length} 입니다`);

// ②' 달은 1~12 여야 한다. 0월·13월은 라인 차트 x축에 그대로 찍힌다
for (const r of mapped) {
  if (r.month < 1 || r.month > 12) {
    problems.push(`${r.year}년에 ${r.month}월이 있습니다 (1~12 여야 함)`);
  }
}

// ② 순서: 과거 → 최신. 집계 함수들이 이 순서를 전제한다
for (let i = 1; i < mapped.length; i += 1) {
  const prev = mapped[i - 1];
  const curr = mapped[i];
  if (!prev || !curr) continue;
  const prevKey = prev.year * 12 + prev.month;
  const currKey = curr.year * 12 + curr.month;
  if (currKey !== prevKey + 1) {
    problems.push(`순서가 어긋났습니다: ${prev.year}-${prev.month} 다음이 ${curr.year}-${curr.month}`);
  }
}

// ③ 값: 2024~2025년 24개월이 Mock과 완전히 같은가 (화면에 보이는 구간이다)
const overlap = mapped.filter((r) => r.year >= 2024);
if (overlap.length !== MONTHLY_RECORDS.length) {
  problems.push(`2024~2025 겹치는 구간이 ${MONTHLY_RECORDS.length}개월이 아니라 ${overlap.length}개월`);
} else {
  overlap.forEach((record, i) => {
    const mock = MONTHLY_RECORDS[i];
    if (mock) problems.push(...diff(record, mock));
  });
}

/* ── 결과 ── */

if (problems.length > 0) {
  console.error(`❌ 변환이 어긋납니다 (${problems.length}건)\n`);
  console.error(problems.slice(0, 12).map((p) => "  · " + p).join("\n"));
  process.exit(1);
}

console.log("✅ 체크포인트 통과\n");
console.log(`  · 시드 행 수: ${mapped.length}개월 (2023-01 ~ 2025-12)`);
console.log(`  · 순서: 과거 → 최신, 빠진 달 없음`);
console.log(`  · 2024~2025년 24개월이 mockData 와 **완전히 동일**`);
console.log(`  · numeric 이 문자열로 와도 숫자로 변환됨 (절반을 문자열로 넣어 확인)\n`);

// 화면에 뜰 KPI 기대값 — Supabase로 갈아탄 뒤 이 숫자가 그대로여야 한다
console.log("  KPI 기대값 (DB에서 계산 · Mock과 같아야 함)");
for (const [period, months] of Object.entries(PERIOD_MONTHS) as [Period, number][]) {
  const w = mapped.slice(mapped.length - months);
  const revenue = w.reduce((a, r) => a + r.revenue, 0);
  const signups = w.reduce((a, r) => a + r.signups, 0);
  const active = Math.round(w.reduce((a, r) => a + r.activeUsers, 0) / w.length);
  const rate =
    Math.round((w.reduce((a, r) => a + r.conversions, 0) / w.reduce((a, r) => a + r.visits, 0)) * 1000) / 10;
  console.log(
    `    ${period.padEnd(10)} 총매출 ${revenue.toLocaleString()} · 신규가입 ${signups.toLocaleString()} · 활성 ${active.toLocaleString()} · 전환율 ${rate}%`,
  );
}
