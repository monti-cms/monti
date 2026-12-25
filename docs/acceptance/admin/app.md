# `app/` (앱 인증 가드 · 세션 수명) 인수 조건

[`docs/refactor/admin.md`](../../refactor/admin.md) 5절, [`docs/acceptance/admin/pages/sign-in.md`](pages/sign-in.md), [`docs/acceptance/http/handler.md`](../http/handler.md), [`docs/acceptance/admin/README.md`](README.md)를 바탕으로 정한 `AdminFrame` 세션 가드와 로그아웃 캐시 정리의 인수 조건이다.

| 영역 | 하는 일 | 주요 경계 · 거절 |
|---|---|---|
| 초기 진입 가드 | 보호 화면(`AdminFrame`) 진입 시 `session.get({ token: "" })`을 먼저 확인하고, 관리자 세션이 확인된 뒤에만 사이드바와 화면 본문을 연다. 미인증(`{ admin: null }`)이면 현재 경로와 쿼리를 `next`에 담아 `#/sign-in`으로 이동(`replace: true`)한다 | 확인 완료 전 `config.get`·`schema.get`·`entries.list`·`media.list`·`trash.list` 등 보호 API 미호출, `session.get` 오류 시 로그인 화면으로 보내지 않고 오류 안내와 `다시 시도` 제공 |
| 세션 만료 · 로그아웃 | 인증된 상태에서 세션이 만료(`{ admin: null }`)되면 로그인 화면으로 이동하되 편집기의 미저장 변경 이탈 확인 창을 존중한다. 로그아웃(`signOut`)은 `session.delete` 뒤 세션 캐시를 `{ admin: null }`로 갱신하고 보호 쿼리 캐시를 지운다 | 미저장 변경이 있는 편집기에서 확인 창 취소 시 내용 유지 및 무한 재이동 방지, 로그아웃 직후 로그인 화면에서 기존 캐시로 인해 보호 화면으로 되튕기지 않음, 인증 완료 후 일시적 `session.get` 백그라운드 재조회 실패로 작업 화면을 닫지 않음 |

> **공통 계약**:
> - **보호 API 차단 경계 (`HTTP-HDL-2`)**: 초기 진입에서 `session.get`이 관리자 세션을 돌려주기 전까지는 `FrameShell`·`AdminSidebar`·자식 라우트를 마운트하지 않는다. 확인 중에는 바탕 틀(`AuthShell pending`)만 표시한다.
> - **로그아웃 버튼 위치**: 로그아웃 UI 버튼은 추후 `설정 > 관리자` 화면에서 배치한다. 이 슬라이스는 `entities/session`의 `signOut(client, queryClient)` 계약(`session.delete` → 진행 중 `session.get` 취소 → 세션 캐시 `{ admin: null }` 설정 → 다른 보호 쿼리 캐시 제거)과 `AdminFrame`의 자동 이동 연동을 고정한다.
> - **복귀 주소 생성**: 현재 위치가 기본 경로(`"/"`)이거나 `/sign-in` 경로이면 `next`를 생략하고, 그 외 내부 경로·쿼리는 그대로 `next`에 담아 전달한다.

---

## 1. 화면 흐름 (`[story]`)

### 핵심 요구사항

<details>
<summary><strong><code>ADM-APP-1</code></strong> <code>[story]</code> 세션을 확인하기 전에는 보호 화면과 보호 API를 열지 않고, 인증이 확인되면 요청한 화면을 연다</summary>

- **전제**: `session.get` 응답이 보류된 상태에서 보호 화면(`#/media`)으로 진입한다
- **행동**: `session.get`이 보류된 동안 호출 내역을 확인한 뒤 관리자 세션 응답을 완료한다
- **결과**:
  - `ADM-APP-1.1` `session.get`이 끝나기 전에는 사이드바와 화면 본문이 표시되지 않고 `config.get`·`schema.get`·`entries.list`·`media.list`·`trash.list`가 호출되지 않는다
  - `ADM-APP-1.2` `session.get`이 관리자 세션을 돌려주면 사이드바와 미디어 화면이 열린다

</details>

<details>
<summary><strong><code>ADM-APP-2</code></strong> <code>[story]</code> 미인증 상태로 보호 화면에 들어가면 현재 경로를 next에 담아 로그인 화면으로 이동하고, 로그인 뒤 원래 화면으로 돌아온다</summary>

