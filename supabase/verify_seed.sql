-- verify_seed.sql
-- 0002 시드를 넣은 뒤 이걸 돌려서 제대로 들어갔는지 확인한다.
-- Supabase 대시보드 → SQL Editor 에 붙여넣고 하나씩 실행.

-- ① 행 수 — 3년치니까 36행이어야 한다
select count(*) as 전체행수 from public.dashboard_metrics;
-- 기대: 36

-- ② 연도별로 12개월씩 다 있나 (빠진 달이 있으면 차트에 구멍이 생긴다)
select
  extract(year from recorded_at)::int as 연도,
  count(*)                            as 개월수
from public.dashboard_metrics
group by 1
order by 1;
-- 기대: 2023→12 · 2024→12 · 2025→12

-- ③ 빠진 달 찾기 (② 가 12가 아닐 때만 보면 된다)
select to_char(m, 'YYYY-MM') as 빠진달
from generate_series('2023-01-01'::timestamptz, '2025-12-01'::timestamptz, '1 month') m
where not exists (
  select 1 from public.dashboard_metrics d where d.recorded_at = m
);
-- 기대: 0행

-- ④ 정합성 — 부서 합·카테고리 합이 매출과 같은가
--    CHECK 제약이 이미 막고 있으므로 0행이 정상이다.
--    여기서 행이 나온다면 제약이 안 걸려 있다는 뜻이다 (0001 마이그레이션을 다시 확인할 것)
select
  to_char(recorded_at, 'YYYY-MM') as 달,
  revenue                         as 매출,
  dept_sales + dept_marketing + dept_product + dept_support     as 부서합,
  cat_subscription + cat_license + cat_consulting + cat_etc     as 카테고리합
from public.dashboard_metrics
where dept_sales + dept_marketing + dept_product + dept_support <> revenue
   or cat_subscription + cat_license + cat_consulting + cat_etc <> revenue;
-- 기대: 0행

-- ⑤ 화면과 대조 — 이게 진짜 검증이다.
--    Mock으로 돌던 대시보드가 보여주던 값과 DB 계산 결과가 같아야 한다.
--    (같아야 "환경변수만 바꿨는데 화면이 그대로"라는 목표가 지켜진 것)
--
--    ⚠️ 주간/월간/분기는 최근 3/6/12개월 창이다 (lib/types.ts PERIOD_MONTHS).
--       활성사용자는 **더하지 않고 평균** 낸다. 전환율은 평균이 아니라 합계÷합계다.
with periods(period, months) as (
  values ('weekly', 3), ('monthly', 6), ('quarterly', 12)
)
select
  p.period                                              as 기간,
  sum(w.revenue)                                        as 총매출,
  sum(w.signups)                                        as 신규가입,
  round(avg(w.active_users))                            as 활성사용자,
  round(sum(w.conversions) / sum(w.visits) * 100, 1)    as 전환율
from periods p
join lateral (
  select * from public.dashboard_metrics
  order by recorded_at desc
  limit p.months
) w on true
group by p.period, p.months
order by p.months;
--
-- 기대 (Mock이 보여주던 값과 동일해야 한다):
--   weekly    (3개월)  총매출 1,027,397,000 · 신규가입 10,166 · 활성 63,605 · 전환율 3.4%
--   monthly   (6개월)  총매출 2,013,562,000 · 신규가입 21,656 · 활성 63,309 · 전환율 3.7%
--   quarterly (12개월) 총매출 3,905,653,000 · 신규가입 40,699 · 활성 59,457 · 전환율 3.6%
--
-- 한 자리라도 다르면 시드가 잘못 들어간 것이다.
