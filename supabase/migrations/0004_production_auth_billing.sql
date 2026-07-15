-- 0004_production_auth_billing.sql
-- 실제 운영용 스키마: 사용자 프로필 · 결제 이력 · 감사 로그.
--
-- ⚠️ 범위 주의 — 이건 지금 대시보드(로그인 없는 공개 페이지)를 넘어선다.
--    PRD 미해결 질문 #5(로그인·접근 제어)가 여기서 '필요하다'로 확정되는 셈이므로,
--    적용 전에 dashboard-PRD.md 를 먼저 갱신해야 한다. (CLAUDE.md 상위 규칙)
--
-- ── 이 파일이 잡는 두 가지 큰 결정 ─────────────────────────────
-- 1) 결제는 특정 결제사에 묶지 않는다 (provider 컬럼으로 구분). 나중에 갈아타도 구조 그대로.
-- 2) audit_logs 는 **불변**이다. soft delete(deleted_at)를 넣지 않고, 수정·삭제 자체를 막는다.
--    감사 로그를 지울 수 있으면 감사가 성립하지 않는다.
--
-- soft delete: profiles·subscriptions 에만 deleted_at 을 둔다.
--   deleted_at IS NULL = 살아있는 행. 조회 정책이 죽은 행을 자동으로 걸러낸다.

-- ═══════════════════════════════════════════════════════════════
--  공통 유틸
-- ═══════════════════════════════════════════════════════════════

-- 행이 바뀔 때마다 updated_at 을 자동으로 지금 시각으로 만든다.
-- 앱이 매번 챙기면 반드시 빠뜨리는 곳이 생긴다. DB가 대신 한다.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ═══════════════════════════════════════════════════════════════
--  1. profiles — auth.users 와 1:1 로 붙는 앱 전용 사용자 정보
-- ═══════════════════════════════════════════════════════════════
-- auth.users 는 Supabase가 관리한다(비밀번호·이메일 등). 우리 앱의 값(요금제·사용량)은
-- 거기 못 넣으므로 별도 테이블에 두고, 같은 id 로 1:1 로 잇는다.

create table public.profiles (
  -- auth.users 의 id 를 그대로 쓴다. 유저가 진짜 삭제되면 프로필도 함께 사라진다
  id uuid primary key references auth.users (id) on delete cascade,

  -- 화면에 쓸 표시 이름·아바타 (없어도 됨)
  display_name text,
  avatar_url   text,

  -- 요금제. enum 대신 text+CHECK 를 쓴다 — 나중에 등급을 추가·변경하기 쉽다
  plan text not null default 'free'
    check (plan in ('free', 'pro', 'enterprise')),

  -- 사용량 제한(rate limit)용. usage_reset_at 이 지나면 앱이 usage_count 를 0으로 되돌린다
  usage_count    integer     not null default 0 check (usage_count >= 0),
  usage_reset_at timestamptz not null default (date_trunc('month', now()) + interval '1 month'),

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- soft delete: 값이 있으면 '탈퇴 처리됨'. 실제 행은 남겨 이력·복구를 가능하게 둔다
  deleted_at timestamptz
);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- 살아있는 프로필만 빠르게 찾는다 (죽은 행은 조회에서 어차피 걸러진다)
create index profiles_plan_idx on public.profiles (plan) where deleted_at is null;

comment on table public.profiles is
  'auth.users 와 1:1. 앱 전용 값(요금제·사용량)을 담는다. deleted_at = soft delete.';
comment on column public.profiles.usage_reset_at is
  '이 시각이 지나면 앱이 usage_count 를 0 으로 되돌린다. 기본값은 다음 달 1일.';

-- ── auth.users 에 가입이 생기면 프로필을 자동으로 만든다 ──────
-- 이게 없으면 회원가입 후 프로필이 없어서 앱이 곳곳에서 터진다.
-- security definer: auth 스키마에 트리거를 걸려면 권한이 필요하다. 소유자 권한으로 돈다.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, new.raw_user_meta_data ->> 'name')
  on conflict (id) do nothing;   -- 이미 있으면 조용히 넘어간다 (재실행 안전)
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ── RLS: 남의 프로필은 못 본다 ───────────────────────────────
alter table public.profiles enable row level security;

