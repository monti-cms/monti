# `app/` (앱 인증 가드 · 세션 수명 · 플러그인 페이지 라우팅) 인수 조건

[`docs/refactor/admin.md`](../../refactor/admin.md) 4~5절, [`docs/acceptance/admin/pages/sign-in.md`](pages/sign-in.md), [`docs/acceptance/admin/entities/plugin.md`](entities/plugin.md), [`docs/acceptance/http/handler.md`](../http/handler.md), [`docs/acceptance/admin/README.md`](README.md)를 바탕으로 정한 `AdminFrame` 세션 가드, 로그아웃 캐시 정리, 플러그인 페이지 라우팅의 인수 조건이다.

| 영역 | 하는 일 | 주요 경계 · 거절 |
|---|---|---|
| 초기 진입 가드 | 보호 화면(`AdminFrame`) 진입 시 `session.get()`을 먼저 확인하고, 관리자 세션이 확인된 뒤에만 사이드바와 화면 본문을 연다. 미인증(`{ admin: null }`)이면 현재 경로와 쿼리를 `next`에 담아 `#/sign-in`으로 이동(`replace: true`)한다 | 확인 완료 전 `session.get` 외 어떤 보호 API도 미호출, 초기 `session.get` 오류 시 로그인 화면으로 보내지 않고 `AuthShell` 안에 오류 안내와 `다시 시도` 제공 |
| 세션 만료 · 로그아웃 | 인증된 상태에서 보호 API(플러그인 API 포함)가 `UNAUTHORIZED`로 실패하면 `session.get`을 다시 조회한다. 세션이 `{ admin: null }`로 만료되면 로그인 화면으로 이동하되 편집기의 미저장 변경 이탈 확인 창을 존중한다. 로그아웃(`signOut`)은 `session.delete` 성공 뒤 보호 화면이 내려간 다음 보호 쿼리 캐시를 지운다 | 만료 시 이동이 확정될 때까지 보호 화면 언마운트 금지, 미저장 확인 창 취소 후 중복 재이동 차단 및 다른 화면 이동 시 로그인으로 전환, 백그라운드 `session.get` 재조회 실패 시 작업 화면 유지, `session.delete` 실패 시 캐시·화면 유지, 로그아웃 후 보호 API 재호출 없음 |
| 플러그인 페이지 · 도구 · 설정 라우팅 | 등록된 플러그인의 `pages`를 사이드바에 등록 순서대로 표시하고(`useBadge` 동적 배지 포함) 클릭 시 `#/p/$plugin/$page`에서 열며, 도구 화면은 `#/tools/keys` · `#/tools/templates`와 플러그인 `toolsTabs`(`#/tools/$plugin/$tab`)를, 설정 화면은 `#/settings/site` · `#/settings/languages` · `#/settings/collections` · `#/settings/admin`과 플러그인 `settingsTabs`(`#/settings/$plugin/$tab`)를 탭 줄에 표시하고 템플릿 편집기는 `#/tools/templates/new` · `#/tools/templates/$id`에 연결한다 | 사이드바 활성 키를 `p:<routeKey>` · `tools` · `settings`로 구분, 사이드바 하단 임시 화면 모드 전환 제거, 사이트 이름 저장 시 사이드바 이름 즉시 갱신, `#/tools`와 알 수 없는 1단 도구 주소는 `#/tools/keys`로 이동, `#/settings`와 알 수 없는 1단 설정 주소는 `#/settings/site`로 이동, 알 수 없는 플러그인 페이지·도구 탭·설정 탭·3단 이상 추가 세그먼트·잘못 인코딩된 경로는 크래시 없이 안내 문구(`페이지를 찾을 수 없어요`) 표시 및 상태 줄 맥락 `{ screen: "other" }` 초기화, 콜론 키가 겹치는 플러그인 탭 포함 오류 경계 분리 및 초기화, 템플릿 편집기 및 설정 사이트 탭 미저장 이탈 보호, 플러그인 도구 탭 인증 만료 시 현재 경로를 `next`에 담아 로그인 이동, 설정 > 관리자 탭 로그아웃 시 진행 중 보호 조회와 겹쳐도 `/sign-in` 이동 및 보호 캐시 정리·보호 API 재호출 없음 |

