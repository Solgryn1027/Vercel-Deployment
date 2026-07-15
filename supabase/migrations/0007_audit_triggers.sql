-- 0007_audit_triggers.sql
-- profiles·subscriptions 의 변경을 audit_logs 에 자동으로 남긴다.
--   · UPDATE / DELETE 에서 트리거가 돈다 (INSERT=생성은 이번엔 안 남긴다)
--   · metadata(jsonb)에 {before, after} 로 '바뀐 값만' 담는다
--
-- ⚠️ 컬럼 이름: audit_logs 의 jsonb 컬럼은 'details' 가 아니라 'metadata' 다 (0004).
--    그래서 여기에 담는다.
--
-- ── 왜 '전체'가 아니라 '일부'만 담나 ──────────────────────────
--   · profiles.usage_count 는 사용량 제한 때문에 쉴 새 없이 바뀐다. 이걸 다 남기면
--     audit_logs 가 소음으로 뒤덮여 정작 중요한 변경(요금제·탈퇴)을 못 찾는다.
--   · 그래서 '추적할 컬럼'을 트리거에서 골라 넘긴다 (아래 create trigger 의 인자).
--   · 그 컬럼들이 '하나도 안 바뀐' UPDATE 는 아예 기록하지 않는다.
--
-- ── 왜 SECURITY DEFINER 인가 ──────────────────────────────────
--   audit_logs 에는 INSERT 정책이 없다(서버만 접근). 일반 사용자가 자기 프로필을
--   고칠 때 이 트리거가 도는데, definer 가 아니면 그 INSERT 가 RLS 에 막힌다.
--   definer(소유자 권한)로 돌아 RLS 를 우회해 기록한다. auth.uid() 는 그대로
--   '실제로 고친 사람' 을 가리킨다(정의자 권한과 무관하게 세션 값이다).

-- ═══ 공통 트리거 함수 (두 테이블이 함께 쓴다) ═══════════════════
create or replace function public.log_audit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  watched  text[] := tg_argv;         -- 추적할 컬럼들 (트리거에서 넘겨받는다)
  col      text;
  old_j    jsonb;
  new_j    jsonb;
  before_j jsonb := '{}'::jsonb;
  after_j  jsonb := '{}'::jsonb;
  changed  boolean := false;
  rec_id   text;
begin
  if tg_op = 'UPDATE' then
    old_j := to_jsonb(old);
    new_j := to_jsonb(new);

    -- 추적 컬럼 중 '실제로 바뀐 것' 만 before/after 에 담는다
    foreach col in array watched loop
      if old_j -> col is distinct from new_j -> col then   -- is distinct from: null 도 올바르게 비교
        before_j := before_j || jsonb_build_object(col, old_j -> col);
        after_j  := after_j  || jsonb_build_object(col, new_j -> col);
        changed  := true;
      end if;
    end loop;

    if not changed then
      return null;   -- 추적 컬럼이 안 바뀐 UPDATE 는 남기지 않는다 (소음 방지)
    end if;

    rec_id := new_j ->> 'id';

  elsif tg_op = 'DELETE' then
    old_j := to_jsonb(old);
    -- 삭제는 '무엇이 사라졌나' 가 중요하다. 추적 컬럼의 마지막 값을 before 에 담는다
    foreach col in array watched loop
      before_j := before_j || jsonb_build_object(col, old_j -> col);
    end loop;
    rec_id := old_j ->> 'id';
  end if;

  insert into public.audit_logs (actor_id, action, target_table, target_id, metadata)
  values (
    auth.uid(),                                   -- 누가 했나. 서버(service_role)면 null = '시스템'
    tg_table_name || '.' || lower(tg_op),         -- 예: 'profiles.update', 'subscriptions.delete'
    tg_table_name,
    rec_id,
    jsonb_build_object('before', before_j, 'after', after_j)
  );

  return null;   -- AFTER 트리거라 반환값은 무시된다
end;
$$;

comment on function public.log_audit() is
  'profiles·subscriptions 변경을 audit_logs 에 기록. 추적 컬럼은 트리거 인자로 받는다.';

-- ═══ profiles 트리거 ═════════════════════════════════════════
-- 추적: 요금제(plan)·표시이름·탈퇴(deleted_at). usage_count 는 일부러 뺀다(너무 자주 바뀜).
drop trigger if exists profiles_audit on public.profiles;
create trigger profiles_audit
  after update or delete on public.profiles
  for each row
  execute function public.log_audit('plan', 'display_name', 'deleted_at');

-- ═══ subscriptions 트리거 ════════════════════════════════════
-- 추적: 상태·요금제·해지시각·탈퇴, 그리고 user_id(삭제 후 '누구 것이었나' 를 알기 위해).
drop trigger if exists subscriptions_audit on public.subscriptions;
create trigger subscriptions_audit
  after update or delete on public.subscriptions
  for each row
  execute function public.log_audit('status', 'plan', 'canceled_at', 'deleted_at', 'user_id');

-- ── 참고 ──────────────────────────────────────────────────────
-- · 재귀 없음: 이 트리거는 audit_logs 에 INSERT 만 한다. audit_logs 의 트리거는
--   UPDATE/DELETE 만 막으므로(0004) 서로 부딪히지 않는다.
-- · service_role(결제 웹훅 등)의 변경도 트리거는 그대로 돈다 → 그 경우 actor_id 는 null.
-- · soft delete(deleted_at 을 채우는 UPDATE)는 'profiles.update' 로 남고,
--   metadata.before.deleted_at = null → after = 시각 으로 '탈퇴 시점' 이 보인다.