-- 조회·수정 모두 '본인 것 + 살아있는 것' 으로 제한한다
create policy "본인 프로필만 조회"
  on public.profiles for select
  to authenticated
  using (auth.uid() = id and deleted_at is null);

create policy "본인 프로필만 수정"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id and deleted_at is null)
  with check (auth.uid() = id);

-- INSERT 정책은 일부러 없다. 프로필 생성은 위 트리거(security definer)만 한다.
-- DELETE 정책도 없다. 탈퇴는 진짜 삭제가 아니라 deleted_at 을 채우는 UPDATE 다.

-- ⚠️ 요금제(plan)·사용량(usage_count)은 위 '수정' 정책상 본인이 바꿀 수 있다.
--    결제로 요금제가 오르는 값이므로, 실제로는 서버(service_role)만 바꾸게 하려면
--    plan·usage_count 를 별도 테이블로 빼거나 컬럼 수준 권한을 걸어야 한다.
--    지금은 단순화를 위해 한 테이블에 뒀다 — 결제 연동 시 재검토할 것.

-- ═══════════════════════════════════════════════════════════════
--  2. subscriptions — 결제/구독 이력 (결제사 중립)
-- ═══════════════════════════════════════════════════════════════
-- 특정 결제사에 묶지 않는다. provider 로 구분하고, 결제사의 식별자는 문자열로 담는다.

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),

  -- 누구의 구독인가. 유저 삭제 시 이력도 함께 지운다
  --   ⚠️ 회계·세무상 결제 이력을 보존해야 한다면 여기를 on delete set null 로 바꾸고
  --      user_id 를 nullable 로 둔다 (행은 남기고 소유자만 끊는다). 규제 요건에 따라 결정.
  user_id uuid not null references auth.users (id) on delete cascade,

  -- 어느 결제사인가. 'stripe' | 'toss' | 'paddle' ...
  provider text not null,
  -- 결제사 쪽 식별자 (그쪽 대시보드와 대조할 때 쓴다)
  provider_customer_id     text,
  provider_subscription_id text,

  -- 어떤 요금제를 샀나. profiles.plan 과 같은 값 집합
  plan text not null check (plan in ('free', 'pro', 'enterprise')),

  -- 구독 상태. 결제사마다 이름이 조금씩 다르므로 공통값으로 정규화해 담는다
  status text not null
    check (status in ('trialing', 'active', 'past_due', 'canceled', 'incomplete')),

  -- 금액은 **최소 화폐 단위 정수**로 담는다 (원은 1, Stripe는 cent). 실수(float)는 쓰지 않는다
  amount   bigint  not null default 0 check (amount >= 0),
  currency text    not null default 'KRW',

  -- 이번 결제 주기
  current_period_start timestamptz,
  current_period_end   timestamptz,
  -- 해지를 눌렀지만 주기 끝까지는 유효한 경우
  cancel_at_period_end boolean not null default false,
  canceled_at          timestamptz,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,

  -- 같은 결제사의 같은 구독 ID 가 두 번 들어오면 이력이 중복된다. 막는다
  constraint subscriptions_provider_sub_unique
    unique (provider, provider_subscription_id)
);

create trigger subscriptions_set_updated_at
  before update on public.subscriptions
  for each row execute function public.set_updated_at();

create index subscriptions_user_idx
  on public.subscriptions (user_id) where deleted_at is null;
create index subscriptions_status_idx
  on public.subscriptions (status) where deleted_at is null;

comment on table public.subscriptions is
  '결제/구독 이력. 결제사 중립(provider 로 구분). 금액은 최소 화폐 단위 정수.';
comment on column public.subscriptions.amount is
  '최소 화폐 단위 정수. 원=1, Stripe=cent. 절대 실수(float)로 담지 않는다.';

