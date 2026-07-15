-- 0006_status_enums.sql
-- 상태 값을 text+CHECK 에서 postgres enum 으로 바꾼다. 데이터는 그대로 보존한다.
--
--   plan                → plan_tier            (profiles.plan, subscriptions.plan 공용)
--   subscription.status → subscription_status  (subscriptions.status)
--   voc.status          → 보류 (voc_entries 테이블이 아직 없다. 아래 맨 끝 참고)
--
-- ── 왜 enum 으로 바꾸나 ────────────────────────────────────────
-- text+CHECK 는 오타('activ')를 넣으려다 막히긴 하지만, 값이 코드 곳곳에 문자열로 흩어진다.
-- enum 은 값 집합을 타입 하나로 못 박아 '안정화'하고, 선언 순서대로 정렬도 된다
-- (free < pro < enterprise → order by plan 이 등급 순으로 나온다).
--
-- ── enum 의 대가 (알고 쓰자) ──────────────────────────────────
--   · 값 추가는 쉽다:   alter type plan_tier add value 'team';
--   · 값 삭제·이름변경은 어렵다: 타입을 다시 만들어야 한다. 그래서 값 집합이
--     자주 바뀌는 컬럼에는 안 맞는다. plan/status 는 잘 안 바뀌므로 enum 이 맞다.
--
-- ── 안전 장치 ─────────────────────────────────────────────────
--   · 전체를 한 트랜잭션으로 감싼다. 중간에 실패하면 통째로 되돌아간다(원상복구).
--   · 타입 변경 전에 '예상 밖 값'이 있으면 변환이 실패한다 → STEP 0 에서 먼저 확인.
--   · ⚠️ 타입 변경은 테이블을 다시 쓰고(rewrite) ACCESS EXCLUSIVE 락을 잡는다.
--       지금은 테이블이 작아 순식간이지만, 행이 수백만이면 짧은 잠금이 생긴다.

-- ═══ STEP 0: 사전 점검 (이 트랜잭션 밖에서 먼저 눈으로 확인) ═══
-- 아래를 실행해 enum 에 없는 값이 있으면, 먼저 그 데이터부터 바로잡아야 한다.
-- (CHECK 제약이 이미 있어 보통은 깨끗하지만, 확인은 공짜다)
--
--   select distinct plan   from public.profiles;
--   select distinct plan   from public.subscriptions;
--   select distinct status from public.subscriptions;
--
-- 기대: free/pro/enterprise, 그리고 trialing/active/past_due/canceled/incomplete 뿐.

begin;

-- ═══ STEP 1: enum 타입을 만든다 ═══════════════════════════════
-- 선언 순서 = 정렬 순서다. plan 은 등급이 낮은 것부터, status 는 수명주기 순서로 둔다.
create type public.plan_tier as enum (
  'free', 'pro', 'enterprise'
);

create type public.subscription_status as enum (
  'trialing', 'active', 'past_due', 'canceled', 'incomplete'
);

-- ═══ STEP 2: profiles.plan 전환 ══════════════════════════════
-- default('free')가 text 라, 타입을 바꾸기 전에 떼어내야 한다.
-- (안 떼면 default 표현식을 enum 으로 못 바꿔 실패한다)
alter table public.profiles alter column plan drop default;

-- enum 이 값 집합을 강제하므로 옛 CHECK 는 필요 없어진다. 먼저 없앤다.
alter table public.profiles drop constraint if exists profiles_plan_check;

-- 실제 전환. USING ...::plan_tier 가 기존 문자열을 enum 값으로 그대로 옮긴다 (데이터 보존).
alter table public.profiles
  alter column plan type public.plan_tier using plan::public.plan_tier;

-- default 를 enum 값으로 다시 붙인다.
alter table public.profiles alter column plan set default 'free';

-- ═══ STEP 3: subscriptions.plan 전환 (같은 plan_tier 재사용) ══
alter table public.subscriptions drop constraint if exists subscriptions_plan_check;

alter table public.subscriptions
  alter column plan type public.plan_tier using plan::public.plan_tier;
-- 이 컬럼은 default 가 없었으므로 다시 붙일 것도 없다.

-- ═══ STEP 4: subscriptions.status 전환 ═══════════════════════
alter table public.subscriptions drop constraint if exists subscriptions_status_check;

alter table public.subscriptions
  alter column status type public.subscription_status using status::public.subscription_status;

commit;

-- ⚠️ profiles_plan_idx / subscriptions_status_idx 는 타입 변경 시 자동으로 다시 만들어진다.
--    별도로 손댈 필요 없다.

-- ═══ voc.status 는 왜 안 했나 ════════════════════════════════
-- voc_entries 테이블이 아직 없다(0005 에서 '지금은 만들지 않음'으로 결정).
-- 그래서 바꿀 컬럼 자체가 없다. VOC 기능을 만들 때, 그 테이블 마이그레이션에서
-- 처음부터 enum 으로 선언하면 된다 (전환이 아니라 신규 생성이라 더 간단하다):
--
--   create type public.voc_status as enum ( ... 실제 상태 값 ... );
--   create table public.voc_entries ( ..., status public.voc_status not null, ... );
--
-- status 값 집합(open/in_progress/resolved 등)이 확정되면 그때 만든다.
