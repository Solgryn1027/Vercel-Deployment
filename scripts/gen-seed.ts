/*
  시드 SQL 생성기 — mockData.ts를 읽어 supabase/migrations/0002_seed_dashboard_metrics.sql 을 만든다.

  실행: npx tsx scripts/gen-seed.ts

  ── 왜 손으로 안 쓰고 스크립트로 뽑나 ──────────────────────────
  36개월 × 14개 숫자 = 504개를 손으로 옮기면 오타가 반드시 난다.
  그리고 그 오타는 부서 합계 CHECK 제약에 걸려 INSERT 전체가 거부된다.
  mockData.ts를 직접 읽으면 Mock과 Supabase의 숫자가 **같다는 게 보장**된다.
  (그래야 전환 후 화면이 똑같은지 비교해서 검증할 수 있다)

  ── 2023년은 새로 만든다 ──────────────────────────────────────
  Mock에는 24개월(2024~2025)뿐인데 3년치가 필요하다. 2023년 12개월을 지어낸다.
  난수를 고정 시드로 돌려서, 몇 번을 실행해도 **항상 같은 값**이 나오게 한다.
  (매번 달라지면 "어제 본 숫자와 다른데?" 하는 혼란이 생긴다)
*/

import { writeFileSync } from "node:fs";
import { CATEGORY_NAMES, DEPARTMENT_NAMES, MONTHLY_RECORDS } from "../lib/mockData";
import type { MonthlyRecord } from "../lib/mockData";