> **공통 계약**:
> - **보호 API 차단 경계 (`HTTP-HDL-2`)**: 초기 진입에서 `session.get`이 관리자 세션을 돌려주기 전까지는 `FrameShell`·`AdminSidebar`·자식 라우트를 마운트하지 않는다. 확인 중에는 바탕 틀(`AuthShell pending`)만 표시하고, 초기 조회 실패 시에는 `AuthShell` 안에 오류 안내와 `다시 시도` 버튼을 표시한다.
> - **인증 이후 화면 유지**: 한 번 관리자 세션이 확인되어 보호 화면이 열린 뒤에는, 백그라운드 `session.get` 재조회가 실패하거나 `{ admin: null }`로 만료되어도 실제 라우트 이동이 확정될 때까지 보호 화면(편집기 포함)을 언마운트하지 않는다.
> - **보호 API `UNAUTHORIZED` 감지**: `AdminFrame`이 마운트된 동안 코어 클라이언트와 `AdminPluginApi`를 포함한 보호 호출이 `UNAUTHORIZED`로 실패하면(`session` 리소스 제외) `session.get`을 무효화해 만료 여부를 즉시 확인한다.
> - **로그아웃 계약**: `설정 > 관리자` 탭의 `로그아웃` 버튼이 `entities/session`의 `signOut(client, queryClient)`를 호출한다. `signOut`은 `session.delete` 성공 뒤 진행 중인 쿼리를 취소하고 세션 캐시를 `{ admin: null }`로 바꾼다. 다른 보호 쿼리 캐시는 보호 화면이 내려간 뒤(활성 옵저버가 없는 시점) 제거해 불필요한 보호 API 재호출을 막는다. `session.delete`가 실패하면 세션 캐시와 보호 캐시를 건드리지 않는다.
> - **복귀 주소 생성**: `signInNextOf`는 `safeNextPath`와 같은 규칙을 공유하며, 결과가 `"/"`이면 `undefined`를 돌려 `next`를 생략한다.
> - **플러그인 페이지 · 도구 · 설정 경로와 맥락**: 플러그인 페이지는 `#/p/$plugin/$page`, 도구 화면은 `#/tools/keys` · `#/tools/templates` · `#/tools/$plugin/$tab`, 설정 화면은 `#/settings/site` · `#/settings/languages` · `#/settings/collections` · `#/settings/admin` · `#/settings/$plugin/$tab` 아래에 마운트된다. `#/tools`와 등록되지 않은 1단 도구 주소(`#/tools/unknown`)는 `#/tools/keys`로, `#/settings`와 등록되지 않은 1단 설정 주소(`#/settings/unknown`)는 `#/settings/site`로 이동한다. 등록되지 않은 2단 플러그인 도구 탭(`#/tools/unknown/tab`)과 설정 탭(`#/settings/unknown/tab`)은 각 화면의 탭 줄을 유지한 채 `페이지를 찾을 수 없어요`를 표시하며, 3단 이상 추가 세그먼트나 잘못된 `%` 인코딩 경로는 루트 안내 화면(`페이지를 찾을 수 없어요`)으로 처리한다. 유효한 경로와 등록되지 않은 경로 모두 `useStatusBarContext({ screen: "other" })`를 설정해 직전 화면(예: 편집기)의 맥락이 남지 않게 한다. 템플릿 편집기(`#/tools/templates/new`, 인코딩된 `%6Eew` 포함, `#/tools/templates/$id`)와 설정 화면(`#/settings/$tab`)은 저장하지 않은 변경 이탈 보호(`useUnsavedRouteGuard`)를 공유한다.

---

## 1. 화면 흐름 (`[story]`)

### 핵심 요구사항

<details>
<summary><strong><code>ADM-APP-1</code></strong> <code>[story]</code> 세션을 확인하기 전에는 보호 화면과 보호 API를 열지 않고, 인증이 확인되면 요청한 화면을 연다</summary>

- **전제**: `session.get` 응답이 보류된 상태에서 보호 화면(`#/media`)으로 진입한다
- **행동**: `session.get`이 보류된 동안 호출 내역을 확인한 뒤 관리자 세션 응답을 완료한다
- **결과**:
  - `ADM-APP-1.1` `session.get`이 끝나기 전에는 사이드바와 화면 본문이 표시되지 않고 `session.get` 외의 어떤 API도 호출되지 않는다
  - `ADM-APP-1.2` `session.get`이 관리자 세션을 돌려주면 사이드바와 미디어 화면이 열린다

</details>

<details>
<summary><strong><code>ADM-APP-2</code></strong> <code>[story]</code> 미인증 상태로 보호 화면에 들어가면 현재 경로를 next에 담아 로그인 화면으로 이동하고, 로그인 뒤 원래 화면으로 돌아온다</summary>

- **전제**: 로그아웃 상태(`session.get`이 `{ admin: null }` 반환)에서 존재하는 폴더 쿼리가 붙은 미디어 화면(`#/media?folder=<존재하는 폴더 id>`)으로 진입한다
- **행동**: 로그인 화면으로 이동한 것을 확인한 뒤 유효한 이메일과 비밀번호로 로그인한다
- **결과**:
  - `ADM-APP-2.1` `session.get` 외 보호 API를 호출하지 않고 `#/sign-in`으로 이동하며 복귀 주소 `next`에 원래 경로와 폴더 쿼리가 담긴다
  - `ADM-APP-2.2` 로그인에 성공하면 원래 요청한 미디어 폴더 화면이 그대로 열린다

