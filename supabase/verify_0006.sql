-- verify_0006.sql
-- enum 전환이 데이터를 보존하며 끝났는지 확인한다. SQL Editor 에서 실행.

-- ── ① 전환 전에 개수를 기록해 둔다 (전환 실행 '전'에 미리 찍어두면 좋다) ──
-- select count(*) as p from public.profiles;
-- select count(*) as s from public.subscriptions;

-- ── ② 컬럼 타입이 정말 enum 으로 바뀌었나 ──────────────────────
select table_name, column_name, data_type, udt_name
from information_schema.columns
where table_schema = 'public'
  and (table_name, column_name) in (
    values ('profiles','plan'), ('subscriptions','plan'), ('subscriptions','status')
  )
order by table_name, column_name;
-- 기대: data_type = 'USER-DEFINED',
--       udt_name = 'plan_tier' (plan 둘) · 'subscription_status' (status)

-- ── ③ 값이 그대로 살아있나 (전환 전후 분포가 같아야 한다) ──────
select 'profiles.plan' as col, plan::text as value, count(*)
from public.profiles group by plan
union all
select 'subscriptions.plan', plan::text, count(*)
from public.subscriptions group by plan
union all
select 'subscriptions.status', status::text, count(*)
from public.subscriptions group by status
order by col, value;
-- 기대: 전환 전 select distinct 로 봤던 값·개수와 완전히 같아야 한다. 사라진 행이 없어야 한다.

-- ── ④ default 가 enum 으로 다시 붙었나 (profiles.plan) ─────────
select column_name, column_default
from information_schema.columns
where table_schema = 'public' and table_name = 'profiles' and column_name = 'plan';
-- 기대: column_default 에 'free'::plan_tier

-- ── ⑤ 정렬이 등급 순으로 되나 (enum 선언 순서의 효과) ─────────
select unnest(enum_range(null::public.plan_tier))::text as plan_순서;
-- 기대: free → pro → enterprise (선언 순서)

-- ── ⑥ enum 이 잘못된 값을 막나 (음성 대조 — 막혀야 정상) ──────
do $$
begin
  update public.profiles set plan = 'gold' where false;  -- where false: 실제로 안 바꾼다
  raise notice '(도달하면 무의미) ';
exception when others then
  raise notice '✅ enum 이 잘못된 값을 거부: %', sqlerrm;
end $$;
-- 참고: where false 라 행은 안 건드리지만, 'gold'::plan_tier 캐스팅 단계에서 막힌다.
--       '✅ ... 거부' 가 뜨면 enum 이 값 집합을 강제하고 있다는 뜻.

-- ── 값을 추가해야 할 때 (참고) ───────────────────────────────
-- alter type public.plan_tier add value 'team' before 'enterprise';
--   · 트랜잭션 밖에서 실행하고, 추가한 값은 다음 문장부터 쓸 수 있다.
--   · 삭제·이름변경은 이 방법이 없다 — 타입을 새로 만들어 옮겨야 한다.