-- ── RLS: 본인 구독만 보고, 쓰기는 서버만 ─────────────────────
alter table public.subscriptions enable row level security;

create policy "본인 구독만 조회"
  on public.subscriptions for select
  to authenticated
  using (auth.uid() = user_id and deleted_at is null);

-- INSERT/UPDATE/DELETE 정책이 없다 = 일반 사용자는 결제 이력을 못 바꾼다.
-- 결제 웹훅은 서버(service_role)에서 돌고, service_role 은 RLS 를 우회하므로 정상 기록된다.
-- (사용자가 스스로 구독 상태를 'active' 로 바꾸는 걸 막는 게 핵심이다)

-- ═══════════════════════════════════════════════════════════════
--  3. audit_logs — 감사 로그 (불변, append-only)
-- ═══════════════════════════════════════════════════════════════
-- '누가 · 언제 · 무엇을' 남긴다. **한 번 쓰면 못 고치고 못 지운다.** 그래서 deleted_at 이 없다.

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),

  -- 행위자. 시스템이 한 일(자동 결제 등)은 actor 가 없을 수 있어 nullable.
  --   유저가 삭제돼도 로그는 남아야 하므로 on delete set null (cascade 아님!)
  actor_id uuid references auth.users (id) on delete set null,

  -- 무슨 일인가. 'subscription.canceled', 'profile.deleted' 같은 점 표기 관습을 권장
  action text not null,

  -- 무엇에 대한 일인가 (대상 테이블/행). 자유롭게 비워둘 수 있다
  target_table text,
  target_id    text,

  -- 부가 정보 (변경 전/후 값 등). 구조가 매번 달라 jsonb 로 둔다
  metadata jsonb not null default '{}'::jsonb,

  -- 어디서 왔나 (선택). inet 타입은 IP 를 제대로 검증해준다
  ip_address inet,
  user_agent text,

  -- created_at 만 있다. updated_at 도 deleted_at 도 없다 — 불변이니까
  created_at timestamptz not null default now()
);

create index audit_logs_actor_idx   on public.audit_logs (actor_id, created_at desc);
create index audit_logs_action_idx  on public.audit_logs (action, created_at desc);
create index audit_logs_created_idx on public.audit_logs (created_at desc);
-- metadata 안의 값으로 검색할 일이 있으면 켠다 (기본은 비용 때문에 꺼둠)
-- create index audit_logs_metadata_idx on public.audit_logs using gin (metadata);

comment on table public.audit_logs is
  '감사 로그. 불변(append-only). 수정·삭제 불가. 그래서 deleted_at 이 없다.';

-- ── 불변 강제: 수정·삭제를 아예 막는다 ───────────────────────
-- ⚠️ RLS 만으로는 부족하다. service_role 은 RLS 를 우회하기 때문이다.
--    그래서 트리거로 UPDATE/DELETE 자체를 막는다 — service_role 도 여기서 막힌다.
--    (오래된 로그를 정말 지워야 하는 순간엔 이 트리거를 의도적으로 잠깐 내려야 한다.
--     그렇게 '일부러 한 단계'를 두는 것이 감사 로그의 안전장치다)
create or replace function public.prevent_audit_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'audit_logs 는 불변입니다. 행을 수정하거나 삭제할 수 없습니다.';
end;
$$;

create trigger audit_logs_no_update
  before update on public.audit_logs
  for each row execute function public.prevent_audit_mutation();

create trigger audit_logs_no_delete
  before delete on public.audit_logs
  for each row execute function public.prevent_audit_mutation();

-- ── RLS: 서버만 기록·조회 ────────────────────────────────────
alter table public.audit_logs enable row level security;
-- 정책을 하나도 만들지 않는다 = 일반 사용자(anon·authenticated)는 로그를 읽지도 쓰지도 못한다.
-- 서버(service_role)만 INSERT·SELECT 한다. service_role 은 RLS 를 우회하니 정책이 필요 없다.
-- (관리자 화면에서 로그를 보여주려면, 그때 관리자 역할에 SELECT 정책을 따로 연다)
