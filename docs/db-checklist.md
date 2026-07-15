# DB 운영 체크리스트

배포 전·후에 훑는 데이터베이스 점검표.

> **기호**
> - `[x]` = 마이그레이션 **코드에 반영됨**
> - `[ ]` = 아직 안 됨 / **운영 콘솔에서 설정 필요**
>
> ⚠️ **아직 어떤 마이그레이션도 실제 DB에 적용되지 않았다** (Supabase 프로젝트 미생성).
> 그래서 '코드 반영'과 '운영 적용'은 다르다. 적용 여부는 각 항목의 **확인**으로 검증한다.

---

## 1. RLS — 모든 테이블에 켜져 있는가

RLS 를 안 켜면 anon 키(브라우저에 공개되는 값)만으로 테이블 전체가 읽힌다.

- [x] `dashboard_metrics` — RLS on (정책 없음 = 서버만. 브라우저는 `/api/dashboard` 로만 접근)
- [x] `dashboard_changes` — RLS on (SELECT 공개 = 실시간 신호. 숫자 없음)
- [x] `profiles` — RLS on (본인 + 관리자)
- [x] `subscriptions` — RLS on (본인 조회 · 관리자 조회. 쓰기는 서버만)
- [x] `audit_logs` — RLS on (관리자 조회만. 쓰기는 서버·트리거)
- [x] `admin_users` — RLS on (관리자만 조회. 부여는 서버만)
- [x] `feedback` — RLS on (읽기 모두 · 쓰기 본인 · 관리자 삭제)

> ⚠️ **RLS on ≠ 안전**. `dashboard_metrics`·`audit_logs`는 정책이 **하나도 없어서** 잠긴 것이다.
> 정책을 잘못 열면 그 순간 뚫린다. [test_rls_blocking.sql](../supabase/test_rls_blocking.sql) 로 실제 차단을 확인할 것.

**확인**
```sql
select relname, relrowsecurity from pg_class
where relnamespace='public'::regnamespace and relkind='r'
order by relname;   -- 7개 테이블 전부 relrowsecurity = true 여야 한다
```

---

## 2. Soft delete — 지워도 되는 데이터인가

`deleted_at` 은 **모든 테이블에 있는 게 아니다.** 테이블 성격에 맞춰 정한다.

- [x] `profiles` — `deleted_at` 있음 (탈퇴는 진짜 삭제가 아니라 이 컬럼을 채우는 UPDATE)
- [x] `subscriptions` — `deleted_at` 있음 (결제 이력은 함부로 지우지 않는다)
- [x] `audit_logs` — **일부러 없음.** 감사 로그는 불변이라 지운다는 개념 자체가 없다
- [x] `feedback` — 없음 (본인/관리자가 하드 삭제. 예시 테이블)
- [x] `admin_users` — 없음 (권한 부여/회수는 즉시 반영돼야 한다)
- [x] `dashboard_metrics` / `dashboard_changes` — 없음 (집계·신호 데이터. 덮어쓰기 모델)

> **조회 정책은 `deleted_at is null` 을 포함해야** 죽은 행이 사용자에게 안 보인다.
> profiles·subscriptions 정책에 이미 반영돼 있다.

**확인**
```sql
select table_name from information_schema.columns
where table_schema='public' and column_name='deleted_at';
-- 기대: profiles, subscriptions (이 둘만)
```

---

## 3. 인덱스 — 자주 하는 조회가 빠른가

- [x] `dashboard_metrics (recorded_at desc)` — "최근 N개월" 조회
- [x] `profiles (plan) where deleted_at is null` — 요금제별 집계
- [x] `subscriptions (user_id) where deleted_at is null` — "이 사용자의 구독"
- [x] `subscriptions (status) where deleted_at is null` — 상태별 필터
- [x] `audit_logs (actor_id, created_at desc)` — "이 사용자가 한 일, 최신순"
- [x] `audit_logs (action, created_at desc)` — 액션별 조회
- [x] `audit_logs (created_at desc)` — 전체 최신순
- [x] **FK 컬럼에 인덱스** — `subscriptions.user_id`, `audit_logs.actor_id` 등 조인·삭제 성능
- [ ] `audit_logs (metadata)` GIN — metadata 안을 검색할 일이 생기면 켠다 (지금은 비용상 꺼둠)

**확인**
```sql
select indexname, tablename from pg_indexes
where schemaname='public' order by tablename, indexname;
```

