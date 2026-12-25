# `pages/sign-in/` (로그인) 인수 조건

[`docs/refactor/admin.md`](../../../refactor/admin.md) 1·5·6절, [`docs/acceptance/core/auth.md`](../../core/auth.md), [`docs/acceptance/http/handler.md`](../../http/handler.md), [`docs/acceptance/admin/README.md`](../README.md)를 바탕으로 정한 관리자 로그인 화면(`#/sign-in`)의 인수 조건이다.

| 영역 | 하는 일 | 주요 경계 · 거절 |
|---|---|---|
| 로그인 폼 · 세션 확인 | 사이드바와 하단 상태 줄 없는 독립 화면(`AuthShell`)에 Monti 마크, 이메일·비밀번호 입력(`SecretInput` 보기 토글 포함), `로그인` 주 버튼(`primary`)을 보여 준다. 제출 시 `session.create({ email, password })`로 로그인하고 세션·쿼리 캐시를 갱신한 뒤 안전한 복귀 주소(`?next` 또는 `"/"`)로 이동한다(`replace: true`). 이미 로그인된 세션이면 바로 복귀 주소로 이동한다 | 빈 값·이메일 형식 오류 시 요청 전 입력 칸 오류 표시, `session.get` 조회 실패 시에도 폼 유지, 외부 URL·프로토콜 상대(`//`, `/\`)·제어 문자·`/sign-in` 복귀 주소는 `"/"`로 정규화 |
| 오류 안내 · 중복 제출 차단 | `UNAUTHORIZED` 자격 증명 실패와 기타 서버·네트워크 오류를 구분해 `role="alert"`로 안내하고, 제출 진행 중에는 입력칸과 버튼을 비활성화해 중복 요청을 막는다 | 비밀번호 원문·서버 내부 오류 원문 비노출, 로그인 실패 시 입력한 이메일 유지 |

> **공통 계약**:
> - **미인증 진입점 경계 (`HTTP-HDL-2`, `HTTP-HDL-3`, `HTTP-HDL-15`)**: 로그인 화면은 미인증 상태에서 열리므로 보호된 엔드포인트(`config.get`, `schema.get`, `entries.list` 등)를 호출하지 않는다. 사용하는 API는 `session.get({ token: "" })`과 `session.create({ email, password })`뿐이다.
> - **최초 관리자 생성 제외**: 관리자 계정 생성(`admin.create`)은 설치 시 CLI·초기화 단계 소관이며 `AdminClient`에서 제외되어 있으므로 이 화면에 회원가입·계정 생성 폼을 두지 않는다.
> - **입력 · 제출 계약**: 이메일은 앞뒤 공백을 정리해 검증·전송하고, 비밀번호는 공백도 유효한 문자로 보아 자르지 않고 원문 그대로 전송한다. 제출은 `Enter` 키와 `로그인` 버튼 클릭 모두 지원하며(한글 조합 중 `Enter`는 무시), 로그인 성공 후 `session` 쿼리와 미인증 오류 캐시를 무효화한 뒤 `replace: true`로 이동한다.
> - **앱 보호 경로 연동**: `AdminFrame`은 `session.get` 결과가 `{ admin: null }`일 때 현재 경로와 검색 파라미터를 `next`로 담아 `#/sign-in`으로 이동한다(`replace: true`). 이 화면 간 흐름은 `src/app/monti-admin.stories.tsx` 회귀 스토리로 검증한다.
> - **시각 · 촉감 검증**: 여백·크기·색·모션 감각은 이 문서에 적지 않고 [`docs/refactor/admin.md`](../../../refactor/admin.md) 6절의 브라우저 3단계 검수와 오너 `agentation` 리뷰에서 확인한다.

---

## 화면 구성

- **독립 레이아웃 (`AuthShell`)**: 따뜻한 회색 틀(`frame`) 한가운데에 그림자 없는 둥근 흰 판(`block`, 최대 폭 `384px`)을 올린다.
- **카드 내용**: 상단에 `MontiEyes` 마크와 제목(`Monti`), 그 아래에 서버 오류 안내(`Banner tone="error"`, 오류 시에만 표시), `이메일` 입력칸(`type="email"`, `autoComplete="email"`), `비밀번호` 입력칸(`SecretInput`, `autoComplete="current-password"`), 전체 너비 `로그인` 주 버튼(`variant="primary"`, 제출 중 `loading`)을 배치한다.

---

## 1. 화면 흐름 (`[story]`)

### 핵심 요구사항

<details>
<summary><strong><code>ADM-SGN-1</code></strong> <code>[story]</code> 이메일과 비밀번호를 입력해 로그인하면 돌아갈 주소로 이동한다</summary>

- **전제**: 로그아웃 상태이고 유효한 관리자 계정과 복귀 주소 `?next=/c/posts?folder=1`이 주어져 있다
- **행동**: 앞뒤 공백이 섞인 이메일과 비밀번호를 입력하고 `로그인` 버튼을 클릭한다
- **결과**:
  - `ADM-SGN-1.1` `session.create`가 공백을 정리한 `email`과 입력 원문 그대로의 `password`로 호출된다
  - `ADM-SGN-1.2` 이동 콜백이 `"/c/posts?folder=1"`과 `replace: true`로 호출된다

</details>

<details>
<summary><strong><code>ADM-SGN-2</code></strong> <code>[story]</code> 비밀번호 칸의 보기 버튼으로 입력한 비밀번호를 가리거나 드러낸다</summary>

- **전제**: 로그아웃 상태로 로그인 화면이 열려 있다
- **행동**: 비밀번호 칸에 값을 입력하고 `값 보기` 버튼을 두 번 클릭한다
- **결과**:
  - `ADM-SGN-2.1` 처음에는 비밀번호 입력칸의 `type`이 `"password"`이고 첫 클릭 후 `"text"`로 바뀐다
  - `ADM-SGN-2.2` 두 번째 클릭 후 다시 `"password"`로 돌아온다

</details>

<details>
<summary><strong><code>ADM-SGN-3</code></strong> <code>[story]</code> 이미 로그인된 상태에서 로그인 화면에 들어오면 바로 돌아갈 주소로 이동한다</summary>

- **전제**: `session.get`이 로그인된 관리자 정보를 돌려주고 복귀 주소 `?next=/media`가 주어져 있다
- **행동**: 로그인 화면을 연다
- **결과**:
  - `ADM-SGN-3.1` 이동 콜백이 `"/media"`와 `replace: true`로 호출된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ADM-SGN-4</code></strong> <code>[story]</code> 이메일 형식이 맞지 않거나 비밀번호가 비어 있으면 요청을 보내지 않고 입력 칸에 오류를 표시한다</summary>

- **전제**: 로그아웃 상태로 로그인 화면이 열려 있다
- **행동**: 잘못된 이메일과 빈 비밀번호로 `로그인` 버튼을 클릭한 뒤 각 칸에 값을 다시 입력한다
- **결과**:
  - `ADM-SGN-4.1` `session.create`가 호출되지 않고 이메일·비밀번호 칸에 오류 안내와 `aria-invalid="true"`가 표시된다
  - `ADM-SGN-4.2` 각 칸을 다시 입력하면 해당 칸의 오류 표시가 지워진다

</details>

<details>
<summary><strong><code>ADM-SGN-5</code></strong> <code>[story]</code> 이메일이나 비밀번호가 틀리면 자격 증명 오류를 알리고 입력한 이메일은 유지한다</summary>

- **전제**: 로그아웃 상태이고 `session.create`가 `UNAUTHORIZED`로 실패하도록 설정되어 있다
- **행동**: 이메일과 비밀번호를 입력하고 `로그인` 버튼을 클릭한다
- **결과**:
  - `ADM-SGN-5.1` 오류 안내(`role="alert"`)에 `이메일 또는 비밀번호가 맞지 않아요.`가 표시된다
  - `ADM-SGN-5.2` 입력한 이메일 값이 그대로 남아 있고 이동 콜백은 호출되지 않는다

</details>

<details>
<summary><strong><code>ADM-SGN-6</code></strong> <code>[story]</code> 서버나 네트워크 오류로 로그인에 실패하면 내부 오류 원문을 감춘 일반 안내를 표시한다</summary>

- **전제**: 로그아웃 상태이고 `session.create`가 내부 메시지(`"secret-db-stack"`)를 담은 `INTERNAL_ERROR`로 실패하도록 설정되어 있다
- **행동**: 이메일과 비밀번호를 입력하고 `로그인` 버튼을 클릭한다
- **결과**:
  - `ADM-SGN-6.1` 오류 안내(`role="alert"`)에 `로그인하지 못했어요. 다시 시도해 주세요.`가 표시된다
  - `ADM-SGN-6.2` 화면에 서버 내부 오류 원문(`"secret-db-stack"`)이 노출되지 않는다

</details>

<details>
<summary><strong><code>ADM-SGN-7</code></strong> <code>[story]</code> 로그인 요청이 진행 중일 때는 입력과 버튼을 비활성화해 중복 제출을 막는다</summary>

- **전제**: 로그아웃 상태이고 `session.create` 응답에 지연이 걸려 있다
- **행동**: 이메일과 비밀번호를 입력하고 `로그인` 버튼을 지연 중 연속 두 번 클릭한다
- **결과**:
  - `ADM-SGN-7.1` 요청 진행 중 `로그인` 버튼과 입력칸이 비활성화되고 `session.create`는 1회만 호출된다
  - `ADM-SGN-7.2` 응답이 끝나면 이동 콜백이 호출된다

</details>

<details>
<summary><strong><code>ADM-SGN-8</code></strong> <code>[story]</code> 세션 확인 조회가 실패해도 로그인 폼을 그대로 열어 로그인할 수 있다</summary>

- **전제**: `session.get`이 `INTERNAL_ERROR`로 실패하고 `session.create`는 성공하도록 설정되어 있다
- **행동**: 로그인 화면을 열어 이메일과 비밀번호를 입력하고 `로그인` 버튼을 클릭한다
- **결과**:
  - `ADM-SGN-8.1` 오류 화면으로 막히지 않고 로그인 폼이 표시되며 제출 시 `session.create`가 호출되고 이동 콜백이 실행된다

</details>

---

## 2. 순수 계산 규칙 (`[unit]`)

### 핵심 요구사항

<details>
<summary><strong><code>ADM-SGN-9</code></strong> <code>[unit]</code> 이메일과 비밀번호 입력 검증이 공백 정리와 필수·형식 검사를 수행한다</summary>

- **전제**: 앞뒤 공백이 있는 정상 이메일과 공백을 포함한 비밀번호, 빈 이메일, 이메일 형식이 아닌 문자열, 빈 비밀번호가 있다
- **행동**: 각 입력에 `validateSignIn`을 호출한다
- **결과**:
  - `ADM-SGN-9.1` 정상 입력은 이메일 앞뒤 공백만 정리하고 비밀번호는 원문 그대로 통과시킨다
  - `ADM-SGN-9.2` 빈 이메일과 잘못된 이메일 형식에는 이메일 오류를, 빈 비밀번호에는 비밀번호 오류를 돌려준다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ADM-SGN-10</code></strong> <code>[unit]</code> 로그인 후 복귀 주소 정규화가 안전한 내부 경로만 허용하고 외부 주소나 루프 경로는 기본 경로로 바꾼다</summary>

- **전제**: 안전한 내부 경로(`"/c/posts?folder=1"`, `"/trash"`)와 위험·비정상 주소(`undefined`, `""`, `"https://evil.dev"`, `"//evil.dev"`, `"/\\evil.dev"`, `"javascript:alert(1)"`, `"/a\nb"`, `"/sign-in"`, `"/sign-in?next=/c/posts"`)가 있다
- **행동**: 각 주소에 `safeNextPath`를 호출한다
- **결과**:
  - `ADM-SGN-10.1` 안전한 내부 경로는 그대로 돌려준다
  - `ADM-SGN-10.2` 외부 주소, 프로토콜 상대 경로, 제어 문자 포함 경로, 빈 값, `/sign-in` 경로는 모두 `"/"`로 돌려준다

</details>
