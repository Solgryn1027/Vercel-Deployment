-- test_rls_blocking.sql
-- RLS 차단 미니 테스트: 익명 / 본인 / 관리자 세 신분으로 같은 조회를 해본다.
--
-- ⚠️ SQL Editor 는 기본적으로 service_role 로 돌아 RLS 를 '우회'한다.
--    아래처럼 `set local role` + `request.jwt.claims` 로 신분을 흉내내야 RLS 가 실제로 걸린다.
--
-- 준비: 사용자 UUID 3개가 필요하다. Authentication 에 테스트 유저 3명을 만들거나,
--       아래로 확인해 <A> <B> <ADMIN> 을 바꿔 넣는다.
--   select id, email from auth.users order by created_at limit 5;
--
-- 실행법: 아래 블록을 '하나씩' 실행한다 (SQL Editor 는 마지막 select 결과만 보여주므로).
-- 안전: 전부 rollback 으로 감싸 데이터를 남기지 않는다.

-- ═══ 세팅 (rollback 될 것이므로 원본 데이터는 안전) ═════════════
begin;
  -- A·B 에게 구독을 하나씩 넣는다 (service_role 이라 RLS 우회하고 들어간다)
  insert into public.subscriptions (user_id, provider, plan, status, amount)
  values ('<A>', 'test', 'pro',  'active', 10000),
         ('<B>', 'test', 'free', 'active', 0);
  -- ADMIN 을 관리자로 지정
  insert into public.admin_users (user_id) values ('<ADMIN>') on conflict do nothing;

  -- ── (1) 익명(anon): 아무도 못 본다 ────────────────────────────
  set local role anon;
  select 'profiles' as 대상, count(*) as 보이는행 from public.profiles
  union all
  select 'subscriptions', count(*) from public.subscriptions;
  -- 기대: 둘 다 0행 (정책이 전부 to authenticated 라 anon 엔 열린 문이 없다)
rollback;

-- ─────────────────────────────────────────────────────────────
begin;
  insert into public.subscriptions (user_id, provider, plan, status, amount)
  values ('<A>', 'test', 'pro', 'active', 10000),
         ('<B>', 'test', 'free', 'active', 0);

  -- ── (2) 본인(A): 자기 것만 ────────────────────────────────────
  set local role authenticated;
  set local request.jwt.claims = '{"sub":"<A>","role":"authenticated"}';

  select 'A→내 프로필'  as 검사, count(*) as 행 from public.profiles where id = '<A>'
  union all
  select 'A→B 프로필',   count(*) from public.profiles where id = '<B>'
  union all
  select 'A→구독(전체조회 시도)', count(*) from public.subscriptions;
  -- 기대: 내 프로필=1 · B 프로필=0 · 구독=1 (WHERE 없이 다 긁어도 내 것 1건만 나온다)
rollback;

-- ─────────────────────────────────────────────────────────────
begin;
  insert into public.subscriptions (user_id, provider, plan, status, amount)
  values ('<A>', 'test', 'pro', 'active', 10000),
         ('<B>', 'test', 'free', 'active', 0);
  insert into public.admin_users (user_id) values ('<ADMIN>') on conflict do nothing;

  -- ── (3) 관리자(ADMIN): 전부 ───────────────────────────────────
  set local role authenticated;
  set local request.jwt.claims = '{"sub":"<ADMIN>","role":"authenticated"}';

  select 'admin→프로필 전체' as 검사, count(*) as 행 from public.profiles
  union all
  select 'admin→구독 전체',    count(*) from public.subscriptions
  union all
  select 'admin→감사로그',     count(*) from public.audit_logs;
  -- 기대: 프로필=전체 사용자 수 · 구독=2(A,B) · 감사로그=조회됨(0 이상, 에러 아님)
rollback;

-- ═══ 음성 대조: 관리자도 감사 로그는 못 고친다 (0004 불변) ═══════
-- 위 (3) 관리자 세션에서도 update/delete audit_logs 는 트리거가 막는다.
-- 확인: update public.audit_logs set action='x' where true;  → 'audit_logs 는 불변' 에러
