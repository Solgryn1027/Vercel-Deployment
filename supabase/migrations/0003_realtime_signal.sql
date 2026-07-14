-- 0003_realtime_signal.sql
-- 실시간 갱신용 '신호' 테이블.
--
-- ── 왜 매출 테이블을 직접 구독하지 않나 ────────────────────────
-- Supabase Realtime은 **브라우저가 Supabase에 직접 붙는** 방식이고,
-- 이벤트는 RLS를 그대로 따른다. dashboard_metrics 를 브라우저가 구독하려면
-- anon 에게 SELECT 를 열어줘야 하는데, anon 키는 브라우저 번들에 공개되는 값이다.
-- 즉 **키만 알면 누구나 사내 매출 3년치를 읽게 된다.**
--
-- 그래서 매출 테이블은 계속 잠가두고, "뭔가 바뀌었다"는 **시각 하나만** 담긴
-- 빈 테이블을 따로 만들어 그것만 공개한다. 여기엔 숫자가 없으므로 새어도 잃을 게 없다.
--
--   [Studio에서 행 수정] → 트리거 → dashboard_changes.changed_at 갱신
--        → Realtime → [브라우저] "바뀌었네" → fetch("/api/dashboard")
--        → [서버 service_role] → 집계 → KPI 갱신
--
-- 브라우저는 여전히 매출을 DB에서 직접 읽지 않는다. (CLAUDE.md §4-2)

-- ── 신호 테이블 ──────────────────────────────────────────────
-- 행은 딱 하나만 존재한다. 내용은 '마지막으로 바뀐 시각' 뿐이다.
create table public.dashboard_changes (
  id         smallint primary key default 1,
  changed_at timestamptz not null default now(),

  -- 행이 여러 개 생기면 어느 걸 봐야 할지 알 수 없다. 하나로 못 박는다
  constraint dashboard_changes_single_row check (id = 1)
);

insert into public.dashboard_changes (id) values (1) on conflict (id) do nothing;

comment on table public.dashboard_changes is
  '실시간 갱신 신호. 매출 값은 없고 바뀐 시각만 있다. 브라우저가 구독해도 안전하다.';

-- ── 트리거: 매출이 바뀌면 신호를 찍는다 ──────────────────────
create or replace function public.touch_dashboard_changes()
returns trigger
language plpgsql
security definer            -- 신호 테이블은 RLS로 쓰기가 막혀 있으므로 함수 소유자 권한으로 쓴다
set search_path = public
as $$
begin
  update public.dashboard_changes set changed_at = now() where id = 1;
  return null;
end;
$$;

-- ⚠️ FOR EACH STATEMENT (행마다가 아니라 **문장마다**) 인 것이 중요하다.
--    36행을 한 번에 update 하면 행 단위 트리거는 신호를 36번 찍고,
--    화면은 /api/dashboard 를 36번 다시 부른다. 문장 단위면 1번이다.
create trigger dashboard_metrics_changed
after insert or update or delete on public.dashboard_metrics
for each statement
execute function public.touch_dashboard_changes();

-- ── 접근 제어 ────────────────────────────────────────────────
-- 이 테이블은 **읽기만** 공개한다. 쓰기는 트리거(security definer)만 한다.
alter table public.dashboard_changes enable row level security;

create policy "누구나 변경 신호를 볼 수 있다"
  on public.dashboard_changes
  for select
  to anon, authenticated
  using (true);

-- ── Realtime 켜기 ───────────────────────────────────────────
-- 이 줄이 없으면 구독해도 이벤트가 **한 건도 안 온다** (에러도 안 난다).
-- dashboard_metrics 는 일부러 넣지 않는다. 그 테이블은 브라우저에 노출하지 않는다.
alter publication supabase_realtime add table public.dashboard_changes;
