-- 0005_rls_policies.sql
-- RLS 정책 3가지 패턴을 한곳에 모은다. 각 정책마다 '왜' 를 주석으로 남긴다.
--
--   (a) 자기 데이터만          → profiles, subscriptions (실제 테이블)
--   (b) 읽기는 모두 / 쓰기는 본인 → feedback (시연용 예시 테이블)
--   (c) 관리자 전체            → admin_users 별도 + is_admin() 헬퍼
--
-- ── 0004 와의 관계 ────────────────────────────────────────────
-- profiles·subscriptions 의 RLS 는 0004 에서 이미 켰다. 여기서는 그 정책들을
-- **drop 후 재생성**해서 이 파일이 RLS 의 단일 출처가 되게 한다.
-- 그래서 이 파일은 몇 번을 실행해도 안전하다(idempotent). 0004 다음에 실행한다.
--
-- ── RLS 의 기본 원리 (헷갈리기 쉬운 곳) ───────────────────────
--   · 정책이 여러 개면 OR 로 합쳐진다 (permissive). "본인 것" OR "관리자면 전부".
--   · service_role 은 RLS 를 통째로 우회한다. 서버 코드는 정책과 무관하게 다 된다.
--   · 그래서 정책은 anon·authenticated(=브라우저로 로그인한 사용자)를 위한 규칙이다.

-- ═══════════════════════════════════════════════════════════════
--  (c)-준비: 관리자 명단 + 판별 헬퍼
--  → 관리자 정책들이 이 함수를 쓰므로 먼저 만든다
-- ═══════════════════════════════════════════════════════════════

-- 관리자 명단. '역할'을 사용자 테이블 컬럼에 두지 않고 별도 테이블로 뺀다.
-- 이유: 관리자 여부는 민감한 권한이라, 사용자가 자기 프로필을 고쳐서 스스로
-- 관리자가 되는 길을 아예 없애야 한다. 이 테이블은 서버(service_role)만 채운다.
create table if not exists public.admin_users (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  granted_by uuid references auth.users (id),   -- 누가 이 사람을 관리자로 세웠나 (추적용)
  created_at timestamptz not null default now()
);

-- "지금 로그인한 사람이 관리자인가?" 를 한 줄로 물어보는 헬퍼.
--   security definer: 이 함수 안에서 admin_users 를 읽을 때 RLS 를 우회한다.
--     → admin_users 의 정책이 다시 is_admin() 을 부르는 무한 재귀를 끊어준다.
--   stable: 한 쿼리 안에서 결과가 안 변하므로, 매 행마다 다시 계산하지 않게 해 성능을 지킨다.
create or replace function public.is_admin()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.admin_users where user_id = auth.uid()
  );
$$;

-- 관리자 명단 자체의 RLS
alter table public.admin_users enable row level security;

drop policy if exists "관리자만 명단 조회" on public.admin_users;
-- 의도: 관리자 명단은 관리자만 볼 수 있다. 일반 사용자는 누가 관리자인지도 몰라야 한다.
create policy "관리자만 명단 조회"
  on public.admin_users for select
  to authenticated
  using (public.is_admin());

-- 의도: 관리자 부여·해제 정책은 **일부러 만들지 않는다.**
--   관리자가 스스로 관리자를 늘리는 권한 상승을 막기 위해, 명단 변경은 서버(service_role)만 한다.

-- ═══════════════════════════════════════════════════════════════
--  (a) 자기 데이터만 — profiles, subscriptions
--  → 0004 의 인라인 정책을 여기로 통합(재생성)
-- ═══════════════════════════════════════════════════════════════

alter table public.profiles enable row level security;

drop policy if exists "본인 프로필만 조회" on public.profiles;
-- 의도: 남의 프로필은 볼 수 없다. 탈퇴 처리된(deleted_at) 행은 본인에게도 숨긴다.
create policy "본인 프로필만 조회"
  on public.profiles for select
  to authenticated
  using (auth.uid() = id and deleted_at is null);

drop policy if exists "본인 프로필만 수정" on public.profiles;
-- 의도: 자기 프로필만 고칠 수 있다. with check 로 '남의 id 로 바꿔치기'도 막는다.
create policy "본인 프로필만 수정"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id and deleted_at is null)
  with check (auth.uid() = id);
-- INSERT 정책 없음: 프로필 생성은 가입 트리거(security definer)만 한다.
-- DELETE 정책 없음: 탈퇴는 진짜 삭제가 아니라 deleted_at 을 채우는 UPDATE 다.

alter table public.subscriptions enable row level security;

drop policy if exists "본인 구독만 조회" on public.subscriptions;
-- 의도: 자기 결제 이력만 본다. 살아있는 행만.
create policy "본인 구독만 조회"
  on public.subscriptions for select
  to authenticated
  using (auth.uid() = user_id and deleted_at is null);
-- 쓰기 정책 없음: 사용자가 자기 구독을 'active' 로 조작하면 안 된다.
-- 결제 웹훅(service_role)만 기록한다.