/** 고정 시드 난수. 같은 시드 → 항상 같은 결과 */
function makeRandom(seed: number): () => number {
  let t = seed;
  return () => {
    t += 0x6d2b79f5;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = makeRandom(20230101);

/** 값을 흔든다 (예: spread 0.06 → ±6%) */
const jitter = (base: number, spread: number) => base * (1 + (rand() * 2 - 1) * spread);

/** 매출은 천 원 단위로 딱 떨어지게 (mockData와 같은 관습) */
const toThousand = (n: number) => Math.round(n / 1000) * 1000;

/**
 * 총액을 4조각으로 쪼갠다.
 * 마지막 조각은 **나머지 전부**로 채운다 — 그래야 합이 총액과 정확히 일치한다.
 * (각각 반올림하면 합이 총액에서 몇 천 원씩 어긋나고, CHECK 제약에 걸린다)
 */
function splitExact(total: number, ratios: number[]): number[] {
  const parts = ratios.slice(0, -1).map((r) => toThousand(total * r));
  const used = parts.reduce((a, b) => a + b, 0);
  return [...parts, total - used];
}

/** 2023년 한 해를 지어낸다. 2024년 같은 달을 기준으로 15% 정도 작게 */
function build2023(): MonthlyRecord[] {
  const base2024 = MONTHLY_RECORDS.filter((r) => r.year === 2024);

  return base2024.map((ref) => {
    const revenue = toThousand(jitter(ref.revenue * 0.85, 0.06));

    // 2024년의 비중을 조금 흔들어서 쓴다 (부서 순위가 매년 똑같으면 부자연스럽다)
    const deptRatios = DEPARTMENT_NAMES.map((n) => jitter(ref.departments[n] / ref.revenue, 0.12));
    const catRatios = CATEGORY_NAMES.map((n) => jitter(ref.categories[n] / ref.revenue, 0.12));

    const deptValues = splitExact(revenue, normalize(deptRatios));
    const catValues = splitExact(revenue, normalize(catRatios));

    const signups = Math.round(jitter(ref.signups * 0.82, 0.08));
    const visits = Math.round(jitter(ref.visits * 0.84, 0.08));

    return {
      year: 2023,
      month: ref.month,
      revenue,
      signups,
      activeUsers: Math.round(jitter(ref.activeUsers * 0.83, 0.07)),
      visits,
      // mockData와 같은 관습: 전환 수 = 신규가입 수
      conversions: signups,
      departments: Object.fromEntries(
        DEPARTMENT_NAMES.map((n, i) => [n, deptValues[i] ?? 0]),
      ) as MonthlyRecord["departments"],
      categories: Object.fromEntries(
        CATEGORY_NAMES.map((n, i) => [n, catValues[i] ?? 0]),
      ) as MonthlyRecord["categories"],
    };
  });
}

/** 비중의 합을 1로 맞춘다 */
function normalize(ratios: number[]): number[] {
  const total = ratios.reduce((a, b) => a + b, 0);
  return ratios.map((r) => r / total);
}

/* ── 36개월 조립 ── */

const ALL: MonthlyRecord[] = [...build2023(), ...MONTHLY_RECORDS];

/* ── 검사: DB에 보내기 전에 여기서 먼저 막는다 ── */

const problems: string[] = [];

for (const r of ALL) {
  const at = `${r.year}-${String(r.month).padStart(2, "0")}`;
  const deptSum = DEPARTMENT_NAMES.reduce((a, n) => a + r.departments[n], 0);
  const catSum = CATEGORY_NAMES.reduce((a, n) => a + r.categories[n], 0);

  if (deptSum !== r.revenue) problems.push(`${at}: 부서 합 ${deptSum} ≠ 매출 ${r.revenue}`);
  if (catSum !== r.revenue) problems.push(`${at}: 카테고리 합 ${catSum} ≠ 매출 ${r.revenue}`);
  if (r.conversions > r.visits) problems.push(`${at}: 전환 ${r.conversions} > 방문 ${r.visits}`);
  if (r.revenue < 0 || r.signups < 0 || r.activeUsers < 0) problems.push(`${at}: 음수 값`);
  if (DEPARTMENT_NAMES.some((n) => r.departments[n] < 0)) problems.push(`${at}: 부서 매출 음수`);
  if (CATEGORY_NAMES.some((n) => r.categories[n] < 0)) problems.push(`${at}: 카테고리 매출 음수`);
}

const months = ALL.map((r) => `${r.year}-${r.month}`);
if (new Set(months).size !== months.length) problems.push("같은 달이 두 번 들어있다");

if (problems.length > 0) {
  console.error("❌ 제약 위반 — SQL을 만들지 않는다:\n" + problems.map((p) => "  · " + p).join("\n"));
  process.exit(1);
}

/* ── SQL 출력 ── */

const rows = ALL.map((r) => {
  const at = `${r.year}-${String(r.month).padStart(2, "0")}-01T00:00:00Z`;
  const d = r.departments;
  const c = r.categories;
  return `  ('${at}', ${r.revenue}, ${r.signups}, ${r.activeUsers}, ${r.visits}, ${r.conversions}, ${d.영업팀}, ${d.마케팅팀}, ${d.제품팀}, ${d.고객지원팀}, ${c.구독}, ${c.라이선스}, ${c.컨설팅}, ${c.기타})`;
}).join(",\n");

const sql = `-- 0002_seed_dashboard_metrics.sql
-- 3년치(36개월) 시드. 2023-01 ~ 2025-12. 1행 = 1개월.
--
-- ⚠️ 이 파일은 손으로 고치지 말 것. scripts/gen-seed.ts 가 만든다.
--    (숫자를 손으로 고치면 부서·카테고리 합계 CHECK 제약에 걸린다)
--    다시 만들기: npx tsx scripts/gen-seed.ts
--
-- 2024~2025년 24개월은 lib/mockData.ts 와 **숫자가 완전히 같다.**
-- 그래야 Supabase로 갈아탄 뒤 화면이 이전과 똑같은지 비교해서 확인할 수 있다.
-- 2023년 12개월은 3년치를 채우려고 새로 만든 값이다 (고정 시드라 항상 같다).

insert into public.dashboard_metrics
  (recorded_at, revenue, signups, active_users, visits, conversions,
   dept_sales, dept_marketing, dept_product, dept_support,
   cat_subscription, cat_license, cat_consulting, cat_etc)
values
${rows}
-- 여러 번 실행해도 안전하다. 같은 달이 이미 있으면 덮어쓴다
on conflict (recorded_at) do update set
  revenue          = excluded.revenue,
  signups          = excluded.signups,
  active_users     = excluded.active_users,
  visits           = excluded.visits,
  conversions      = excluded.conversions,
  dept_sales       = excluded.dept_sales,
  dept_marketing   = excluded.dept_marketing,
  dept_product     = excluded.dept_product,
  dept_support     = excluded.dept_support,
  cat_subscription = excluded.cat_subscription,
  cat_license      = excluded.cat_license,
  cat_consulting   = excluded.cat_consulting,
  cat_etc          = excluded.cat_etc;
`;

writeFileSync("supabase/migrations/0002_seed_dashboard_metrics.sql", sql, "utf8");

console.log(`✅ 36개월 생성 · 제약 위반 0건`);
console.log(`   2023: ${ALL.filter((r) => r.year === 2023).length}행 (새로 만듦)`);
console.log(`   2024: ${ALL.filter((r) => r.year === 2024).length}행 (mockData 그대로)`);
console.log(`   2025: ${ALL.filter((r) => r.year === 2025).length}행 (mockData 그대로)`);
console.log(`   합계: ${ALL.length}행 → supabase/migrations/0002_seed_dashboard_metrics.sql`);
