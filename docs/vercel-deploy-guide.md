# Vercel 연결 + 첫 배포 가이드

`dashboard` 프로젝트를 Vercel로 배포하는 방법입니다.

> **먼저**: 이 가이드는 [github-push-guide.md](github-push-guide.md) 로 **GitHub에 먼저 올린 뒤** 진행합니다.
> Vercel은 GitHub 저장소를 가져와 배포하기 때문입니다.

---

## 핵심 — 첫 배포는 **환경변수가 필요 없습니다**

이 대시보드는 아무 설정이 없으면 **Mock(샘플) 데이터로 동작**합니다 (`DATA_SOURCE` 없으면 mock).
그리고 PRD #5 결정이 **"지금은 공개 + 데이터는 샘플"** 이므로, **첫 배포는 비밀 키 없이 바로** 됩니다.

그래서 두 단계로 나눕니다:

| 단계 | 언제 | 환경변수 |
| --- | --- | --- |
| **1단계 — 지금 바로** | 공개 URL 확보 | **0개.** Mock으로 배포 |
| **2단계 — 나중에** | 진짜 DB 붙일 때 | 아래 매트릭스대로 추가 |

비밀 키 없이 먼저 띄워 화면을 확인하고, Supabase는 준비되면 붙이는 게 안전합니다.

---

## 1단계: 연결 + 첫 배포 (환경변수 없이)

브라우저에서만 하면 됩니다. `vercel login` 같은 터미널 명령이 **필요 없습니다.**

1. https://vercel.com 접속 → **Continue with GitHub** 로 로그인 (GitHub 계정으로)
2. **Add New… → Project**
3. 방금 올린 `dashboard` 저장소 옆 **Import** 클릭
4. 설정 화면에서 확인할 것:
   - **Framework Preset**: `Next.js` 로 자동 인식돼야 정상
   - **Root Directory**: `./` (저장소 뿌리가 곧 Next.js 앱이라 그대로 둠)
   - **Environment Variables**: **지금은 비워둡니다** (1단계는 Mock)
5. **Deploy** 클릭 → 1~2분 기다리면 `https://dashboard-....vercel.app` 주소가 나옵니다 🎉

이제 그 주소로 아무나 접속하면 대시보드가 보입니다 (공개, Mock 데이터).

> 앞으로 GitHub `main` 에 push할 때마다 **자동으로 다시 배포**됩니다. 따로 명령 안 해도 됩니다.

---

## 2단계: 환경변수 매트릭스 (Supabase 붙일 때)

Supabase 프로젝트를 만든 뒤 아래를 넣고, 다시 배포(아래 3단계)합니다.

### 어디에 넣나

Vercel → 프로젝트 → **Settings → Environment Variables**.
각 변수는 **세 환경**에 각각 적용할 수 있습니다:

- **Production** — 진짜 서비스 주소(`main` 브랜치 배포)
- **Preview** — PR·다른 브랜치의 미리보기 배포
- **Development** — `vercel dev`/`vercel env pull` 로 로컬에서 당겨 쓸 때
  (평소 로컬 개발은 `.env.local` 을 쓰므로 **보통 비워둬도 됩니다**)

### 매트릭스

| 변수 | Production | Preview | Development | 설명 |
| --- | :---: | :---: | :---: | --- |
| `DATA_SOURCE` | `supabase` | `supabase` | — | 데이터 출처 스위치. 없으면 Mock |
| `SUPABASE_URL` | ✅ | ✅ | — | 서버가 DB를 읽는 주소 |
| `SUPABASE_SERVICE_ROLE_KEY` | 🔒 ✅ | 🔒 ✅ | — | **서버 전용 비밀 키.** 아래 🚨 |
| `NEXT_PUBLIC_SUPABASE_URL` | ✅ | ✅ | — | 실시간 신호용 (선택) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | ✅ | ✅ | — | 실시간 신호용 (선택) |
| ~~`NEWS_API_KEY`~~ | ✗ | ✗ | ✗ | **이 프로젝트 안 씀** (news-collector 용) |
| ~~`ANTHROPIC_API_KEY`~~ | (나중) | (나중) | (나중) | 인사이트를 AI로 바꿀 때만 |

**칸 읽는 법**: ✅ = 넣는다 · — = 비워둠 · ✗ = 넣지 않는다

### 🚨 `SUPABASE_SERVICE_ROLE_KEY` — 딱 하나 위험한 것

- 이 키는 RLS를 통째로 우회합니다. **이름에 `NEXT_PUBLIC_` 을 절대 붙이지 마세요.** 붙이면 브라우저로 새어 사내 매출이 다 털립니다.
- Vercel에서 이 변수를 추가할 때 **`Sensitive`** 토글을 켜면 값이 다시 안 보이게 가려집니다. 켜는 걸 권합니다.
- 자세한 배경: [../SUPABASE_SETUP.md](../SUPABASE_SETUP.md)

### 왜 요청하신 목록과 다른가 (실측)

이 프로젝트의 코드가 실제로 읽는 값만 넣었습니다.
- **`NEWS_API_KEY`**: 코드 어디에도 없습니다. 넣어도 아무 일도 안 합니다 (다른 프로젝트 것).
- **`ANTHROPIC_API_KEY`**: 인사이트가 지금은 규칙 기반(`lib/insights.ts`)이라 안 씁니다. **AI로 바꾸는 작업을 하면 그때** Production/Preview에 추가하면 됩니다.
- **Supabase**: "3종"이라 하셨지만 우리 구조는 **서버용(`SUPABASE_URL`·`SERVICE_ROLE`) + 브라우저용(`NEXT_PUBLIC_` 2개)** 로 나뉩니다. 서버는 `NEXT_PUBLIC_` 없는 값을, 브라우저는 `NEXT_PUBLIC_` 붙은 값을 씁니다. 같은 URL이 두 번 들어가는 건 그래서입니다.

> 실시간 갱신이 필요 없으면 `NEXT_PUBLIC_` 두 개는 빼도 됩니다. 그럼 대시보드는 새로고침으로만 갱신됩니다.

---

## 3단계: 환경변수를 넣은 뒤 — 다시 배포해야 반영됩니다

환경변수는 **저장만으로는 적용되지 않습니다.** 이미 떠 있는 배포에는 안 들어갑니다.

- Vercel → 프로젝트 → **Deployments** → 맨 위 배포의 **⋯ → Redeploy**
- 또는 GitHub `main` 에 아무 커밋이나 push (자동 재배포)

---

## 트러블슈팅

**배포는 됐는데 화면이 "불러오는 중"에서 안 넘어간다 / 에러**
→ `DATA_SOURCE=supabase` 인데 Supabase 키가 없거나 틀린 경우입니다.
   [supabase-troubleshooting.md](supabase-troubleshooting.md) 의 "환경변수" 절을 보세요.
   급하면 `DATA_SOURCE` 를 지우고 재배포하면 Mock으로 다시 뜹니다.

**Framework Preset이 Next.js로 안 잡힌다**
→ Root Directory가 `./` 인지 확인하세요. 저장소 뿌리에 `package.json` 이 있어야 합니다.

**환경변수를 넣었는데 안 먹는다**
→ 3단계(재배포)를 안 한 경우가 대부분입니다. 특히 `NEXT_PUBLIC_` 값은 **빌드 시점에 박히므로** 반드시 재배포해야 합니다.

**Preview 배포가 진짜 DB를 건드리는 게 걱정된다**
→ Preview의 `DATA_SOURCE` 를 `mock` 으로 두면, PR 미리보기는 샘플 데이터로만 돕니다.
   (매트릭스에서 Preview를 `mock` 으로 바꾸면 됨)
