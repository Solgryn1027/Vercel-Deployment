-- verify_0004.sql
-- 0004 마이그레이션이 의도대로 동작하는지 확인한다.
-- Supabase SQL Editor 에서 하나씩 실행. 각 블록의 '기대' 를 확인할 것.
--
-- ⚠️ SQL Editor 는 관리자 권한이라 RLS 를 우회한다. 아래 ②③ 처럼 '막혀야 정상'인
--    검사는 SQL Editor 로는 온전히 확인되지 않는다 — 실제 앱에서 anon/authenticated
--    로 붙어봐야 한다. 다만 ①(불변)은 트리거라 SQL Editor 에서도 그대로 막힌다.

-- ── ① 감사 로그 불변성 — 이게 진짜 핵심이다 ──────────────────
-- 로그를 하나 넣고, 고치거나 지우려 해보고, 둘 다 막히는지 본다.

insert into public.audit_logs (action, metadata)
values ('test.checkpoint', '{"note":"verify"}');

-- (1) 수정 시도 → 막혀야 한다
do $$
begin
  update public.audit_logs set action = 'tampered' where action = 'test.checkpoint';
  raise exception '❌ 수정이 통과했다 — 불변 트리거가 없다';
exception
  when others then
    raise notice '✅ 수정 차단됨: %', sqlerrm;
end $$;

-- (2) 삭제 시도 → 막혀야 한다
do $$
begin
  delete from public.audit_logs where action = 'test.checkpoint';
  raise exception '❌ 삭제가 통과했다 — 불변 트리거가 없다';
exception
  when others then
    raise notice '✅ 삭제 차단됨: %', sqlerrm;
end $$;

-- 테스트 로그는 지울 수 없으므로(그게 정상), 남는다.
-- 정말 지우려면 트리거를 잠깐 내려야 한다 — '일부러 한 단계'가 안전장치다:
--   alter table public.audit_logs disable trigger audit_logs_no_delete;
--   delete from public.audit_logs where action = 'test.checkpoint';
--   alter table public.audit_logs enable trigger audit_logs_no_delete;

-- ── ② soft delete 가 조회에서 걸러지는가 (앱에서 확인) ────────
-- profiles·subscriptions 의 조회 정책은 deleted_at IS NULL 을 포함한다.
-- 즉 탈퇴 처리(deleted_at 채움)된 행은 본인이 로그인해도 안 보여야 한다.
--   확인법(앱): 내 프로필의 deleted_at 을 채운 뒤, 앱에서 내 프로필 조회 → 0행이어야 정상.

-- ── ③ RLS 구성 점검 (막혀야 할 것이 막히게 설정됐나) ─────────
-- 정책 목록을 눈으로 확인한다. 기대한 정책만 있어야 한다.
select tablename, policyname, cmd, roles
from pg_policies
where schemaname = 'public'
  and tablename in ('profiles', 'subscriptions', 'audit_logs')
order by tablename, policyname;
-- 기대:
--   profiles       → '본인 프로필만 조회'(SELECT), '본인 프로필만 수정'(UPDATE)
--   subscriptions  → '본인 구독만 조회'(SELECT)
--   audit_logs     → (정책 없음. 0행) ← service_role 만 접근

-- ── ④ RLS 가 실제로 켜져 있는가 ───────────────────────────────
select relname, relrowsecurity
from pg_class
where relname in ('profiles', 'subscriptions', 'audit_logs')
  and relnamespace = 'public'::regnamespace;
-- 기대: 세 테이블 모두 relrowsecurity = true

-- ── ⑤ 가입 시 프로필 자동 생성 (앱에서 확인) ─────────────────
-- 확인법: Authentication 에서 유저를 새로 만들거나 앱에서 회원가입 →
--   select count(*) from public.profiles where id = '<그 유저 id>';  → 1 이어야 정상