</details>

<details>
<summary><strong><code>ADM-APP-11</code></strong> <code>[story]</code> 사이드바의 플러그인 페이지를 누르면 해당 화면이 열리고 사이드바 항목이 활성화된다</summary>

- **전제**: 인증된 앱에 사이드바 페이지 `받은함`(`inbox:list`, `useBadge`로 `3` 반환)을 가진 첫 번째 플러그인, `통계`(`analytics:overview`, `useBadge`로 `0` 반환)를 가진 두 번째 플러그인, 그리고 `screen === "editor"`일 때만 보이는 상태 줄 항목이 순서대로 등록되어 있다
- **행동**: 글 편집 화면에서 사이드바의 `받은함` 항목을 클릭한다
- **결과**:
  - `ADM-APP-11.1` 사이드바에 `받은함` 항목이 `통계` 항목보다 앞에 표시된다
  - `ADM-APP-11.2` `받은함`에는 배지 `3`이 표시되고 `0`을 반환한 `통계`에는 배지가 표시되지 않는다
  - `ADM-APP-11.3` 주소가 `/p/inbox/list`로 바뀐다
  - `ADM-APP-11.4` `받은함` 페이지 본문이 표시된다
  - `ADM-APP-11.5` 사이드바에서 `받은함` 항목만 활성 상태(`aria-current="page"`)가 된다
  - `ADM-APP-11.6` 편집기 전용 상태 줄 단추가 숨겨진다

</details>

<details>
<summary><strong><code>ADM-APP-32</code></strong> <code>[story]</code> 설정 컬렉션 탭에서 새 컬렉션을 추가하면 사이드바 컬렉션 목록에 즉시 나타난다</summary>

- **전제**: 인증된 개발 서버(`dev: true`) 앱에서 `#/settings/collections` 화면이 열려 있다
- **행동**: 키 `"notes"`, 이름 `"메모"` 컬렉션을 추가한다
- **결과**:
  - `ADM-APP-32.1` 사이드바 메뉴에 `메모` 항목이 표시된다

</details>

<details>
<summary><strong><code>ADM-APP-34</code></strong> <code>[story]</code> 설정 컬렉션 탭에서 컬렉션을 삭제하면 사이드바 컬렉션 목록에서 즉시 사라진다</summary>

- **전제**: 참조되지 않는 `notes`(`메모`) 컬렉션이 있는 인증된 개발 서버(`dev: true`) 앱에서 `#/settings/collections` 화면이 열려 있다
- **행동**: `메모` 컬렉션을 선택하고 삭제 확인 대화창에서 승인한다
- **결과**:
  - `ADM-APP-34.1` 사이드바 메뉴에서 `메모` 항목이 사라진다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ADM-APP-3</code></strong> <code>[story]</code> 초기 세션 확인 조회가 실패하면 로그인 화면으로 보내지 않고 오류 안내와 다시 시도 버튼을 보여 주며, 재시도 성공 시 원래 화면을 연다</summary>

- **전제**: 첫 `session.get` 요청이 서버 오류로 실패하는 상태에서 보호 화면(`#/trash`)으로 진입한다
- **행동**: 오류 화면을 확인한 뒤 `session.get`이 정상 세션을 돌려주도록 바꾸고 `다시 시도` 버튼을 클릭한다
- **결과**:
  - `ADM-APP-3.1` 로그인 화면으로 이동하지 않고 `AuthShell` 안에 오류 안내와 `다시 시도` 버튼이 표시된다
  - `ADM-APP-3.2` `다시 시도`를 누르면 `session.get`을 다시 조회해 휴지통 화면을 연다

</details>

<details>
<summary><strong><code>ADM-APP-4</code></strong> <code>[story]</code> 편집기에 저장하지 않은 변경이 있는 상태에서 세션이 만료되어 이탈 확인 창을 취소하면 작업을 유지하고, 이후 다른 화면으로 이동하려 할 때 로그인으로 간다</summary>

- **전제**: 인증된 상태로 글 편집기를 열어 제목을 수정해 저장하지 않은 변경이 있다
- **행동**: `session.get`이 `{ admin: null }`을 돌려주도록 바뀐 뒤 세션을 재조회해 이탈 확인 창이 뜨면 취소를 누르고, 한 번 더 세션을 재조회한 뒤 사이드바에서 다른 화면을 클릭해 이탈 확인 창에서 나가기를 누른다
- **결과**:
  - `ADM-APP-4.1` 편집기를 언마운트하지 않고 이탈 확인 창이 열린다
  - `ADM-APP-4.2` 취소를 누르면 편집기와 수정한 제목이 그대로 유지되고, 이후 `session.get`이 다시 `{ admin: null }`을 돌려줘도 확인 창이 다시 뜨지 않는다
  - `ADM-APP-4.3` 취소 뒤 사이드바의 다른 화면으로 이동하려 하면 확인 창을 거쳐 로그인 화면으로 이동한다

