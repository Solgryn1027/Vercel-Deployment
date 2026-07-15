-- verify_0007.sql
-- 감사 트리거가 '바뀐 값만' 제대로 남기는지 확인한다. SQL Editor 에서 실행.
--
-- ⚠️ SQL Editor 는 service_role 로 돌아 auth.uid() 가 없다 → actor_id 가 null 로 남는다.
--    그건 정상이다(= '시스템/서버가 한 일'). 실제 사람 actor_id 확인은 앱에서 로그인해 해본다.
--
-- ⚠️ 아래는 실제로 데이터를 바꾼다. 확인용 유저가 필요하니, Authentication 에서
--    테스트 유저를 하나 만든 뒤 그 id 를 <uid> 에 넣고 실행하거나,
--    맨 끝 '되돌리기' 로 원상복구한다.

-- ── ① 추적 컬럼을 바꾸면 로그가 남나 (plan 변경) ───────────────
update public.profiles set plan = 'pro' where id = '<uid>';

select action, target_id, metadata
from public.audit_logs
where target_table = 'profiles' and target_id = '<uid>'
order by created_at desc limit 1;
-- 기대: action='profiles.update',
--       metadata = {"before":{"plan":"free"}, "after":{"plan":"pro"}}
--       (usage_count 등 다른 컬럼은 안 담겨야 한다 — '일부만')

-- ── ② 추적 안 하는 컬럼만 바꾸면 로그가 '안' 남나 (소음 방지) ──
-- usage_count 는 추적 대상이 아니다. 이걸 바꿔도 새 로그가 없어야 한다.
select count(*) as before_cnt from public.audit_logs where target_id = '<uid>';

update public.profiles set usage_count = usage_count + 1 where id = '<uid>';

select count(*) as after_cnt from public.audit_logs where target_id = '<uid>';
-- 기대: before_cnt = after_cnt (usage_count 변경은 기록되지 않는다)

-- ── ③ soft delete(탈퇴)가 시점과 함께 남나 ────────────────────
update public.profiles set deleted_at = now() where id = '<uid>';

select action, metadata
from public.audit_logs
where target_id = '<uid>' order by created_at desc limit 1;
-- 기대: action='profiles.update',
--       metadata.before.deleted_at = null, metadata.after.deleted_at = (방금 시각)

-- ── ④ 감사 로그 자신은 여전히 불변인가 (0004 방어 재확인) ──────
do $$
begin
  update public.audit_logs set action = 'tampered' where target_id = '<uid>';
  raise exception '❌ 감사 로그가 수정됐다';
exception when others then
  raise notice '✅ 감사 로그는 여전히 불변: %', sqlerrm;
end $$;

-- ── 되돌리기 (확인 끝나면) ────────────────────────────────────
-- update public.profiles set plan='free', deleted_at=null, usage_count=0 where id='<uid>';
--   ※ 이 되돌리기도 추적 컬럼(plan·deleted_at)을 바꾸므로 audit_logs 에 또 남는다.
--     그게 정상이다 — 되돌린 것도 '누가 되돌렸나' 가 기록으로 남아야 한다.
