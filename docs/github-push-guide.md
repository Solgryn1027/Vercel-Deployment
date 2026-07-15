# GitHub에 올리기 — 비개발자용 단계 가이드

이 `dashboard` 프로젝트를 GitHub에 처음 올리는 방법입니다.
복사해서 붙여넣기만 하면 되도록, 명령마다 '무엇을 하는지' 한 줄로 적었습니다.

> **지금 상태 (확인함)**
> - 커밋 5개가 이미 쌓여 있음 (올릴 내용은 준비됨)
> - 브랜치 이름이 `master` → GitHub 기본인 `main` 으로 바꿔서 올린다 (아래 2-②)
> - 비밀 키(`.env.local`)는 깃이 무시하고 있음 → **안 올라간다** ✅
> - 로그인 도구(Git Credential Manager)가 이미 깔려 있음 → **브라우저로 로그인**하면 됨

---

## 0. 🚨 올리기 전 딱 하나만 확인

GitHub에 한 번 올라간 것은 **지워도 기록에 남습니다.** 특히 비밀 키가 올라가면 끝입니다.
다행히 우리는 안전하지만, 눈으로 한 번 확인합시다.

```bash
git status --short | grep .env.local
```

**아무것도 안 나오면 안전합니다.** (`.env.local` 이 화면에 뜨면 멈추고 저에게 알려주세요.)

> 왜 안전한가: `.gitignore` 가 `.env.local` 을 막고 있고, 올라가는 건 값이 비어 있는
> 견본 파일(`.env.local.example`) 뿐입니다.

---

## 1. GitHub에 빈 저장소 만들기 (브라우저에서)

1. https://github.com 에 로그인 (계정이 없으면 가입 — 무료)
2. 오른쪽 위 **`+`** → **New repository**
3. 이렇게 설정합니다:
   - **Repository name**: `dashboard` (원하는 이름 아무거나)
   - **Private** 를 선택 ← ⚠️ **중요.** 사내 대시보드이므로 공개(Public) 말고 비공개로
   - **아래 체크박스는 전부 비워둡니다** (Add README, .gitignore, license 모두 **체크 안 함**)
     → 우리 컴퓨터에 이미 파일이 있어서, 저장소는 **텅 비어 있어야** 충돌이 안 납니다
4. **Create repository** 클릭
5. 다음 화면에 나오는 주소(`https://github.com/...dashboard.git`)를 복사해 둡니다

---

## 2. 내 컴퓨터와 연결해서 올리기

`dashboard` 폴더에서 아래를 **순서대로** 실행합니다.

```bash
# ① 밀린 변경(문서 수정 2개)을 먼저 저장한다
git add -A
git commit -m "docs: PRD #5 접근 제어 결정 반영"

# ② 브랜치 이름을 master → main 으로 바꾼다 (GitHub 기본에 맞춘다)
git branch -M main

# ③ 방금 만든 GitHub 저장소와 연결한다
#    아래 주소를 1-5에서 복사한 '내 주소'로 바꿀 것!
git remote add origin https://github.com/<내-깃허브-아이디>/dashboard.git

# ④ 올린다. 처음 한 번만 -u 를 붙인다
git push -u origin main
```

**④를 실행하면 로그인 창이 뜹니다.** → 아래 3번으로.

---

## 3. 로그인 창이 뜨면

브라우저 창이 자동으로 열립니다 (Git Credential Manager).
→ **GitHub 로그인** → **Authorize** 클릭 → 끝. 터미널로 돌아오면 업로드가 진행됩니다.

**비밀번호를 터미널에 직접 치라고 나오면** — 4-A를 보세요 (그건 옛날 방식이라 안 됩니다).

성공하면 이런 줄이 나옵니다:
```
Branch 'main' set up to track remote branch 'main' from 'origin'.
```
브라우저에서 GitHub 저장소를 새로고침하면 파일들이 보입니다. 🎉

---

# 트러블슈팅

## A. 로그인이 안 될 때

**증상: 터미널이 `Password:` 를 물어보고, GitHub 비밀번호를 쳐도 거부당한다**

GitHub는 2021년부터 **계정 비밀번호로 git 로그인을 막았습니다.** 비밀번호를 쳐도 안 됩니다.
셋 중 하나로 해결합니다 (쉬운 순서):