</details>

<details>
<summary><strong><code>ADM-APP-5</code></strong> <code>[story]</code> 편집기에 저장하지 않은 변경이 있는 상태에서 세션이 만료되어 이탈 확인 창에서 나가기를 누르면 현재 글 경로를 담아 로그인 화면으로 이동한다</summary>

- **전제**: 인증된 상태로 글 편집기를 열어 제목을 수정해 저장하지 않은 변경이 있다
- **행동**: `session.get`이 `{ admin: null }`을 돌려주도록 바뀐 뒤 세션이 재조회되어 열린 이탈 확인 창에서 나가기를 누른다
- **결과**:
  - `ADM-APP-5.1` 현재 글 경로를 `next`에 담아 로그인 화면으로 이동한다

</details>

<details>
<summary><strong><code>ADM-APP-6</code></strong> <code>[story]</code> 인증된 화면에서 보호 API가 UNAUTHORIZED로 실패하면 세션을 다시 확인하고, 만료되었으면 로그인 화면으로 이동한다</summary>

- **전제**: 인증된 상태로 보호 화면(`#/trash`)을 열어 두고, 서버 세션이 만료되어 보호 API가 `UNAUTHORIZED`를 돌려주고 이후 `session.get`은 `{ admin: null }`을 돌려준다
- **행동**: 보호 API를 호출하는 동작을 실행한다
- **결과**:
  - `ADM-APP-6.1` 보호 API의 `UNAUTHORIZED` 실패를 감지해 `session.get`을 다시 조회한다
  - `ADM-APP-6.2` 만료된 세션을 확인해 현재 경로를 `next`에 담아 로그인 화면으로 이동한다

</details>

<details>
<summary><strong><code>ADM-APP-7</code></strong> <code>[story]</code> 이미 인증되어 작업 중인 화면에서 백그라운드 세션 재조회가 실패해도 작업 화면을 닫지 않는다</summary>

- **전제**: 인증된 상태로 글 편집기를 열어 제목을 수정해 둔 상태다
- **행동**: `session.get`이 일시적 오류로 실패하도록 바꾸고 백그라운드 재조회를 실행한다
- **결과**:
  - `ADM-APP-7.1` 오류 화면으로 덮이거나 로그인 화면으로 이동하지 않고 편집기와 수정한 제목이 그대로 유지된다

</details>

<details>
<summary><strong><code>ADM-APP-8</code></strong> <code>[story]</code> 로그아웃에 성공하면 보호 화면을 닫고 세션과 보호 데이터 캐시를 비운 뒤 로그인 화면으로 이동한다</summary>

- **전제**: 인증된 상태로 보호 화면(`#/c/posts`)을 열어 목록·설정 등 보호 쿼리가 캐시에 채워져 있다
- **행동**: `signOut`을 실행한다
- **결과**:
  - `ADM-APP-8.1` `session.delete`가 호출된다
  - `ADM-APP-8.2` 로그인 화면으로 이동해 로그인 폼이 표시되고 보호 화면으로 되돌아가지 않는다
  - `ADM-APP-8.3` 세션 캐시는 `{ admin: null }`이 되고 다른 보호 쿼리 캐시는 비워지며, 로그아웃 이후 보호 API를 다시 호출하지 않는다

</details>

<details>
<summary><strong><code>ADM-APP-9</code></strong> <code>[story]</code> 로그아웃 요청이 실패하면 세션과 보호 데이터 캐시를 유지하고 현재 화면에 머문다</summary>

- **전제**: 인증된 상태로 보호 화면(`#/c/posts`)이 열려 있고 `session.delete`가 오류로 실패한다
- **행동**: `signOut`을 실행한다
- **결과**:
  - `ADM-APP-9.1` 세션 캐시와 보호 쿼리 캐시가 유지되고 로그인 화면으로 이동하지 않는다

</details>

<details>
<summary><strong><code>ADM-APP-12</code></strong> <code>[story]</code> 없는 플러그인 주소로 들어가면 안내 화면을 보여 주고 이전 화면의 상태 줄 도구를 숨긴다</summary>

- **전제**: 인증된 앱에 편집기 전용 상태 줄 항목이 등록되어 있고 글 편집 화면이 열려 있다
- **행동**: 등록되지 않은 플러그인 경로(`#/p/unknown/missing`)로 이동한다
- **결과**:
  - `ADM-APP-12.1` 사이드바를 포함한 앱 틀이 유지된다
  - `ADM-APP-12.2` 본문에 안내 문구(`페이지를 찾을 수 없어요`)가 표시된다
  - `ADM-APP-12.3` 편집기 전용 상태 줄 단추가 숨겨진다

