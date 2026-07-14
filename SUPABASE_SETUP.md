# Supabase 키 설정 안내

`dashboard` 프로젝트에 Supabase를 연결하는 방법입니다.

> **관련 문서**: [CLAUDE.md](CLAUDE.md) §4-1 (경계) · §4-4 (Supabase 창구) · [../dashboard-PRD.md](../dashboard-PRD.md) §8-2 (키 노출 금지)

---

## 결론부터 — 필요한 값은 **2개**입니다

```bash
DATA_SOURCE=supabase
SUPABASE_URL=https://xxxx.supabase.co
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOi...
```

**`NEXT_PUBLIC_` 이 붙은 값은 하나도 없습니다. 일부러 없는 것입니다.**

`NEXT_PUBLIC_` 접두어는 "이 값을 브라우저에 공개한다"는 뜻입니다. Next.js는 이 접두어가 붙은 값을 자바스크립트 번들에 **그대로 박아서** 내보냅니다. 그런데 우리 브라우저는 Supabase에 직접 붙지 않으므로(오직 `/api/dashboard`만 부릅니다), 브라우저에 넣어줄 값 자체가 없습니다.

```
[브라우저]  →  /api/dashboard  →  [서버]  →  Supabase
   ↑                                 ↑
 키가 하나도                      여기서만 키를 쓴다
 필요 없다                        (lib/supabase-server.ts)
```

흔히 같이 넣는 `anon` 키도 **지금은 필요 없습니다.** 나중에 브라우저 로그인(Supabase Auth)을 붙이게 되면 그때 추가합니다.

---

## 🚨 `SERVICE_ROLE_KEY` — 이 프로젝트에서는 특히 위험합니다

| 키 | 브라우저에 나가도 되나 | 이 키로 할 수 있는 일 |
| --- | --- | --- |
| `SUPABASE_URL` | ✅ 괜찮다 | 그냥 주소다. 주소를 안다고 데이터를 볼 수 있는 건 아니다 |
| **`SUPABASE_SERVICE_ROLE_KEY`** | 🚨 **절대 안 된다** | **RLS를 통째로 우회한다.** 모든 테이블을 읽고·고치고·지울 수 있다 |

`dashboard_metrics` 테이블은 **RLS(행 수준 보안)가 켜져 있고 정책이 하나도 없습니다** ([0001 마이그레이션](supabase/migrations/0001_dashboard_metrics.sql)). 즉 **`service_role` 키가 이 데이터의 유일한 열쇠**입니다. 다른 키로는 아무도 못 읽습니다.

그래서 이 키가 새면 **사내 매출 3년치가 통째로 털립니다.** 그리고 **되돌릴 수 없습니다** — 유출된 순간부터 키를 바꿀 때까지 무방비입니다.

### 지켜야 할 4가지

```
✗ NEXT_PUBLIC_ 을 붙이지 마라
    NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY=...   ← 이러면 브라우저로 나간다

✗ 클라이언트 컴포넌트("use client")에서 import 하지 마라

✗ 깃·채팅·스크린샷·이슈·Slack 에 붙여넣지 마라
    한 번 붙여넣으면 지워도 기록에 남는다.

✓ 서버에서만 쓴다
    lib/supabase-server.ts 를 통해서만. 이 파일이 유일한 창구다.
```

**이 프로젝트에는 안전장치가 이미 있습니다.** [lib/supabase-server.ts](lib/supabase-server.ts) 맨 위의 `import "server-only"` 때문에, 이 파일을 클라이언트 컴포넌트에서 가져다 쓰면 **빌드가 실패합니다.** 부탁하는 주석이 아니라 컴파일러가 막습니다.

**그리고 브라우저용 Supabase 파일은 일부러 만들지 않았습니다.** 없는 문을 잠글 필요는 없습니다.

---

## 1. 값 2개를 어디서 찾나

Supabase 대시보드 → 왼쪽 아래 **⚙️ Project Settings** → **API**

| 화면에 보이는 이름 | `.env.local`의 변수명 |
| --- | --- |
| **Project URL** | `SUPABASE_URL` |
| **Project API keys** → `service_role` `secret` | `SUPABASE_SERVICE_ROLE_KEY` |

`service_role` 키는 기본적으로 **가려져 있습니다.** `Reveal`을 눌러야 보입니다. 가려놓은 이유가 있는 값입니다.

---

## 2. `.env.local` 만들기

프로젝트 폴더(`Dashboard/dashboard/`)에서:

```bash
copy .env.local.example .env.local     # Windows
cp .env.local.example .env.local       # macOS / Linux
```

그리고 `.env.local`을 열어 값을 채웁니다.

```bash
# supabase 로 바꿔야 실제 DB를 본다 (mock 이면 가짜 데이터를 계속 쓴다)
DATA_SOURCE=supabase

SUPABASE_URL=https://abcdefghijklmnop.supabase.co
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6...
```

