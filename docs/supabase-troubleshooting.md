# Supabase — 데이터가 안 보일 때

`DATA_SOURCE=supabase`로 바꿨는데 화면이 이상할 때 보는 문서입니다.

> 관련: [../SUPABASE_SETUP.md](../SUPABASE_SETUP.md) (키 설정) · [../CLAUDE.md](../CLAUDE.md) §4-2, §4-3 (경계 규칙)

---

## 먼저 알아야 할 것 — **대부분의 실패는 조용합니다**

Supabase에서 데이터가 안 보이는 문제가 어려운 이유는, **에러가 안 나기 때문**입니다.

| 무엇이 잘못됐나 | 기대하는 반응 | 실제 반응 |
| --- | --- | --- |
| RLS에 막힘 | "권한 없음" 에러 | 🤫 **빈 배열 `[]`. HTTP 200.** |
| Realtime 설정 누락 | 구독 실패 | 🤫 **구독 성공. 이벤트만 0건.** |
| `DATA_SOURCE` 오타 | 에러 | 🤫 **Mock 데이터를 정상처럼 표시** |

**"화면에 숫자가 보인다"는 것이 "Supabase에서 왔다"는 뜻이 아닙니다.** 그래서 아래 진단은 전부 "무엇이 보이나"가 아니라 "어디서 왔나"를 묻습니다.

---

## 30초 진단

```bash
curl -s "http://localhost:3000/api/dashboard?period=quarterly" | head -c 200
```

