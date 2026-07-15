-- verify_0005.sql
-- RLS 정책 3패턴이 의도대로 동작하는지 확인한다.
--
-- ⚠️ 가장 중요한 함정: SQL Editor 는 service_role 로 돌아 **RLS 를 우회한다.**
--    그래서 여기서 "select 다 된다" 를 봐도 아무 의미가 없다.
--    진짜 검증은 (B) 처럼 특정 사용자로 가장(impersonate)해서 해야 한다.

-- ═══ (A) 구성 점검 — SQL Editor 로 확인 가능 ═══════════════════

-- ① 정책이 기대대로 붙었나
select tablename, policyname, cmd, roles
from pg_policies
where schemaname = 'public'
  and tablename in ('profiles', 'subscriptions', 'feedback', 'admin_users', 'audit_logs')
order by tablename, cmd, policyname;
-- 기대:
--   admin_users   → 관리자만 명단 조회 (SELECT)
--   audit_logs    → 관리자는 감사 로그 조회 (SELECT)
--   feedback      → 읽기 모두(SELECT) · 본인 작성(INSERT) · 본인 수정(UPDATE) ·
--                   본인 삭제(DELETE) · 관리자 전체 삭제(DELETE)
--   profiles      → 본인 조회 + 관리자 전체 조회(SELECT) · 본인 수정 + 관리자 전체 수정(UPDATE)
--   subscriptions → 본인 조회 + 관리자 전체 조회(SELECT)

-- ② 다섯 테이블 모두 RLS 가 켜져 있나
select relname, relrowsecurity
from pg_class
where relnamespace = 'public'::regnamespace
  and relname in ('profiles', 'subscriptions', 'feedback', 'admin_users', 'audit_logs');
-- 기대: 전부 relrowsecurity = true

-- ③ is_admin() 이 재귀 없이 도는가 (그냥 호출해본다. 에러·무한루프 없이 false 면 정상)
select public.is_admin() as 나는_관리자인가;
-- 기대: false (SQL Editor 세션엔 auth.uid() 가 없으므로). 에러가 안 나는 게 핵심.

-- ═══ (B) 진짜 검증 — 사용자로 가장해서 RLS 를 실제로 태운다 ═══
-- SQL Editor 에서도 아래처럼 역할과 auth.uid() 를 흉내내면 RLS 가 실제로 걸린다.
-- 두 개의 유저 id 가 필요하다 (Authentication 에서 복사하거나 아래에서 확인):
--   select id, email from auth.users limit 5;

-- 아래 <일반유저>, <다른유저> 를 실제 uuid 로 바꿔 실행할 것.
-- 예시(패턴 a — 남의 프로필은 안 보인다):
/*
begin;
  set local role authenticated;
  set local request.jwt.claims = '{"sub":"<일반유저>","role":"authenticated"}';

  -- 내 프로필: 보여야 한다 (1행 기대)
  select count(*) as 내_프로필 from public.profiles where id = '<일반유저>';

  -- 남의 프로필: 안 보여야 한다 (0행 기대 — RLS 가 막는다)
  select count(*) as 남의_프로필 from public.profiles where id = '<다른유저>';
rollback;
*/

-- 예시(패턴 b — 피드백은 다 읽히지만, 남의 이름으론 못 쓴다):
/*
begin;
  set local role authenticated;
  set local request.jwt.claims = '{"sub":"<일반유저>","role":"authenticated"}';

  -- 남의 이름으로 작성 시도 → 막혀야 한다 (with check 위반 에러 기대)
  insert into public.feedback (author_id, body) values ('<다른유저>', '사칭 시도');
rollback;
*/

-- 예시(패턴 c — 관리자는 전부 본다):
/*
-- 먼저 서버 권한으로 관리자 지정 (service_role 만 가능하므로 SQL Editor 에서)
insert into public.admin_users (user_id) values ('<일반유저>') on conflict do nothing;

begin;
  set local role authenticated;
  set local request.jwt.claims = '{"sub":"<일반유저>","role":"authenticated"}';

  -- 이제 이 사람은 관리자 → 모든 프로필이 보여야 한다
  select count(*) as 전체_프로필 from public.profiles;   -- 전체 행 수 기대
rollback;

-- 검증 끝나면 관리자 지정 되돌리기
-- delete from public.admin_users where user_id = '<일반유저>';
*/

-- 예시(패턴 c 방어 — 관리자도 감사 로그는 못 고친다):
--   위 관리자 세션에서도 update/delete audit_logs 는 0004 의 불변 트리거가 막는다.
--   (SQL Editor 에서 직접 update 해봐도 'audit_logs 는 불변입니다' 에러가 난다)