1. **브라우저 로그인 (권장)** — 보통 창이 자동으로 뜹니다. 안 뜨면 이걸 실행해 로그인 방식을 브라우저로 바꿉니다:
   ```bash
   git config --global credential.helper manager
   ```
   그리고 `git push` 를 다시 하면 브라우저 창이 뜹니다.

2. **개인 토큰(PAT)을 비밀번호 대신 입력** — GitHub → 우측 위 프로필 → **Settings → Developer settings → Personal access tokens → Tokens (classic) → Generate new token** → `repo` 권한 체크 → 생성된 긴 문자열을 복사 → 터미널이 `Password:` 를 물을 때 **그 토큰을 붙여넣습니다** (비밀번호 대신).
   > ⚠️ 토큰은 비밀번호와 같습니다. 남에게 보이거나 커밋하지 마세요.

3. **GitHub CLI 설치** — https://cli.github.com 에서 설치 후:
   ```bash
   gh auth login
   ```
   질문에 따라가면 브라우저로 한 번에 로그인됩니다. (지금 이 컴퓨터엔 아직 안 깔려 있습니다.)

---

## B. `master` / `main` 브랜치 문제

**증상: GitHub에 올렸는데 저장소 첫 화면이 비어 보이거나, `main` 과 `master` 두 개가 생겼다**

원인: 내 컴퓨터의 브랜치는 `master` 인데, GitHub는 기본을 `main` 으로 봅니다.
이름이 안 맞으면 GitHub가 `main`(빈 것)을 기본으로 보여줘서 "왜 비어 있지?" 하게 됩니다.

**올리기 전이라면** — 위 2-②를 하면 됩니다:
```bash
git branch -M main      # master 를 main 으로 이름만 바꾼다 (내용은 그대로)
```

**이미 `master` 로 올려버렸다면** — 이렇게 정리합니다:
```bash
git branch -M main               # 로컬 이름 바꾸기
git push -u origin main          # main 으로 다시 올리기
git push origin --delete master  # GitHub의 옛 master 지우기
```
그다음 GitHub → 저장소 → **Settings → Branches → Default branch** 를 `main` 으로 바꿉니다.

> `git branch -M main` 의 `-M` 은 "이름 바꾸기(강제)"입니다. 파일이나 커밋은 하나도 안 사라집니다. 이름표만 바뀝니다.

---

## C. SSH vs HTTPS — 뭘 써야 하나

저장소 주소가 두 가지 형태입니다. **이 컴퓨터에선 HTTPS 를 쓰세요.**

| | HTTPS (권장) | SSH |
| --- | --- | --- |
| 주소 모양 | `https://github.com/...` | `git@github.com:...` |
| 준비물 | 없음 (브라우저 로그인) | **SSH 키를 만들어 등록**해야 함 |
| 누구에게 | **비개발자·처음 올리는 사람** | 매일 여러 번 올리는 사람 |

**HTTPS 를 권하는 이유**: 이 컴퓨터엔 이미 로그인 도구(Git Credential Manager)가 깔려 있어서,
HTTPS 주소로 올리면 **브라우저 로그인 한 번**으로 끝납니다. SSH는 키를 만들고 GitHub에
등록하는 과정이 더 필요해서, 지금 단계에선 굳이 할 이유가 없습니다.

**이미 SSH 주소로 연결해버렸다면** HTTPS로 바꿉니다:
```bash
git remote set-url origin https://github.com/<내-깃허브-아이디>/dashboard.git
```

---

## 참고 — PRD 문서는 이 저장소에 안 들어갑니다

깃 저장소의 뿌리는 `dashboard/` 폴더입니다. 그런데 기획 문서
(`dashboard-PRD.md`, `dashboard-storyboard.md`)는 **한 단계 위 폴더**(`Dashboard/`)에 있어서
이 업로드에는 포함되지 않습니다.

- **의도한 것이면** 그대로 두면 됩니다 (코드만 올림).
- **PRD도 같이 올리고 싶으면** 저에게 말씀해 주세요 — 문서를 저장소 안으로 옮기거나,
  별도 저장소로 올리는 방법을 안내하겠습니다.
