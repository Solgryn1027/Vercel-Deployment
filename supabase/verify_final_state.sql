-- verify_final_state.sql
-- 0001~0007 을 모두 적용한 뒤, 최종 상태가 기대와 맞는지 한 번에 확인한다.
-- Supabase SQL Editor 에서 블록별로 실행.

-- ═══ ① 테이블 7개 + RLS 전부 켜짐 ════════════════════════════
select relname as 테이블, relrowsecurity as RLS켜짐
from pg_class
where relnamespace = 'public'::regnamespace and relkind = 'r'
  and relname in ('dashboard_metrics','dashboard_changes','profiles',
                  'subscriptions','audit_logs','admin_users','feedback')
order by relname;
-- 기대: 7행, 전부 RLS켜짐 = true

-- ═══ ② 정책 14개 (테이블별 개수) ═════════════════════════════
-- ⚠️ 0004 의 정책 3개(본인 프로필 조회·수정, 본인 구독 조회)는 0005 가 drop 후 재생성한다.
--    그래서 중복이 아니라 '대체' 다. 최종 개수는 17 이 아니라 14 여야 한다.
select tablename as 테이블, count(*) as 정책수
from pg_policies where schemaname = 'public'
group by tablename order by tablename;
-- 기대:
--   admin_users=1 · audit_logs=1 · dashboard_changes=1 ·
--   feedback=5 · profiles=4 · subscriptions=2   →  합계 14

select tablename, policyname, cmd
from pg_policies where schemaname = 'public'
order by tablename, cmd, policyname;
-- 기대(목록):
--   admin_users   : 관리자만 명단 조회 (SELECT)
--   audit_logs    : 관리자는 감사 로그 조회 (SELECT)
--   dashboard_changes : 누구나 변경 신호를 볼 수 있다 (SELECT)
--   feedback      : 읽기 모두(SELECT) · 본인 작성(INSERT) · 본인 수정(UPDATE) ·
--                   본인 삭제(DELETE) · 관리자 전체 삭제(DELETE)
--   profiles      : 본인 조회 + 관리자 전체 조회(SELECT) · 본인 수정 + 관리자 전체 수정(UPDATE)
--   subscriptions : 본인 조회 + 관리자 전체 조회(SELECT)

-- ═══ ③ 내가 만든 인덱스 7개가 다 있나 ════════════════════════
select indexname, tablename
from pg_indexes where schemaname = 'public'
  and indexname in (
    'dashboard_metrics_recorded_at_idx',
    'profiles_plan_idx',
    'subscriptions_user_idx', 'subscriptions_status_idx',
    'audit_logs_actor_idx', 'audit_logs_action_idx', 'audit_logs_created_idx')
order by tablename, indexname;
-- 기대: 위 7개가 모두 나온다. (PK·unique 제약이 만든 인덱스는 여기에 없어도 정상)

-- ═══ ④ enum 2개 + 값 ════════════════════════════════════════
select t.typname as enum, string_agg(e.enumlabel, ', ' order by e.enumsortorder) as 값
from pg_type t join pg_enum e on e.enumtypid = t.oid
where t.typname in ('plan_tier','subscription_status')
group by t.typname order by t.typname;
-- 기대:
--   plan_tier           = free, pro, enterprise
--   subscription_status = trialing, active, past_due, canceled, incomplete

-- ═══ ⑤ 함수 6개 + 트리거 9개 ════════════════════════════════
select proname as 함수 from pg_proc
where pronamespace = 'public'::regnamespace
  and proname in ('touch_dashboard_changes','set_updated_at','handle_new_user',
                  'prevent_audit_mutation','is_admin','log_audit')
order by proname;
-- 기대: 6행

select tgname as 트리거, relname as 테이블
from pg_trigger tg join pg_class c on c.oid = tg.tgrelid
where not tg.tgisinternal
  and c.relname in ('dashboard_metrics','profiles','subscriptions','audit_logs','feedback')
order by relname, tgname;
-- 기대(9개): dashboard_metrics_changed · profiles(set_updated_at, on_auth_user_created 는
--   auth.users 트리거라 여기 안 나옴, audit) ...
--   실제로 나오는 것: dashboard_metrics_changed · profiles_set_updated_at · profiles_audit ·
--   subscriptions_set_updated_at · subscriptions_audit · audit_logs_no_update ·
--   audit_logs_no_delete · feedback_set_updated_at   (= 8, auth.users 의 on_auth_user_created 는 별도)
select tgname from pg_trigger tg join pg_class c on c.oid = tg.tgrelid
where c.relname = 'users' and c.relnamespace = 'auth'::regnamespace and not tg.tgisinternal;
-- 기대: on_auth_user_created (auth.users 에 붙은 가입 트리거)

-- ═══ ⑥ 시드가 들어갔나 ═══════════════════════════════════════
select 'dashboard_metrics' as 테이블, count(*) as 행수 from public.dashboard_metrics
union all select 'dashboard_changes', count(*) from public.dashboard_changes;
-- 기대: dashboard_metrics=36 (3년치) · dashboard_changes=1 (신호 행)

-- ═══ ⑦ Realtime publication 에 신호 테이블이 올라갔나 ════════
select tablename from pg_publication_tables where pubname = 'supabase_realtime';
-- 기대: dashboard_changes 가 목록에 있어야 실시간이 동작한다
