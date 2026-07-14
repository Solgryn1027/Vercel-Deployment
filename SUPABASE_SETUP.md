# Supabase 키 설정 안내

`dashboard` 프로젝트에 Supabase 키 3개를 넣는 방법입니다.

> **관련 문서**: [CLAUDE.md](CLAUDE.md) §4-1 (경계) · [../dashboard-PRD.md](../dashboard-PRD.md) §8-2 (키 노출 금지)

---

## 🚨 먼저 읽을 것 — `SERVICE_ROLE_KEY`

세 키 중 **하나만 위험합니다.** 나머지 둘은 브라우저에 나가도 되도록 설계된 값입니다.

| 키 | 브라우저에 나가도 되나 | 이 키로 할 수 있는 일 |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | ✅ 괜찮다 | 그냥 주소다. 주소를 안다고 데이터를 볼 수 있는 건 아니다 |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | ✅ 괜찮다 | **RLS(행 수준 보안)가 허용한 만큼만.** 그래서 공개해도 되도록 만들어진 키다 |
| **`SUPABASE_SERVICE_ROLE_KEY`** | 🚨 **절대 안 된다** | **RLS를 통째로 우회한다.** 모든 테이블을 읽고·고치고·지울 수 있다 |

### `SERVICE_ROLE_KEY`가 유출되면 벌어지는 일

이 키는 **DB 마스터 키**입니다. 보안 정책을 거치지 않습니다.

- 모든 테이블의 **모든 행을 읽을 수 있습니다** — 누구의 데이터든
- 데이터를 **고치거나 통째로 지울 수 있습니다**
- **되돌릴 수 없습니다.** 유출된 순간부터 키를 바꿀 때까지 무방비입니다

### 지켜야 할 4가지

```
✗ NEXT_PUBLIC_ 을 붙이지 마라
    NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY=...   ← 이러면 브라우저로 나간다
    Next.js는 NEXT_PUBLIC_ 이 붙은 값을 자바스크립트 번들에 **그대로 박아** 보낸다.
    누구나 브라우저 개발자도구에서 볼 수 있다.

✗ 클라이언트 컴포넌트("use client")에서 import 하지 마라

✗ 깃·채팅·스크린샷·이슈·Slack 에 붙여넣지 마라
    한 번 붙여넣으면 지워도 기록에 남는다.

✓ 서버에서만 쓴다
    lib/data-source.ts (server-only) · app/api/ 안에서만.
```

**이 프로젝트에는 안전장치가 이미 있습니다.** `lib/data-source.ts` 맨 위의 `import "server-only"` 때문에, 이 파일을 클라이언트 컴포넌트에서 가져다 쓰면 **빌드가 실패합니다.** 부탁하는 주석이 아니라 컴파일러가 막습니다.

---

## 1. 키 3개를 어디서 찾나

Supabase 대시보드 → 왼쪽 아래 **⚙️ Project Settings** → **API**

| 화면에 보이는 이름 | `.env.local`의 변수명 |
| --- | --- |
| **Project URL** | `NEXT_PUBLIC_SUPABASE_URL` |
| **Project API keys** → `anon` `public` | `NEXT_PUBLIC_SUPABASE_ANON_KEY` |
| **Project API keys** → `service_role` `secret` | `SUPABASE_SERVICE_ROLE_KEY` |

`service_role` 키는 기본적으로 **가려져 있습니다.** `Reveal` 을 눌러야 보입니다. 가려놓은 이유가 있는 값입니다.

---

## 2. `.env.local` 만들기

프로젝트 폴더(`Dashboard/dashboard/`)에서:

```bash
# 템플릿을 복사한다
copy .env.local.example .env.local     # Windows
cp .env.local.example .env.local       # macOS / Linux
```

그리고 `.env.local`을 열어 값을 채웁니다.

```bash
# 데이터 출처. supabase 로 바꾸면 실제 DB를 본다
DATA_SOURCE=supabase

# 공개해도 되는 값
NEXT_PUBLIC_SUPABASE_URL=https://abcdefghijklmnop.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6...

# 🚨 절대 공개하면 안 되는 값 (NEXT_PUBLIC_ 없음에 주의)
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6...
```

**서버를 다시 시작해야 반영됩니다.** `.env.local`은 시작할 때 한 번만 읽습니다.

---

## 3. ⚠️ 우리 프로젝트의 진실 — `NEXT_PUBLIC_` 두 개는 사실 필요 없습니다

솔직하게 말씀드립니다.

이 대시보드는 **브라우저가 Supabase를 직접 부르지 않습니다.** 화면은 오직 `/api/dashboard`만 호출하고, Supabase 조회는 서버(`lib/data-source.ts`)에서만 일어납니다.