</details>

<details>
<summary><strong><code>ADM-APP-13</code></strong> <code>[story]</code> 플러그인 페이지의 배지나 본문에서 오류가 나도 다른 메뉴는 유지되고 다시 시도로 복구된다</summary>

- **전제**: 인증된 앱에 `useBadge`에서 오류를 던지고 본문도 첫 렌더에서 오류를 던지다 복구 플래그가 켜지면 정상 내용을 그리는 플러그인 페이지(`broken:view`)가 등록되어 있다
- **행동**: 사이드바에서 해당 플러그인 항목을 클릭해 오류 안내를 확인한 뒤 복구 플래그를 켜고 `다시 시도` 단추를 클릭한다
- **결과**:
  - `ADM-APP-13.1` 사이드바에 배지 없이 해당 항목이 표시된다
  - `ADM-APP-13.2` 사이드바의 다른 메뉴들이 정상 유지된다
  - `ADM-APP-13.3` 페이지 본문 영역에 오류 안내(`화면을 열지 못했어요`)가 표시된다
  - `ADM-APP-13.4` `다시 시도`를 누르면 페이지의 정상 본문이 표시된다

</details>

<details>
<summary><strong><code>ADM-APP-14</code></strong> <code>[story]</code> 플러그인 화면을 쓰다 로그인이 만료되면 로그인 화면으로 이동한다</summary>

- **전제**: 인증된 상태로 `inbox:list` 플러그인 페이지를 열어 두고, 서버 세션이 만료되어 `inbox.list`가 `UNAUTHORIZED`를 돌려주고 이후 `session.get`은 `{ admin: null }`을 돌려준다
- **행동**: 플러그인 페이지에서 `api.resource("inbox").list()` 호출을 실행한다
- **결과**:
  - `ADM-APP-14.1` `session.get`을 다시 조회한다
  - `ADM-APP-14.2` 현재 플러그인 페이지 경로(`/p/inbox/list`)를 `next`에 담아 로그인 화면으로 이동한다

</details>

<details>
<summary><strong><code>ADM-APP-15</code></strong> <code>[story]</code> 오류가 난 플러그인 페이지에서 같은 플러그인의 다른 페이지로 옮기면 새 페이지가 정상 표시된다</summary>

- **전제**: 인증된 앱에 같은 `broken` 플러그인의 오류 페이지(`broken:view`)와 정상 페이지(`broken:ok`)가 등록되어 있고 `broken:view` 페이지가 열려 오류 안내가 표시된 상태다
- **행동**: 사이드바에서 `broken:ok` 항목을 클릭한다
- **결과**:
  - `ADM-APP-15.1` 이전 오류 안내(`화면을 열지 못했어요`)가 사라진다
  - `ADM-APP-15.2` `broken:ok`의 정상 본문이 표시된다

</details>

<details>
<summary><strong><code>ADM-APP-16</code></strong> <code>[story]</code> 오류가 난 플러그인 페이지에서 같은 페이지 ID를 쓰는 다른 플러그인으로 옮기면 새 페이지가 정상 표시된다</summary>

- **전제**: 인증된 앱에 오류 페이지(`broken:view`)와 같은 페이지 `id`를 쓰는 다른 플러그인의 정상 페이지(`other:view`)가 등록되어 있고 `broken:view` 페이지가 열려 오류 안내가 표시된 상태다
- **행동**: 사이드바에서 `other:view` 항목을 클릭한다
- **결과**:
  - `ADM-APP-16.1` 이전 오류 안내(`화면을 열지 못했어요`)가 사라진다
  - `ADM-APP-16.2` `other:view`의 정상 본문이 표시된다

</details>

<details>
<summary><strong><code>ADM-APP-17</code></strong> <code>[story]</code> 도구 화면의 플러그인 도구 탭을 누르면 해당 주소로 이동하고 사이드바 도구 메뉴가 활성 상태로 유지된다</summary>

- **전제**: 인증된 앱에 `transfer:data` 도구 탭 플러그인이 등록되어 있고 도구 화면(`#/tools/keys`)이 열려 있다
- **행동**: 도구 탭 줄에서 `데이터` 탭을 클릭한다
- **결과**:
  - `ADM-APP-17.1` 주소가 `/tools/transfer/data`로 바뀐다
  - `ADM-APP-17.2` `데이터` 플러그인 탭의 본문이 표시된다
  - `ADM-APP-17.3` 사이드바에서 `도구` 메뉴가 활성 상태(`aria-current="page"`)를 유지한다

</details>

<details>
<summary><strong><code>ADM-APP-18</code></strong> <code>[story]</code> 오류가 난 플러그인 도구 탭에서 다른 플러그인 도구 탭으로 옮기면 새 탭이 정상 표시된다</summary>