-- ═══════════════════════════════════════════════════════════════
--  (b) 읽기는 모두 / 쓰기는 본인만 — feedback (시연용 예시)
-- ═══════════════════════════════════════════════════════════════
-- ⚠️ 이 테이블은 (b) 패턴을 실제로 돌려보기 위한 **예시**다. 앱이 안 쓰면 통째로 지워도 된다.
--    (b) 패턴은 '사용자 후기·댓글·공지'처럼 서로 공개되는 콘텐츠에 맞는다.
--    민감한 데이터(매출·결제)에는 절대 쓰지 않는다 — '읽기는 모두' 가 곧 유출이다.

create table if not exists public.feedback (
  id         uuid primary key default gen_random_uuid(),
  author_id  uuid not null references auth.users (id) on delete cascade,
  body       text not null check (length(body) between 1 and 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists feedback_set_updated_at on public.feedback;
create trigger feedback_set_updated_at
  before update on public.feedback
  for each row execute function public.set_updated_at();

alter table public.feedback enable row level security;

drop policy if exists "피드백은 로그인 사용자 모두 읽기" on public.feedback;
-- 의도(읽기는 모두): 로그인한 사람은 누구나 모든 피드백을 본다. 공개 콘텐츠이기 때문.
--   to authenticated 이므로 비로그인(anon)은 못 본다. 완전 공개로 하려면 to anon 을 추가.
create policy "피드백은 로그인 사용자 모두 읽기"
  on public.feedback for select
  to authenticated
  using (true);

drop policy if exists "피드백은 본인만 작성" on public.feedback;
-- 의도(쓰기는 본인): 남의 이름(author_id)으로 글을 쓰지 못하게 with check 로 못 박는다.
create policy "피드백은 본인만 작성"
  on public.feedback for insert
  to authenticated
  with check (auth.uid() = author_id);

drop policy if exists "피드백은 본인만 수정" on public.feedback;
-- 의도(쓰기는 본인): 자기 글만 고친다.
create policy "피드백은 본인만 수정"
  on public.feedback for update
  to authenticated
  using (auth.uid() = author_id)
  with check (auth.uid() = author_id);

drop policy if exists "피드백은 본인만 삭제" on public.feedback;
-- 의도(쓰기는 본인): 자기 글만 지운다.
create policy "피드백은 본인만 삭제"
  on public.feedback for delete
  to authenticated
  using (auth.uid() = author_id);

-- ═══════════════════════════════════════════════════════════════
--  (c) 관리자 전체 — 위 테이블들에 관리자 접근을 '덧댄다'
-- ═══════════════════════════════════════════════════════════════
-- 정책은 OR 로 합쳐지므로, 아래 관리자 정책은 기존 '본인만' 정책 위에 얹힌다.
-- 결과: 일반 사용자는 자기 것만, 관리자는 전부.

-- profiles: 관리자는 전체 조회 + 수정 (요금제 조정 등 운영 업무)
drop policy if exists "관리자는 프로필 전체 조회" on public.profiles;
create policy "관리자는 프로필 전체 조회"
  on public.profiles for select
  to authenticated
  using (public.is_admin());

drop policy if exists "관리자는 프로필 전체 수정" on public.profiles;
create policy "관리자는 프로필 전체 수정"
  on public.profiles for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());
-- ⚠️ 관리자에게 DELETE 는 주지 않는다. 프로필 삭제도 soft delete(deleted_at UPDATE)로 한다.
--    하드 삭제가 필요하면 서버(service_role)에서 신중히 처리한다.

-- subscriptions: 관리자는 전체 조회 (결제 문제 대응). 쓰기는 여전히 서버만.
drop policy if exists "관리자는 구독 전체 조회" on public.subscriptions;
create policy "관리자는 구독 전체 조회"
  on public.subscriptions for select
  to authenticated
  using (public.is_admin());
-- 관리자에게도 구독 쓰기는 안 준다. 결제 상태는 결제사 웹훅(진실의 원천)만 바꿔야 한다.

-- feedback: 관리자는 아무 글이나 지울 수 있다 (부적절한 글 정리)
drop policy if exists "관리자는 피드백 전체 삭제" on public.feedback;
create policy "관리자는 피드백 전체 삭제"
  on public.feedback for delete
  to authenticated
  using (public.is_admin());

-- audit_logs: 관리자는 로그를 '읽기만' 한다.
--   0004 에서 audit_logs 는 정책이 하나도 없어 서버만 봤다. 관리자 화면을 위해 SELECT 를 연다.
--   ⚠️ UPDATE/DELETE 는 정책을 안 줄뿐더러, 준다 해도 0004 의 불변 트리거가 막는다.
--      즉 관리자도 감사 로그는 못 고친다 — 이중 방어.
drop policy if exists "관리자는 감사 로그 조회" on public.audit_logs;
create policy "관리자는 감사 로그 조회"
  on public.audit_logs for select
  to authenticated
  using (public.is_admin());