---

## 4. 트리거 — 자동으로 지켜지는가

- [x] `set_updated_at` × 3 — profiles·subscriptions·feedback 의 `updated_at` 자동 갱신
- [x] `handle_new_user` — 가입 시 `profiles` 자동 생성 (`auth.users` 트리거)
- [x] `log_audit` × 2 — profiles·subscriptions 의 update/delete 를 `audit_logs` 에 기록
- [x] `prevent_audit_mutation` × 2 — `audit_logs` 의 update/delete 를 **차단** (불변 강제)
- [x] `touch_dashboard_changes` — `dashboard_metrics` 변경 시 실시간 신호 (STATEMENT 단위)

> 감사·불변 트리거는 **`SECURITY DEFINER`** 로 돌아야 RLS 를 뚫고 기록한다. 반영돼 있다.

**확인**
```sql
select tgname, relname from pg_trigger tg
join pg_class c on c.oid=tg.tgrelid
where not tg.tgisinternal and c.relnamespace='public'::regnamespace
order by relname, tgname;
```

---

## 5. 백업 — 데이터를 잃지 않는가

> 이건 SQL 이 아니라 **Supabase 콘솔 설정**이다. 프로젝트가 생겨야 확인·설정할 수 있다.

- [ ] 자동 일일 백업이 켜져 있는지 확인 (Database → Backups)
- [ ] 백업 보존 기간이 요구에 맞는지 (플랜별로 다름. Free 는 짧다)
- [ ] **복구를 실제로 한 번 해봤는지** — 안 해본 백업은 백업이 아니다 (스테이징에서 복원 테스트)
- [ ] 마이그레이션 파일(`supabase/migrations/`)이 깃에 있는지 → **스키마는 코드가 곧 백업**

---

## 6. PITR (특정 시점 복구) — 실수를 되돌릴 수 있는가

> Point-in-Time Recovery. **유료 부가 기능**이다. "1시간 전 상태로" 되돌릴 수 있게 한다.

- [ ] 운영 데이터가 실제로 쌓이기 시작하면 PITR 활성화 검토 (Database → Backups → PITR)
- [ ] 필요 여부 판단: **감사 로그는 불변이지만, 대량 삭제·잘못된 마이그레이션 사고**는 PITR 로만 되돌린다
- [ ] 활성화 시 보존 창(예: 7일)이 요구에 맞는지

---

## 7. 키 분리 — service_role 이 브라우저에 새지 않는가

**이 프로젝트에서 가장 위험한 한 가지.** `service_role` 키는 RLS 를 통째로 우회한다.

- [x] `service_role` 은 서버(`lib/supabase-server.ts`, `server-only`)에서만 사용
- [x] `anon` 키만 브라우저에 노출 (실시간 신호 구독용. 매출은 못 읽음)
- [x] 서버 클라이언트를 클라이언트 컴포넌트에서 import 하면 **빌드 실패** (검증됨)
- [x] 번들에 `service_role` 키가 없음을 **가짜 키로 빌드해 확인** ([SUPABASE_SETUP.md](../SUPABASE_SETUP.md) §3)
- [ ] **Vercel 환경변수**에도 같은 분리가 지켜졌는지 (배포 시 `SUPABASE_SERVICE_ROLE_KEY` 에 `NEXT_PUBLIC_` 안 붙었는지)
- [ ] `.env.local` 이 깃에 안 올라갔는지 (`.gitignore` 확인)

**확인**
```bash
npm run build
grep -r "$(grep '^SUPABASE_SERVICE_ROLE_KEY' .env.local | cut -d= -f2)" .next/static/ \
  && echo "🚨 유출!" || echo "✅ 안전 — 번들에 없음"
```

---

## 배포 직전 최종 5줄

- [ ] `verify_final_state.sql` 통과 (테이블 7 · 정책 14 · 인덱스 7 · enum 2)
- [ ] `test_rls_blocking.sql` 통과 (익명 0행 · 본인만 · 관리자 전체)
- [ ] 키 분리 확인 (§7 의 grep 이 "안전")
- [ ] 백업/PITR 콘솔 설정 (§5·§6)
- [x] **PRD #5(로그인·접근 제어) 확정 (2026-07-15): 지금은 공개** — 단 **실제 매출 투입 전 로그인 필수로 재결정** (PRD §0 v1.2)