**서버를 다시 시작해야 반영됩니다.** `.env.local`은 시작할 때 한 번만 읽습니다.

> 값이 없으면 [lib/supabase-server.ts](lib/supabase-server.ts)가 **즉시 에러를 냅니다.** 조용히 "0행"을 돌려주지 않습니다 — 데이터가 없는 건지 키가 없는 건지 구별이 안 되는 상황이 제일 찾기 어렵기 때문입니다.

---

## 3. 제대로 됐는지 확인하는 3가지

### ① 깃이 `.env.local`을 무시하는가

```bash
git status --short | grep .env.local
```
**아무것도 안 나와야 합니다.** 뭔가 나오면 그 상태로 커밋하는 순간 키가 깃 기록에 영원히 남습니다.

### ② 브라우저 번들에 `service_role` 키가 들어갔는가 (가장 중요)

```bash
npm run build
grep -r "$(grep '^SUPABASE_SERVICE_ROLE_KEY' .env.local | cut -d= -f2)" .next/static/ \
  && echo "🚨 유출!" || echo "✅ 안전 — 번들에 없음"
```

**"안전"이 나와야 합니다.** `🚨 유출!`이 나오면 키가 이미 브라우저로 나가는 코드에 박힌 것이니, **즉시 아래 4번(키 교체)**을 하세요.

> **이 검사는 실제로 유출을 잡습니다 (검증 완료).**
> 일부러 `NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY`를 만들어 클라이언트 컴포넌트에서 화면에 렌더해 봤더니,
> 위 명령이 `.next/static/chunks/*.js` 안에서 키를 정확히 찾아냈습니다.
> 즉 "안전"이라는 결과는 **검사가 무능해서 나온 게 아니라 정말 안전해서** 나온 것입니다.

### ③ 서버만 키를 보는가

```bash
grep -rn "SERVICE_ROLE\|supabase-server" app/ components/ lib/
```

- **`lib/supabase-server.ts`와 `lib/data-source.ts`, `app/api/`에서만** 나와야 합니다.
- **`components/` 에서 나오면 잘못된 것입니다.** 그 파일은 브라우저로 나갑니다.
  (사실 그 전에 빌드가 먼저 실패합니다. 이 검사는 이중 확인입니다)

---

## 4. 🚨 키가 유출됐다면 — 즉시 할 일

**"실수로 커밋했는데 바로 지웠어요"도 유출입니다.** 깃 기록에 남고, 공개 저장소라면 이미 크롤링됐을 수 있습니다.

1. **키부터 바꿉니다** (지우는 것보다 먼저)
   Supabase 대시보드 → **Project Settings → API → `service_role` → Reset/Rotate**
   이 순간부터 유출된 옛 키는 무효가 됩니다.
2. 새 키를 `.env.local`과 Vercel 환경변수에 다시 넣습니다.
3. 그 다음에 깃 기록 정리를 고민합니다. **순서를 바꾸지 마세요** — 기록을 지우는 동안에도 옛 키는 살아 있습니다.

---

## 5. Vercel에도 같은 값을 넣어야 합니다

`.env.local`은 **내 컴퓨터에만** 있습니다. 배포된 서버는 이 파일을 못 봅니다.

Vercel 대시보드 → 프로젝트 → **Settings → Environment Variables**

| 변수 | 값 | 환경 |
| --- | --- | --- |
| `DATA_SOURCE` | `supabase` | Production, Preview |
| `SUPABASE_URL` | (Project URL) | Production, Preview |
| `SUPABASE_SERVICE_ROLE_KEY` | (service_role 키) | Production, Preview |

**Supabase Integration으로 연동했다면 이 값들이 자동으로 들어갑니다.** 다만 Integration이 만들어주는 변수명은 `NEXT_PUBLIC_SUPABASE_URL` 등으로 다를 수 있으니, **이름이 위와 같은지 반드시 확인**하세요. 이름이 다르면 서버가 값을 못 찾고 에러를 냅니다.

내 컴퓨터로 받아오기:

```bash
npx vercel env pull .env.local
```

---

## ⚠️ 아직 안 풀린 문제 — 대시보드 자체는 누구나 볼 수 있습니다

RLS는 **"브라우저가 DB에 직접 붙는 것"**을 막습니다. 하지만 **배포된 대시보드 주소를 아는 사람은 여전히 사내 매출을 다 볼 수 있습니다.** 우리 서버가 대신 읽어서 보여주니까요.

이건 PRD **미해결 질문 #5(로그인·접근 제어)**이고, **공개 배포 전에 답이 필요합니다.**

---

## 한 줄 요약

> `NEXT_PUBLIC_`이 붙은 값은 **브라우저에 공개된다는 뜻**입니다.
> `SERVICE_ROLE_KEY`에는 **절대 붙이지 마세요.** 이 프로젝트에선 그게 데이터의 유일한 열쇠입니다.