- **전제**: 인증된 앱에 오류를 던지는 도구 탭(`broken:tab`)과 정상 도구 탭(`other:tab`)이 등록되어 있고 `#/tools/broken/tab`이 열려 오류 안내가 표시된 상태다
- **행동**: 도구 탭 줄에서 `other:tab` 탭을 클릭한다
- **결과**:
  - `ADM-APP-18.1` 이전 오류 안내(`화면을 열지 못했어요`)가 사라진다
  - `ADM-APP-18.2` `other:tab`의 정상 본문이 표시된다

</details>

<details>
<summary><strong><code>ADM-APP-19</code></strong> <code>[story]</code> 플러그인 도구 탭에서 로그인이 만료되면 현재 도구 탭 주소를 담아 로그인 화면으로 이동한다</summary>

- **전제**: 인증된 상태로 `#/tools/transfer/data` 플러그인 도구 탭이 열려 있고, 서버 세션이 만료되어 `data.export` 호출이 `UNAUTHORIZED`를 돌려주고 이후 `session.get`은 `{ admin: null }`을 돌려준다
- **행동**: 플러그인 도구 탭에서 `api.resource("data").export({})` 호출을 실행한다
- **결과**:
  - `ADM-APP-19.1` `session.get`을 다시 조회한다
  - `ADM-APP-19.2` 현재 경로(`/tools/transfer/data`)를 `next`에 담아 로그인 화면으로 이동한다

</details>

<details>
<summary><strong><code>ADM-APP-20</code></strong> <code>[story]</code> 도구 화면의 템플릿 목록에서 기존 템플릿 편집 화면을 연다</summary>

- **전제**: 인증된 앱에 기존 템플릿(`공지 틀`)이 있고 `#/tools/templates` 화면이 열려 있다
- **행동**: `공지 틀` 행의 `…` 메뉴에서 `편집`을 클릭한다
- **결과**:
  - `ADM-APP-20.1` 주소가 `/tools/templates/<템플릿 id>`로 바뀐다
  - `ADM-APP-20.2` `공지 틀` 템플릿 편집 화면이 표시된다

</details>

<details>
<summary><strong><code>ADM-APP-21</code></strong> <code>[story]</code> 도구 기본 주소나 알 수 없는 1단 도구 주소로 들어가면 API 키 탭으로 이동한다</summary>

- **전제**: 인증된 앱이 준비되어 있다
- **행동**: `#/tools/unknown` 주소로 진입한다
- **결과**:
  - `ADM-APP-21.1` 주소가 `/tools/keys`로 바뀐다
  - `ADM-APP-21.2` `API 키` 탭이 활성 상태로 표시된다

</details>

<details>
<summary><strong><code>ADM-APP-22</code></strong> <code>[story]</code> 없는 플러그인 도구 탭으로 이동하면 도구 탭 줄을 유지한 채 안내 문구를 보여 주고 편집기 상태 줄 도구를 숨긴다</summary>

- **전제**: 인증된 앱에 편집기 전용 상태 줄 항목이 등록되어 있고 글 편집 화면이 열려 있다
- **행동**: 등록되지 않은 플러그인 도구 탭 경로(`#/tools/missing/tab`)로 이동한다
- **결과**:
  - `ADM-APP-22.1` 도구 화면의 상단 탭 줄(`API 키` · `템플릿`)이 유지된다
  - `ADM-APP-22.2` 본문에 `페이지를 찾을 수 없어요` 안내가 표시된다
  - `ADM-APP-22.3` 편집기 전용 상태 줄 단추가 숨겨진다

</details>

<details>
<summary><strong><code>ADM-APP-23</code></strong> <code>[story]</code> 템플릿 편집 화면에서 저장하지 않은 변경이 있을 때 사이드바로 다른 화면에 가려 하면 확인 창이 뜬다</summary>

- **전제**: 인증된 앱에서 기존 템플릿(`공지 틀`) 편집 화면(`#/tools/templates/<id>`)을 열어 이름을 수정해 저장하지 않은 상태다
- **행동**: 사이드바에서 `미디어` 항목을 클릭한다
- **결과**:
  - `ADM-APP-23.1` 나가기 확인 대화창이 표시된다
  - `ADM-APP-23.2` 주소가 `/tools/templates/<id>`에 그대로 머문다

</details>

<details>
<summary><strong><code>ADM-APP-24</code></strong> <code>[story]</code> 설정 기본 주소나 알 수 없는 1단 설정 주소로 들어가면 사이트 탭으로 이동하고 사이드바에는 화면 모드 전환이 없다</summary>