```
[브라우저]  →  /api/dashboard  →  [서버]  →  Supabase
   ↑                                 ↑
   여기엔 Supabase 키가                여기서만 키를 쓴다
   하나도 필요 없다
```

따라서 **엄밀히는 `SUPABASE_SERVICE_ROLE_KEY` 하나만 있으면 됩니다.** `NEXT_PUBLIC_` 두 개를 넣으면 쓰지도 않는 값이 브라우저 번들에 실려 나갑니다. 위험한 건 아니지만(공개해도 되는 값이니까) **불필요합니다.**

**그래도 3개를 다 넣는 이유가 있다면**:
- 나중에 브라우저에서 Supabase Auth(로그인)를 쓸 계획이 있다 → 그때 `NEXT_PUBLIC_` 두 개가 필요합니다
- 학습·실습 목적으로 표준 구성을 따라가고 싶다

둘 다 아니라면 **`SUPABASE_SERVICE_ROLE_KEY` 하나만 넣어도 대시보드는 정상 동작합니다.**

---

## 4. 제대로 됐는지 확인하는 3가지

### ① 깃이 `.env.local`을 무시하는가

```bash
git status --short | grep .env.local
```
**아무것도 안 나와야 합니다.** 뭔가 나오면 그 상태로 커밋하면 키가 깃 기록에 영원히 남습니다.

### ② 브라우저 번들에 `service_role` 키가 들어갔는가 (가장 중요)

```bash
npm run build
grep -r "$(grep '^SUPABASE_SERVICE_ROLE_KEY' .env.local | cut -d= -f2)" .next/static/ \
  && echo "🚨 유출!" || echo "✅ 안전 — 번들에 없음"
```

**"안전"이 나와야 합니다.** `🚨 유출!`이 나오면 키가 이미 브라우저로 나가는 코드에 박힌 것이니, **즉시 아래 5번(키 교체)**을 하세요.

> **이 검사는 실제로 유출을 잡습니다 (검증 완료).**
> 일부러 `NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY`를 만들어 클라이언트 컴포넌트에서 화면에 렌더해 봤더니,
> 위 명령이 `.next/static/chunks/*.js` 안에서 키를 정확히 찾아냈습니다.
> 즉 "안전"이라는 결과는 **검사가 무능해서 나온 게 아니라 정말 안전해서** 나온 것입니다.

### ③ 서버만 키를 보는가

```bash
grep -rn "SERVICE_ROLE" app/ components/ lib/
```

- **`SupabaseRepository`를 아직 안 만들었다면 아무것도 안 나옵니다.** 정상입니다.
- 만든 뒤에는 **`lib/data-source.ts` 안에서만** 나와야 합니다.
- **`components/` 에서 나오면 잘못된 것입니다.** 그 파일은 브라우저로 나갑니다.

---

## 5. 🚨 키가 유출됐다면 — 즉시 할 일

**"실수로 커밋했는데 바로 지웠어요"도 유출입니다.** 깃 기록에 남고, 공개 저장소라면 이미 크롤링됐을 수 있습니다.

1. **키부터 바꿉니다** (지우는 것보다 먼저)
   Supabase 대시보드 → **Project Settings → API → `service_role` → Reset/Rotate**
   이 순간부터 유출된 옛 키는 무효가 됩니다.
2. 새 키를 `.env.local`과 Vercel 환경변수에 다시 넣습니다.
3. 그 다음에 깃 기록 정리를 고민합니다. **순서를 바꾸지 마세요** — 기록을 지우는 동안에도 옛 키는 살아 있습니다.

---

## 6. Vercel에도 같은 값을 넣어야 합니다

`.env.local`은 **내 컴퓨터에만** 있습니다. 배포된 서버는 이 파일을 못 봅니다.

Vercel 대시보드 → 프로젝트 → **Settings → Environment Variables**

| 변수 | 값 | 환경 |
| --- | --- | --- |
| `DATA_SOURCE` | `supabase` | Production, Preview |
| `SUPABASE_SERVICE_ROLE_KEY` | (service_role 키) | Production, Preview |
| `NEXT_PUBLIC_SUPABASE_URL` | (프로젝트 URL) | Production, Preview |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | (anon 키) | Production, Preview |

**Supabase Integration으로 연동했다면 이 값들이 자동으로 들어갑니다.** 그 경우 손으로 넣을 필요가 없고, 아래 명령으로 내 컴퓨터에 받아올 수 있습니다.

```bash
npx vercel env pull .env.local
```

---

## 한 줄 요약

> `NEXT_PUBLIC_`이 붙은 값은 **브라우저에 공개된다는 뜻**입니다.
> `SERVICE_ROLE_KEY`에는 **절대 붙이지 마세요.** 그건 DB 마스터 키입니다.