- **전제**: 로그아웃 상태(`session.get`이 `{ admin: null }` 반환)에서 쿼리가 붙은 보호 화면(`#/media?folder=f1`)으로 진입한다
- **행동**: 로그인 화면으로 이동한 것을 확인한 뒤 유효한 이메일과 비밀번호로 로그인한다
- **결과**:
  - `ADM-APP-2.1` 보호 API를 호출하지 않고 `#/sign-in`으로 이동하며 복귀 주소 `next`에 원래 경로와 쿼리가 담긴다
  - `ADM-APP-2.2` 로그인에 성공하면 원래 요청한 미디어 화면과 폴더 쿼리가 그대로 열린다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ADM-APP-3</code></strong> <code>[story]</code> 초기 세션 확인 조회가 실패하면 로그인 화면으로 보내지 않고 오류 안내와 다시 시도 버튼을 보여 주며, 재시도 성공 시 원래 화면을 연다</summary>

- **전제**: 첫 `session.get` 요청이 서버 오류로 실패하는 상태에서 보호 화면(`#/trash`)으로 진입한다
- **행동**: 오류 화면을 확인한 뒤 `session.get`이 정상 세션을 돌려주도록 바꾸고 `다시 시도` 버튼을 클릭한다
- **결과**:
  - `ADM-APP-3.1` 로그인 화면으로 이동하지 않고 오류 안내와 `다시 시도` 버튼이 표시된다
  - `ADM-APP-3.2` `다시 시도`를 누르면 `session.get`을 다시 조회해 휴지통 화면을 연다

</details>

<details>
<summary><strong><code>ADM-APP-4</code></strong> <code>[story]</code> 편집기에 저장하지 않은 변경이 있는 상태에서 세션이 만료되면 이탈 확인 창을 먼저 보여 준다</summary>

- **전제**: 인증된 상태로 글 편집기를 열어 제목을 수정해 저장하지 않은 변경이 있다
- **행동**: `session.get`이 `{ admin: null }`을 돌려주도록 바뀐 뒤 세션이 재조회되고, 열린 이탈 확인 창에서 먼저 취소를 누른 뒤 다시 만료 갱신에서 나가기를 누른다
- **결과**:
  - `ADM-APP-4.1` 화면을 바로 닫지 않고 편집기의 이탈 확인 창이 열린다
  - `ADM-APP-4.2` 취소를 누르면 편집기와 수정한 제목이 그대로 유지되고 확인 창이 다시 뜨지 않는다
  - `ADM-APP-4.3` 나가기를 누르면 현재 글 경로를 `next`에 담아 로그인 화면으로 이동한다

</details>

<details>
<summary><strong><code>ADM-APP-5</code></strong> <code>[story]</code> 로그아웃하면 세션과 보호 데이터 캐시를 비우고 로그인 화면으로 이동하며, 로그인 화면에서 다시 안으로 튕기지 않는다</summary>

- **전제**: 인증된 상태로 보호 화면(`#/c/posts`)을 열어 목록·설정 등 보호 쿼리가 캐시에 채워져 있다
- **행동**: `signOut`을 실행한다
- **결과**:
  - `ADM-APP-5.1` `session.delete`가 호출되고 세션 캐시는 `{ admin: null }`이 되며 다른 보호 쿼리 캐시는 비워진다
  - `ADM-APP-5.2` 로그인 화면으로 이동해 로그인 폼이 표시되고 보호 화면으로 되돌아가지 않는다

</details>

---

## 2. 순수 계산 규칙 (`[unit]`)

### 핵심 요구사항

<details>
<summary><strong><code>ADM-APP-6</code></strong> <code>[unit]</code> 로그인 화면으로 보낼 복귀 경로를 정규화해 기본 경로나 로그인 경로는 생략하고 나머지는 유지한다</summary>

- **전제**: 쿼리가 포함된 보호 경로(`"/media?folder=f1"`, `"/c/posts?q=hello"`), 기본 경로(`"/"`, `""`), 로그인 경로(`"/sign-in"`, `"/sign-in?next=/media"`, `"/Sign-In/"`)가 있다
- **행동**: 각 경로에 `signInNextOf`를 호출한다
- **결과**:
  - `ADM-APP-6.1` 보호 경로와 쿼리는 그대로 돌려준다
  - `ADM-APP-6.2` 기본 경로와 로그인 경로(대소문자·끝 슬래시 포함)는 `undefined`를 돌려준다

</details>