- **전제**: 인증된 앱이 준비되어 있다
- **행동**: `#/settings`로 진입한 뒤 `#/settings/unknown` 주소로 이동한다
- **결과**:
  - `ADM-APP-24.1` `#/settings` 진입 시 `/settings/site`로 이동한다
  - `ADM-APP-24.2` `#/settings/unknown` 이동 시 `/settings/site`로 이동하고 `사이트` 탭이 활성 상태로 표시된다
  - `ADM-APP-24.3` 사이드바 하단에 임시 화면 모드 전환 컨트롤이 표시되지 않는다

</details>

<details>
<summary><strong><code>ADM-APP-25</code></strong> <code>[story]</code> 설정 화면의 플러그인 설정 탭을 누르면 해당 주소로 이동하고 사이드바 설정 메뉴가 활성 상태로 유지된다</summary>

- **전제**: 인증된 앱에 `search:index` 설정 탭 플러그인이 등록되어 있고 설정 화면(`#/settings/site`)이 열려 있다
- **행동**: 설정 탭 줄에서 `검색` 탭을 클릭한다
- **결과**:
  - `ADM-APP-25.1` 주소가 `/settings/search/index`로 바뀐다
  - `ADM-APP-25.2` `검색` 플러그인 탭의 본문이 표시된다
  - `ADM-APP-25.3` 사이드바에서 `설정` 메뉴가 활성 상태(`aria-current="page"`)를 유지한다

</details>

<details>
<summary><strong><code>ADM-APP-26</code></strong> <code>[story]</code> 오류가 난 플러그인 설정 탭에서 콜론 키가 겹치는 다른 플러그인 설정 탭으로 옮기면 새 탭이 정상 표시된다</summary>

- **전제**: 인증된 앱에 오류를 던지는 설정 탭(`a:b`의 `c`)과 정상 설정 탭(`a`의 `b:c`)이 등록되어 있고 `#/settings/a%3Ab/c`가 열려 오류 안내가 표시된 상태다
- **행동**: 설정 탭 줄에서 `a`의 `b:c` 탭을 클릭한다
- **결과**:
  - `ADM-APP-26.1` 이전 오류 안내(`화면을 열지 못했어요`)가 사라진다
  - `ADM-APP-26.2` `a`의 `b:c` 탭의 정상 본문이 표시된다

</details>

<details>
<summary><strong><code>ADM-APP-27</code></strong> <code>[story]</code> 없는 플러그인 설정 탭으로 이동하면 설정 탭 줄을 유지한 채 안내 문구를 보여 주고 편집기 상태 줄 도구를 숨긴다</summary>

- **전제**: 인증된 앱에 편집기 전용 상태 줄 항목이 등록되어 있고 글 편집 화면이 열려 있다
- **행동**: 등록되지 않은 플러그인 설정 탭 경로(`#/settings/missing/tab`)로 이동한다
- **결과**:
  - `ADM-APP-27.1` 설정 화면의 상단 탭 줄(`사이트` · `언어` · `컬렉션` · `관리자`)이 유지된다
  - `ADM-APP-27.2` 본문에 `페이지를 찾을 수 없어요` 안내가 표시된다
  - `ADM-APP-27.3` 편집기 전용 상태 줄 단추가 숨겨진다

</details>

<details>
<summary><strong><code>ADM-APP-30</code></strong> <code>[story]</code> 3단 이상 설정 주소나 잘못 인코딩된 설정 주소로 들어가면 크래시 없이 페이지를 찾을 수 없어요 안내를 표시한다</summary>

- **전제**: 인증된 앱에 `search:index` 설정 탭 플러그인이 등록되어 있다
- **행동**: `#/settings/search/index/extra`로 이동한 뒤 `#/settings/%E0%A4%A/tab`으로 이동한다
- **결과**:
  - `ADM-APP-30.1` 3단 추가 세그먼트 경로에서 `페이지를 찾을 수 없어요` 안내가 표시된다
  - `ADM-APP-30.2` 잘못 인코딩된 경로에서도 크래시 없이 `페이지를 찾을 수 없어요` 안내가 표시된다

</details>

<details>
<summary><strong><code>ADM-APP-31</code></strong> <code>[story]</code> 설정 사이트 탭에서 사이트 이름을 저장하면 사이드바의 사이트 이름도 함께 바뀐다</summary>

- **전제**: 사이트 이름이 `"Monti 블로그"`인 인증된 개발 서버(`dev: true`) 앱에서 `#/settings/site` 화면이 열려 있다
- **행동**: 사이트 이름을 `"Monti 저널"`로 수정하고 `저장` 버튼을 클릭한다
- **결과**:
  - `ADM-APP-31.1` 사이드바 상단에 표시된 사이트 이름이 `"Monti 저널"`로 바뀐다

</details>

<details>
<summary><strong><code>ADM-APP-33</code></strong> <code>[story]</code> 스키마 변경 응답이 보류 중인 상태에서 로그아웃하면 늦은 쓰기 응답이 보호 캐시를 되살리거나 저장 완료 토스트를 띄우지 않는다</summary>