| 응답 | 어디를 볼까 |
| --- | --- |
| `{"data":null,"error":{...}}` | **서버 터미널 로그를 보세요.** 진짜 원인이 거기 있습니다 → [원인 1](#원인-1-환경변수) |
| `{"data":{...},"error":null}` 인데 화면이 이상 | 데이터는 왔습니다 → [원인 3](#원인-3-mock이-계속-쓰이고-있다) 부터 |
| 응답이 아예 없음 | 서버가 안 떠 있습니다 |

화면 에러 문구(`데이터를 불러오지 못했습니다…`)는 **일부러 원인을 안 알려줍니다** — 사용자에게 DB 사정을 보여주면 안 되기 때문입니다. **진짜 원인은 언제나 서버 로그에 있습니다.**

---

## 원인 1: 환경변수

가장 흔합니다. 그리고 **유일하게 시끄럽게 실패하는** 원인이라 다행입니다.

### 증상

화면에 안내 문구 + "다시 시도" 버튼. 서버 터미널에:

```
[dashboard] 데이터를 읽지 못했습니다: Error: 환경변수 SUPABASE_URL 가 없습니다.
```

### 확인

```bash
# .env.local 이 있고, 값이 채워져 있나
cat .env.local
```

필요한 것은 **2개**입니다 ([SUPABASE_SETUP.md](../SUPABASE_SETUP.md)):

```bash
DATA_SOURCE=supabase
SUPABASE_URL=https://xxxx.supabase.co
SUPABASE_SERVICE_ROLE_KEY=eyJhbGci...
```

### 자주 걸리는 함정 3가지

**① 서버를 안 껐다 켰다**
`.env.local`은 **시작할 때 한 번만** 읽습니다. 값을 고쳤으면 `Ctrl+C` 후 다시 `npm run dev`.

**② Vercel에는 안 넣었다**
`.env.local`은 **내 컴퓨터에만** 있습니다. 배포된 서버는 못 봅니다.
Vercel → Settings → Environment Variables 에 같은 값을 넣으세요.

**③ Vercel Integration이 만든 변수 이름이 다르다** ⚠️
Supabase Integration은 보통 `NEXT_PUBLIC_SUPABASE_URL` 같은 이름으로 변수를 만듭니다.
**우리 서버 코드는 `SUPABASE_URL`(접두어 없음)을 찾습니다.** 이름이 다르면 못 찾고 위 에러가 납니다.

```bash
npx vercel env ls          # 실제로 어떤 이름으로 들어갔는지 본다
```

이름이 다르면 Vercel에서 `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY`를 **추가로** 만들어 주세요.

---

## 원인 2: RLS

`dashboard_metrics`는 **RLS가 켜져 있고 정책이 하나도 없습니다** ([0001 마이그레이션](../supabase/migrations/0001_dashboard_metrics.sql)). 이건 실수가 아니라 **의도**입니다 — `service_role` 키만이 유일한 열쇠입니다.

### 증상 — 에러가 안 납니다

RLS에 막히면 **거절당하는 게 아니라, 그 행이 애초에 없는 것처럼** 됩니다.

```
select * from dashboard_metrics;
→ []          ← 에러 아님. HTTP 200. 그냥 0행.
```

우리 코드는 이 조용한 실패를 막으려고 **0행이면 일부러 에러를 냅니다**:

```
[dashboard] ... Error: dashboard_metrics 테이블이 비어 있습니다. 시드를 넣었는지 확인하세요
```

**이 메시지가 뜨면 두 가지 중 하나입니다.** 둘을 구별하는 게 핵심입니다.

### 구별하기 — Studio에서 세어보세요

Supabase → **SQL Editor**:

```sql
select count(*) from public.dashboard_metrics;
```

| 결과 | 뜻 | 해결 |
| --- | --- | --- |
| **36** | 데이터는 있다. **읽는 키가 잘못됐다** | 아래 A |
| **0** | 진짜로 비었다 | 아래 B |

> SQL Editor는 관리자 권한으로 돌기 때문에 RLS를 무시합니다. 그래서 **여기서 36이 나오는데 앱에서 0행**이면, 문제는 데이터가 아니라 **권한**입니다.

### A. 데이터는 있는데 앱이 0행을 받는 경우

**`anon` 키로 읽고 있는 것입니다.** `anon`은 RLS에 막힙니다.

```bash
# service_role 키를 쓰는 곳이 lib/supabase-server.ts 뿐인지 확인
grep -rn "SERVICE_ROLE\|createClient" lib/ components/ app/
```

정상이라면:
- `lib/supabase-server.ts` → `SUPABASE_SERVICE_ROLE_KEY` ✅
- `lib/supabase-browser.ts` → `NEXT_PUBLIC_SUPABASE_ANON_KEY` ✅ (신호 구독 전용)
- **그 외 어디에도 `createClient` 가 없어야 합니다**

🚨 **클라이언트 컴포넌트에서 `dashboard_metrics`를 읽으려 하지 마세요.** `anon` 키로는 **영원히 0행**입니다. 매출은 `fetch("/api/dashboard")`로만 받습니다 (CLAUDE.md §4-2).

> **"그럼 anon에게 SELECT를 열면 되지 않나?"**
> 안 됩니다. `anon` 키는 **브라우저 번들에 공개되는 값**입니다. 정책을 여는 순간 **키만 아는 사람은 누구나 사내 매출 3년치를 읽습니다.**

**혹시 키를 헷갈렸는지 확인**: `service_role` 키는 Supabase → Settings → API → `service_role` 옆의 **`Reveal`**을 눌러야 보입니다. 가려져 있지 않았다면 그건 `anon` 키입니다.

### B. 진짜로 테이블이 비었을 때

시드를 안 넣었습니다. SQL Editor에서 순서대로:

```
supabase/migrations/0001_dashboard_metrics.sql   (테이블)
supabase/migrations/0002_seed_dashboard_metrics.sql   (36행)
supabase/migrations/0003_realtime_signal.sql     (실시간)
```

그다음 [supabase/verify_seed.sql](../supabase/verify_seed.sql)로 확인하세요. **`count(*)` = 36**이어야 합니다.

---

## 원인 3: Mock이 계속 쓰이고 있다

**가장 위험한 실패입니다. 화면이 멀쩡하기 때문입니다.**

`DATA_SOURCE`가 **정확히 `supabase`가 아니면 조용히 Mock으로 돌아갑니다.**

```ts
if (process.env.DATA_SOURCE === "supabase") { ... }   // 정확히 일치해야 한다
```

**실제로 시험해 본 결과입니다** (추측 아님):

| `.env.local`에 적은 값 | 실제 동작 |
| --- | --- |
| `DATA_SOURCE=supabase` | ✅ Supabase |
| `DATA_SOURCE="supabase"` (따옴표) | ✅ Supabase — 따옴표는 자동으로 벗겨진다 |
| `DATA_SOURCE=supabase   ` (뒤 공백) | ✅ Supabase — 공백은 자동으로 잘린다 |
| **`DATA_SOURCE=Supabase`** (대문자 S) | 🤫 **Mock** |
| `DATA_SOURCE` 를 아예 안 적음 | 🤫 **Mock** |

즉 실수할 여지는 생각보다 좁습니다 — **대소문자**와 **누락**, 이 둘뿐입니다. 그래도 이 둘은 아무 경고 없이 Mock으로 빠지므로, 반드시 아래 방법으로 확인하세요.

### 구별하는 법 — Studio에서 값을 바꿔보세요

화면의 숫자만 봐서는 알 수 없습니다. **DB를 고쳐서 화면이 따라오는지** 보는 수밖에 없습니다.

1. Studio → `dashboard_metrics` → 가장 최근 달(2025-12) 행의 `revenue`를 **눈에 띄게** 바꿉니다 (예: 앞에 9를 붙임)
2. 대시보드에서 **새로고침 버튼**을 누릅니다
3. **총매출이 안 변하면 Mock을 보고 있는 것입니다**

서버 터미널에서도 확인됩니다 — Supabase 모드라면 조회 로그나 지연이 보이고, Mock이라면 즉시 응답합니다.

---

## 원인 4: 실시간만 안 될 때 (데이터는 보임)

데이터는 정상인데 **Studio에서 고쳐도 화면이 저절로 안 바뀌는** 경우입니다.

### 이것부터 확인하세요 — publication

```sql
select tablename from pg_publication_tables
where pubname = 'supabase_realtime';
```

**`dashboard_changes` 가 목록에 없으면 이벤트가 한 건도 오지 않습니다.** 구독은 성공하고, 에러도 안 나고, 그냥 아무 일도 안 일어납니다.

```sql
alter publication supabase_realtime add table public.dashboard_changes;
```

### 그 다음 — 신호가 찍히고 있나

```sql
select changed_at from public.dashboard_changes;
```

`dashboard_metrics`를 고친 **직후 시각**이어야 합니다. 옛날 시각이면 **트리거가 안 걸린 것**입니다 → `0003` 마이그레이션을 다시 실행하세요.

### 그 다음 — 브라우저 키

```bash
grep NEXT_PUBLIC .env.local
```

`NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY`가 없으면 **실시간만 조용히 꺼집니다** (의도된 동작입니다 — 대시보드는 정상 작동하고 새로고침 버튼으로 갱신됩니다).

⚠️ `NEXT_PUBLIC_` 값은 **빌드 시점에 번들에 박힙니다.** 값을 바꿨으면 `npm run dev`를 껐다 켜는 것으로는 부족할 수 있고, 배포본은 **다시 빌드**해야 합니다.

---

## 원인 5: 화면이 옛날 데이터에서 안 바뀔 때

**한 번 겪었던 문제입니다.** DB를 고쳐도, 서버를 껐다 켜도, 첫 화면이 계속 옛 데이터였습니다.

Next.js가 **빌드 시점에 페이지를 미리 렌더해 정적 HTML로 굳혀버린** 것이었습니다.

```bash
npm run build
# Route (app)
# ○ /     ← 이게 ○ 면 문제다. ƒ 여야 한다
```

| 기호 | 뜻 |
| --- | --- |
| `○ (Static)` | 🚨 **빌드 때 구운 HTML.** DB를 고쳐도 안 바뀐다 |
| `ƒ (Dynamic)` | ✅ 요청마다 새로 그린다 |

[app/page.tsx](../app/page.tsx)에 이 줄이 있어야 합니다:

```ts
export const dynamic = "force-dynamic";
```

---

## 마지막 수단 — 좀비 서버

**여러 번 당했습니다.** 코드를 고쳐도 옛 동작이 계속 나오면, 이전 개발 서버가 안 죽고 살아서 옛 빌드를 서빙하고 있을 수 있습니다.

```powershell
# Windows — 포트를 잡고 있는 프로세스를 강제 종료
Get-NetTCPConnection -LocalPort 3000 -State Listen |
  ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }
```

```bash
rm -rf .next && npm run dev
```

⚠️ **개발 서버가 떠 있는 동안 `npm run build`를 돌리지 마세요.** 둘이 `.next` 폴더를 공유해서 `Internal Server Error`가 납니다. (이것도 겪었습니다)

---

## 한 장 요약

```
데이터가 안 보인다
  │
  ├─ 서버 로그에 "환경변수 ... 없습니다"     → 원인 1 (키)
  ├─ 서버 로그에 "테이블이 비어 있습니다"
  │     ├─ Studio에서 count(*) = 36        → 원인 2-A (anon 키로 읽는 중)
  │     └─ Studio에서 count(*) = 0         → 원인 2-B (시드 미실행)
  │
데이터는 보이는데 이상하다
  │
  ├─ DB를 고쳐도 안 바뀜 (새로고침해도)     → 원인 3 (Mock을 보는 중)
  ├─ DB를 고쳐도 안 바뀜 (첫 화면만)        → 원인 5 (정적으로 구워짐)
  └─ 새로고침하면 바뀌는데 저절로는 안 바뀜  → 원인 4 (Realtime)
```
