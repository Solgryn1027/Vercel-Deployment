-- 0001_dashboard_metrics.sql
-- 대시보드의 원천 데이터 테이블. 1행 = 1개월.
--
-- ── 왜 '화면 모양'이 아니라 '원천 사실'을 저장하나 ─────────────────
-- 화면에 보이는 값(KPI 값, 증감률, 비율)은 전부 **계산 결과**다.
-- 계산 결과를 저장하면 원본이 바뀔 때 같이 안 바뀌어서 조용히 틀린 값이 남는다.
-- 그래서 여기엔 '센 것'만 넣는다. 계산은 lib/data-source.ts가 한다.
--
-- 이 테이블에 없는 것과 그 이유:
--   · change_rate → 직전 기간과 비교해 매번 계산한다 (저장하면 낡는다)
--   · period      → 주간/월간/분기는 같은 월별 데이터를 3·6·12개월로 자른 창일 뿐이다
--                   (기간별로 저장하면 같은 사실이 3벌 복제된다)
--   · label/value → '총매출'이라는 이름과 값은 표시용이다. 여기선 revenue 컬럼이 그 원본이다

create table public.dashboard_metrics (
  id           uuid primary key default gen_random_uuid(),

  -- 그 달을 가리키는 시점 (매월 1일 00:00 UTC). 한 달에 한 행만 존재한다
  recorded_at  timestamptz not null,

  -- ── 원천 수치 (센 것) ──────────────────────────────
  revenue      numeric(14, 2) not null,  -- 그 달 매출 (원)
  signups      numeric(12, 0) not null,  -- 신규가입 (명)
  active_users numeric(12, 0) not null,  -- 활성 사용자 (명). 합이 아니라 평균 내는 지표다
  visits       numeric(12, 0) not null,  -- 방문 수 — 전환율의 분모
  conversions  numeric(12, 0) not null,  -- 전환 수 — 전환율의 분자

  -- ── 부서별 매출 (바 차트) ──────────────────────────
  dept_sales     numeric(14, 2) not null,  -- 영업팀
  dept_marketing numeric(14, 2) not null,  -- 마케팅팀
  dept_product   numeric(14, 2) not null,  -- 제품팀
  dept_support   numeric(14, 2) not null,  -- 고객지원팀

  -- ── 카테고리별 매출 (파이 차트) ────────────────────
  cat_subscription numeric(14, 2) not null,  -- 구독
  cat_license      numeric(14, 2) not null,  -- 라이선스
  cat_consulting   numeric(14, 2) not null,  -- 컨설팅
  cat_etc          numeric(14, 2) not null,  -- 기타

  created_at   timestamptz not null default now(),

  -- 한 달에 두 행이 생기면 매출이 두 배로 잡힌다. DB가 막는다
  constraint dashboard_metrics_month_unique unique (recorded_at),

  -- 매출은 마이너스가 될 수 없다
  constraint dashboard_metrics_nonneg check (
    revenue >= 0 and signups >= 0 and active_users >= 0
    and visits >= 0 and conversions >= 0
  ),

  -- 전환 수가 방문 수보다 많으면 전환율이 100%를 넘는다. 있을 수 없는 일이다
  constraint dashboard_metrics_conversions_le_visits check (conversions <= visits),

  -- ⚠️ 이 프로젝트의 핵심 정합성.
  -- 부서와 카테고리는 **같은 매출을 다른 각도로 쪼갠 것**이라 합이 같아야 한다.
  -- Mock에선 주석으로만 부탁했지만, 여기선 DB가 거부한다.
  -- (numeric은 오차 없는 십진수라서 등호 비교가 정확하다. float이면 못 할 검사다)
  constraint dashboard_metrics_dept_sum check (
    dept_sales + dept_marketing + dept_product + dept_support = revenue
  ),
  constraint dashboard_metrics_cat_sum check (
    cat_subscription + cat_license + cat_consulting + cat_etc = revenue
  )
);

-- 조회는 언제나 "최근 N개월"이다. 시간 순 정렬을 빠르게 한다
create index dashboard_metrics_recorded_at_idx
  on public.dashboard_metrics (recorded_at desc);

comment on table public.dashboard_metrics is
  '대시보드 원천 데이터. 1행 = 1개월. KPI·증감률·비율은 저장하지 않고 서버가 계산한다.';
comment on column public.dashboard_metrics.recorded_at is
  '그 달의 1일. 월 단위 데이터이므로 일/시간은 의미 없다.';
comment on column public.dashboard_metrics.active_users is
  '활성 사용자. 기간을 합칠 때 더하지 말고 평균 낼 것 (같은 사람이 여러 달 활동한다).';

-- ── 접근 제어 ────────────────────────────────────────────────
-- RLS를 켜고 정책을 하나도 만들지 않는다 = anon 키로는 아무것도 못 읽는다.
-- 우리 서버(service_role)는 RLS를 우회하므로 정상 동작한다.
--
-- 즉 브라우저가 이 테이블에 직접 접근할 길이 없다. 우리 구조와 정확히 맞는다:
--   [브라우저] → /api/dashboard → [서버: service_role] → Supabase
--
-- ⚠️ RLS를 켜지 않으면 anon 키(브라우저에 공개되는 값)만으로 사내 매출이 전부 읽힌다.
alter table public.dashboard_metrics enable row level security;