- **전제**: `schema.update` 응답이 보류되는 인증된 개발 서버(`dev: true`) 앱에서 `#/settings/collections` 화면이 열려 있다
- **행동**: 새 컬렉션 `"notes"` 추가를 제출한 뒤 응답이 보류 중인 동안 `관리자` 탭에서 `로그아웃`을 누르고 로그인 화면 도착 뒤 보류 중이던 `schema.update` 응답을 완료한다
- **결과**:
  - `ADM-APP-33.1` 보호 쿼리 캐시(세션 제외)가 비어 있는 상태를 유지한다
  - `ADM-APP-33.2` 저장 완료 토스트가 표시되지 않는다
  - `ADM-APP-33.3` 로그아웃 이후 추가 보호 API가 호출되지 않는다

</details>

<details>
<summary><strong><code>ADM-APP-35</code></strong> <code>[story]</code> 스키마 변경 응답이 보류 중인 상태에서 세션이 만료되면 늦은 쓰기 응답이 보호 캐시를 되살리거나 저장 완료 토스트를 띄우지 않는다</summary>

- **전제**: `schema.update` 응답이 보류되는 인증된 개발 서버(`dev: true`) 앱에서 `#/settings/collections` 화면이 열려 있고 이후 `session.get`이 `{ admin: null }`을 돌려준다
- **행동**: 새 컬렉션 `"notes"` 추가를 제출한 뒤 세션 쿼리를 다시 조회해 로그인 화면으로 이동한 다음 보류 중이던 `schema.update` 응답을 완료한다
- **결과**:
  - `ADM-APP-35.1` 보호 쿼리 캐시(세션 제외)가 비어 있는 상태를 유지한다
  - `ADM-APP-35.2` 저장 완료 토스트가 표시되지 않는다
  - `ADM-APP-35.3` 세션 만료 이동 이후 추가 보호 API가 호출되지 않는다

</details>

<details>
<summary><strong><code>ADM-APP-28</code></strong> <code>[story]</code> 설정 화면의 관리자 탭에서 로그아웃을 누르면 진행 중인 보호 조회가 늦게 돌아와도 로그인 화면으로 이동하고 보호 캐시가 비워진다</summary>

- **전제**: 인증된 앱에서 `#/settings/admin` 화면이 열려 있고 보호 쿼리 캐시에 사이트 설정과 스키마가 채워져 있으며, 진행 중인 `config.get` 재조회가 응답 보류 상태다
- **행동**: `로그아웃` 버튼을 클릭한 뒤 보류 중이던 `config.get` 응답을 완료한다
- **결과**:
  - `ADM-APP-28.1` 주소가 `/sign-in`으로 이동한다
  - `ADM-APP-28.2` 세션 캐시가 `{ admin: null }`이 된다
  - `ADM-APP-28.3` 보류 중이던 보호 조회가 끝나도 보호 쿼리 캐시가 비어 있다
  - `ADM-APP-28.4` 로그아웃 이후 추가 보호 API가 호출되지 않는다

</details>

<details>
<summary><strong><code>ADM-APP-29</code></strong> <code>[story]</code> 사이트 탭에서 저장하지 않은 사이트 이름 변경이 있을 때 사이드바로 다른 화면에 가려 하면 확인 창이 뜬다</summary>

- **전제**: 인증된 개발 서버(`dev: true`) 앱에서 `#/settings/site` 화면을 열어 사이트 이름을 수정해 저장하지 않은 상태다
- **행동**: 사이드바에서 `미디어` 항목을 클릭한다
- **결과**:
  - `ADM-APP-29.1` 나가기 확인 대화창이 표시된다
  - `ADM-APP-29.2` 주소가 `/settings/site`에 그대로 머문다

</details>

---

## 2. 순수 계산 규칙 (`[unit]`)

### 핵심 요구사항

<details>
<summary><strong><code>ADM-APP-10</code></strong> <code>[unit]</code> 로그인 화면으로 보낼 복귀 경로를 정규화해 기본 경로나 안전하지 않은 경로·로그인 경로는 생략하고 나머지는 유지한다</summary>

- **전제**: 쿼리가 포함된 보호 경로(`"/media?folder=f1"`, `"/c/posts?q=../a"`), 기본 경로(`"/"`, `""`), 로그인·우회 경로(`"/sign-in"`, `"/sign-in?next=/media"`, `"/Sign-In/"`, `"/c/../sign-in"`, `"/c\\..\\sign-in"`)가 있다
- **행동**: 각 경로에 `signInNextOf`를 호출한다
- **결과**:
  - `ADM-APP-10.1` 안전한 보호 경로와 쿼리는 그대로 돌려준다
  - `ADM-APP-10.2` 기본 경로·로그인 경로·우회 경로는 `undefined`를 돌려준다

</details>
