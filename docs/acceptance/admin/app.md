# `app/` (앱 인증 가드 · 세션 수명 · 플러그인 페이지 라우팅) 인수 조건

[`docs/refactor/admin.md`](../../refactor/admin.md) 4~5절, [`docs/acceptance/admin/pages/sign-in.md`](pages/sign-in.md), [`docs/acceptance/admin/entities/plugin.md`](entities/plugin.md), [`docs/acceptance/http/handler.md`](../http/handler.md), [`docs/acceptance/admin/README.md`](README.md)를 바탕으로 정한 `AdminFrame` 세션 가드, 로그아웃 캐시 정리, 플러그인 페이지 라우팅의 인수 조건이다.

| 영역 | 하는 일 | 주요 경계 · 거절 |
|---|---|---|
| 초기 진입 가드 | 보호 화면(`AdminFrame`) 진입 시 `session.get()`을 먼저 확인하고, 관리자 세션이 확인된 뒤에만 사이드바와 화면 본문을 연다. 미인증(`{ admin: null }`)이면 현재 경로와 쿼리를 `next`에 담아 `/sign-in`으로 이동(`replace: true`)한다 | 확인 완료 전 `session.get` 외 어떤 보호 API도 미호출, 초기 `session.get` 오류 시 로그인 화면으로 보내지 않고 `AuthShell` 안에 오류 안내와 `다시 시도` 제공 |
| 세션 만료 · 로그아웃 | 인증된 상태에서 보호 API(플러그인 API 포함)가 `UNAUTHORIZED`로 실패하면 `session.get`을 다시 조회한다. 세션이 `{ admin: null }`로 만료되면 로그인 화면으로 이동하되 편집기의 미저장 변경 이탈 확인 창을 존중한다. 로그아웃(`signOut`)은 `session.delete` 성공 뒤 보호 화면이 내려간 다음 보호 쿼리 캐시를 지운다 | 만료 시 이동이 확정될 때까지 보호 화면 언마운트 금지, 미저장 확인 창 취소 후 중복 재이동 차단 및 다른 화면 이동 시 로그인으로 전환, 백그라운드 `session.get` 재조회 실패 시 작업 화면 유지, `session.delete` 실패 시 캐시·화면 유지, 로그아웃 후 보호 API 재호출 없음 |
| 플러그인 페이지 · 도구 · 설정 라우팅 | 등록된 플러그인의 `pages`를 사이드바의 `미디어` 아래 · `도구` 위에 등록 순서대로 표시하고(`useBadge` 동적 배지 포함) 클릭 시 `/p/$plugin/$page`에서 열며, 사이드바와 휴지통 목록의 컬렉션 항목에 스키마에 저장된 컬렉션 아이콘(`CollectionSchema.icon`)을 표시한다. 도구 화면은 `/tools/keys` · `/tools/templates`와 플러그인 `toolsTabs`(`"/tools/$plugin/$tab"`)를, 설정 화면은 `/settings/site` · `/settings/languages` · `/settings/collections`(`?new=collection`) · `/settings/collections/$collection`(기본 `기본` 보기, `?view=fields`, `?field=...`, `?new=field&in=...`, `?preview=form`) · `/settings/admin`과 플러그인 `settingsTabs`(`"/settings/$plugin/$tab"`)를 탭 줄에 표시하고 템플릿 편집기는 `/tools/templates/new` · `/tools/templates/$id`에 연결한다 | 사이드바 활성 키를 `p:<routeKey>` · `tools` · `settings`로 구분, 사이드바 하단 임시 화면 모드 전환 제거, 사이트 이름 및 컬렉션(아이콘 포함) 서버 저장 성공 시 사이드바 즉시 갱신, `/`와 `/c`는 인증 확인 뒤 스키마의 첫 컬렉션(없으면 `/settings/collections`)으로 이동, `/tools`와 알 수 없는 1단 도구 주소는 `/tools/keys`로 이동, `/settings`와 알 수 없는 1단 설정 주소는 `/settings/site`로 이동, `/settings/collections`는 첫 컬렉션(`/settings/collections/$collection`)으로 이동해 `기본` 보기를 표시(없는 컬렉션은 첫 컬렉션으로, 없는 필드·운영 서버 생성 주소는 패널 없이 해당 보기 표시, 잘못된 검색값만 있으면 `기본` 보기를 열고 유효한 `field`·`new=field`·`preview=form`이 함께 있으면 `필드` 보기를 우선), 인코딩된 `/settings/%63ollections/posts` 포함 알 수 없는 플러그인 페이지·도구 탭·설정 탭·3단 이상 추가 세그먼트·잘못 인코딩된 경로는 크래시 없이 안내 문구(`페이지를 찾을 수 없어요`) 표시 및 상태 줄 맥락 `{ screen: "other" }` 초기화, 콜론 키가 겹치는 플러그인 탭 포함 오류 경계 분리 및 초기화, 템플릿 편집기 및 설정 통합 초안 미저장 이탈 보호(설정 화면 밖 이동 및 세션 만료 시, `view`·`field`·`new`·`in`·`preview` 보존), 플러그인 도구 탭 인증 만료 시 현재 경로를 `next`에 담아 로그인 이동, 설정 > 관리자 탭 로그아웃 시 진행 중 보호 조회와 겹쳐도 `/sign-in` 이동 및 보호 캐시 정리·보호 API 재호출 없음 |
| HTTP 서버 연결 · 브라우저 라우팅 · 공유 블록/컴포넌트 (`MontiAdmin`) | 공개 `<MontiAdmin />` 진입점은 별도 주소가 없으면 기본 `/api` 경로의 HTTP 어댑터(`createHttpAdminClient`)와 기본 `PUT` 파일 전송기(`putFile`)로 실제 서버에 연결하고, 기본적으로 `basePath`(기본 `"/admin"`) 아래 브라우저 경로 라우팅(`createAdminBrowserHistory`, 해시 없음)을 사용한다. `baseUrl`·`basePath`·`credentials`·`headers`·`fetch`·`transport`·`plugins`·`blocks`·`marks`·`components`·`editorComponents`를 받아 코어·플러그인 API, 미디어 업로드, 편집기 본문(에디터 뷰 오버라이드 우선)과 `ReadingDoc`(블로그 `components` 상속 · 명시적 오버라이드 우선)을 연결한다(로컬 데모 `MontiAdminDemo`와 카탈로그 스토리는 `createAdminHashHistory`를 명시 주입) | 기본 쿠키 정책 `"same-origin"` 및 기본 경로 `"/admin"` 적용, 지정한 `baseUrl`·`basePath`·`credentials`·`headers`로 코어·플러그인 요청·경로 처리, 지정한 `baseUrl`의 보호 HTTP 요청 `401` 시 해당 주소의 `session` 재조회 후 로그인 이동, `transport` 미지정 시 `putFile`·지정 시 주입 전송기 사용, 동일 연결 설정에서 콜백·`blocks`·`marks`·`components`·`editorComponents` 참조·스키마 변경 시 재인증·화면 초기화·미저장 본문 유실 금지, `baseUrl`·`basePath`·`credentials` 변경 시 이전 세션·라우터 격리, 잘못된 `basePath` 거절, 호스트 `replaceState`/`pushState` 커밋 중 경고 차단, 공개 진입점의 데모 코드 미포함(`.dependency-cruiser.cjs` 강제), 발행본 읽기 전용 보기에서 편집 컨트롤 숨김 |

> **공통 계약**:
> - **보호 API 차단 경계 (`HTTP-HDL-2`)**: 초기 진입에서 `session.get`이 관리자 세션을 돌려주기 전까지는 `FrameShell`·`AdminSidebar`·자식 라우트를 마운트하지 않는다. 확인 중에는 바탕 틀(`AuthShell pending`)만 표시하고, 초기 조회 실패 시에는 `AuthShell` 안에 오류 안내와 `다시 시도` 버튼을 표시한다.
> - **인증 이후 화면 유지**: 한 번 관리자 세션이 확인되어 보호 화면이 열린 뒤에는, 백그라운드 `session.get` 재조회가 실패하거나 `{ admin: null }`로 만료되어도 실제 라우트 이동이 확정될 때까지 보호 화면(편집기 포함)을 언마운트하지 않는다.
> - **보호 API `UNAUTHORIZED` 감지**: `AdminFrame`이 마운트된 동안 코어 클라이언트와 `AdminPluginApi`를 포함한 보호 호출이 `UNAUTHORIZED`로 실패하면(`session` 리소스 제외) `session.get`을 무효화해 만료 여부를 즉시 확인한다.
> - **로그아웃 계약**: `설정 > 관리자` 탭의 `로그아웃` 버튼이 `entities/session`의 `signOut(client, queryClient)`를 호출한다. `signOut`은 `session.delete` 성공 뒤 진행 중인 쿼리를 취소하고 세션 캐시를 `{ admin: null }`로 바꾼다. 다른 보호 쿼리 캐시는 보호 화면이 내려간 뒤(활성 옵저버가 없는 시점) 제거해 불필요한 보호 API 재호출을 막는다. `session.delete`가 실패하면 세션 캐시와 보호 캐시를 건드리지 않는다.
> - **복귀 주소 생성**: `signInNextOf`는 `safeNextPath`와 같은 규칙을 공유하며, 결과가 `"/"`이면 `undefined`를 돌려 `next`를 생략한다.
> - **플러그인 페이지 · 도구 · 설정 경로와 맥락**: 라우터 상대 경로 기준으로 플러그인 페이지는 `/p/$plugin/$page`, 도구 화면은 `/tools/keys` · `/tools/templates` · `/tools/$plugin/$tab`, 설정 화면은 `/settings/site` · `/settings/languages` · `/settings/collections` · `/settings/collections/$collection` · `/settings/admin` · `/settings/$plugin/$tab` 아래에 마운트된다. `/`와 `/c`는 `SessionGuard`의 인증 확인이 끝난 뒤에만 `schema.get`을 조회해 스키마의 첫 번째 컬렉션(`/c/$collection`)으로 이동하며, 스키마에 컬렉션이 하나도 없으면 `/settings/collections`로 이동한다(미인증 상태에서는 `schema.get`을 호출하지 않는다). `/tools`와 등록되지 않은 1단 도구 주소(`/tools/unknown`)는 `/tools/keys`로, `/settings`와 등록되지 않은 1단 설정 주소(`/settings/unknown`)는 `/settings/site`로 이동한다. `/settings/collections`는 첫 번째 컬렉션(`/settings/collections/$collection`)으로 이동하며, 개발 서버의 `?new=collection`이거나 스키마에 컬렉션이 없으면 그대로 표시한다. `collections`는 플러그인 예약 이름이므로 `settings/collections/$collection`은 정적 경로로 매칭되고, 인코딩된 `/settings/%63ollections/posts`처럼 플러그인 경로로 해석되는 주소는 미등록 플러그인 탭(`페이지를 찾을 수 없어요`)으로 처리한다. `collections/$collection`은 쿼리가 없으면 `기본` 보기를 열고, `view=fields`, `field=<path>`, `new=field`(+ `in=<parent>.<branch>`) 검색 파라미터를 받으면 `필드` 보기를 연다(유효한 `field`나 `new=field`가 잘못된 `view`와 섞여 있어도 `필드` 보기가 우선한다). 알 수 없는 컬렉션은 첫 번째 컬렉션(없으면 빈 안내)으로 이동하고, 알 수 없는 `field`나 운영 서버의 `?new=field`는 패널 없이 `필드` 목록을, `field`·`new=field` 없이 잘못된 파라미터만 있거나 운영 서버의 `?new=collection`은 생성/편집 패널 없이 `기본` 보기를 표시한다. `필드` 보기에서 패널을 닫거나 열린 필드를 삭제하면 `?view=fields`를 유지해 `기본` 보기로 튀지 않는다. 등록되지 않은 2단 플러그인 도구 탭(`/tools/unknown/tab`)과 설정 탭(`/settings/unknown/tab`)은 각 화면의 탭 줄을 유지한 채 `페이지를 찾을 수 없어요`를 표시하며, 3단 이상 추가 세그먼트나 잘못된 `%` 인코딩 경로(`/settings/collections/%E0%A4%A` 포함)는 루트 안내 화면(`페이지를 찾을 수 없어요`)으로 처리한다. 유효한 경로와 등록되지 않은 경로 모두 `useStatusBarContext({ screen: "other" })`를 설정해 직전 화면(예: 편집기)의 맥락이 남지 않게 한다. 템플릿 편집기(`/tools/templates/new`, 인코딩된 `%6Eew` 포함, `/tools/templates/$id`)와 설정 화면(`/settings/*` 통합 초안)은 저장하지 않은 변경 이탈 보호(`useUnsavedRouteGuard`)를 공유하며, 설정 통합 초안의 세션 만료 보호 범위(`editorScopeOf`)는 `/settings` 전체를 한 작업 범위로 묶어 설정 밖 경로(`/media` 등)로 옮길 때 보호 API를 더 호출하지 않고 이동 대상 경로를 `next`에 담아 로그인 화면으로 보낸다(설정 안에서 아직 초안에 넣지 않은 `새 컬렉션` · `새 필드` 생성 폼을 떠날 때는 별도 이탈 확인이 동작한다).
> - **실제 HTTP 진입점과 브라우저 경로 라우팅 (`MontiAdmin`)**: 공개 `<MontiAdmin />`은 기본적으로 `createHttpAdminClient({ baseUrl, fetch, credentials, headers })`, `transport ?? putFile`, 그리고 `basePath`(기본 `"/admin"`) 기반의 **브라우저 경로 라우터(`createAdminBrowserHistory`)**를 사용한다(`/admin/c/posts`, `/admin/media`, `/admin/p/ai/agent`, `/admin/sign-in`). `basePath`는 끝 슬래시를 제거하고 `""`·`"/"`는 루트 마운트로 처리하며, 비선행 슬래시·`//`·`\`·`?`·`#`·제어 문자·잘못된 `%` 인코딩·원문 또는 퍼센트 인코딩된 점 세그먼트(`.`/`..`)가 포함되면 생성 시 거절한다. `src/index.ts`와 `src/app/monti-admin.tsx`는 직접·간접 의존을 포함해 `src/fixtures/`·`src/shared/api/memory-client.ts`·`src/app/monti-admin-demo.tsx`에 도달하지 않으며 이를 `.dependency-cruiser.cjs`(`reachable` 규칙)로 강제한다. 로컬 데모(`pnpm --filter @monti-cms/admin dev`)와 카탈로그 스토리는 내부 `MontiAdminDemo`와 `createAdminHashHistory`를 명시적으로 사용해 해시 주소(`#/...`)로 동작한다. 동일한 `baseUrl`·`basePath`·`credentials`에서 `fetch`·`headers`·`transport`·`plugins`의 새 참조로 다시 렌더링되어도 클라이언트·쿼리 캐시·화면을 초기화하지 않고 다음 요청부터 최신 콜백을 사용한다. 반면 `baseUrl`·`basePath`·`credentials`가 바뀌면 새 라우터·클라이언트·쿼리 캐시로 즉시 전환한다.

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
<summary><strong><code>ADM-APP-47</code></strong> <code>[story]</code> 별도 서버 주소 없이 관리자 앱을 열면 기본 API 주소로 세션을 확인하고 글 목록을 연다</summary>

- **전제**: `/api` 경로 요청에 응답하는 커스텀 `fetch`와 인증된 세션·`posts` 스키마·글 목록 응답이 준비되어 있다
- **행동**: `baseUrl`을 지정하지 않고 `fetch`만 넘긴 `<MontiAdmin />`을 `/admin/c/posts`에서 마운트한다
- **결과**:
  - `ADM-APP-47.1` `GET /api/session`이 `credentials: "same-origin"`으로 호출된다
  - `ADM-APP-47.2` `GET /api/entries`가 호출된다
  - `ADM-APP-47.3` 글 목록의 글 제목이 화면에 표시된다

</details>

<details>
<summary><strong><code>ADM-APP-48</code></strong> <code>[story]</code> 관리자 앱에 서버 주소와 쿠키 정책, 헤더, 플러그인을 넘기면 코어와 플러그인 API에 모두 적용된다</summary>

- **전제**: `/cms/api` 경로 요청의 `credentials`와 헤더를 기록해 응답하는 커스텀 `fetch`와, 페이지에서 `api.resource("inbox").list()`를 조회해 결과를 그리는 플러그인이 준비되어 있다
- **행동**: `baseUrl="/cms/api"`, `credentials="include"`, `headers={async () => ({ "X-App": "monti" })}`, `fetch`, `plugins`를 넘긴 `<MontiAdmin />`을 `/admin/p/inbox/list`에서 마운트한다
- **결과**:
  - `ADM-APP-48.1` `GET /cms/api/session`이 `credentials: "include"`와 `x-app: monti` 헤더로 호출된다
  - `ADM-APP-48.2` `GET /cms/api/inbox`가 `credentials: "include"`와 `x-app: monti` 헤더로 호출된다
  - `ADM-APP-48.3` 플러그인 페이지에 서버가 돌려준 항목이 표시된다

</details>

<details>
<summary><strong><code>ADM-APP-50</code></strong> <code>[story]</code> 관리자 앱에서 미디어를 올리면 업로드 주소를 발급받아 기본 파일 전송기로 보낸 뒤 등록한다</summary>

- **전제**: `/api` 요청에 응답하는 커스텀 `fetch`와 `XMLHttpRequest` 호출을 기록하고 완료 시점을 제어하는 가짜 구현이 준비되어 있고, `transport`를 따로 넘기지 않은 `<MontiAdmin />`이 `/admin/media`에서 인증 상태로 열려 있다
- **행동**: 미디어 화면에서 파일 하나를 선택해 업로드하고, XHR 완료 전 `POST /api/media` 호출 여부를 확인한 뒤 XHR을 `204`로 완료시킨다
- **결과**:
  - `ADM-APP-50.1` `POST /api/media/startUpload`가 호출된다
  - `ADM-APP-50.2` XHR 전송이 끝나기 전에는 `POST /api/media`가 호출되지 않는다
  - `ADM-APP-50.3` 기본 전송기(`putFile`)가 발급받은 URL과 헤더로 `XMLHttpRequest` `PUT` 요청을 보낸다
  - `ADM-APP-50.4` XHR 완료 뒤 `POST /api/media`가 발급받은 `key`를 담아 호출된다
  - `ADM-APP-50.5` 등록된 파일이 화면 목록에 표시된다

</details>

<details>
<summary><strong><code>ADM-APP-51</code></strong> <code>[story]</code> 관리자 앱에 파일 전송기를 직접 넘기면 기본 XHR 대신 주입한 전송기로 미디어를 올린다</summary>

- **전제**: `/api` 요청에 응답하는 커스텀 `fetch`, 생성 횟수를 기록하는 `XMLHttpRequest` 가짜 구현, 호출 인자를 기록하는 커스텀 `transport`가 준비되어 있고 `<MontiAdmin fetch={fetch} transport={transport} />`가 `/admin/media`에서 인증 상태로 열려 있다
- **행동**: 미디어 화면에서 파일 하나를 선택해 업로드한다
- **결과**:
  - `ADM-APP-51.1` `XMLHttpRequest`가 생성되지 않는다
  - `ADM-APP-51.2` 주입한 `transport`가 발급받은 티켓과 파일로 호출된다
  - `ADM-APP-51.3` `POST /api/media`가 발급받은 `key`를 담아 호출된다
  - `ADM-APP-51.4` 등록된 파일이 화면 목록에 표시된다

</details>

<details>
<summary><strong><code>ADM-APP-64</code></strong> <code>[story]</code> 공개 <code>MontiAdmin</code>에 <code>blocks</code>·<code>marks</code>·<code>components</code>를 넘기면 편집기 본문과 <code>ReadingDoc</code>이 같은 사이트 컴포넌트를 공유하고 참조·스키마 변경 시 세션과 미저장 본문을 유지한다</summary>

- **전제**: 커스텀 블록(`callout`), 커스텀 마크(`color`), `codeBlock`, `link`가 본문에 담긴 `바뀜` 상태(초안과 발행본이 다름)의 글과 `callout`·`color`·`codeBlock`·`link`를 담은 사이트 `components`, 그리고 `context.draft?.body`가 있을 때 기본 `<ReadingDoc doc={context.draft.body} />`와 명시적 오버라이드를 준 `<ReadingDoc doc={context.draft.body} codeBlock={overrideCode} components={{ link: overrideLink }} />`를 함께 그리는 플러그인 편집기 보기가 준비되어 있고 공개 `<MontiAdmin fetch={fetch} blocks={blocks} marks={marks} components={components} plugins={[readingPlugin]} />`로 그 글을 연다
- **행동**: 초안 편집기에서 `callout` 렌더링을 확인하고 안쪽 본문에 미저장 글을 입력한 뒤, ① 같은 스키마의 새 참조(`components.callout` 표식 갱신)로 다시 렌더링하고, ② 새 커스텀 블록 정의(`noteBox`)와 그 `components.noteBox`를 추가한 `blocks`·`components`로 다시 렌더링한 뒤 `/` 메뉴에서 `noteBox`를 삽입한다. 이어서 플러그인 `ReadingDoc` 보기를 열어 기본 상속과 명시적 오버라이드 우선순위를 확인한다
- **결과**:
  - `ADM-APP-64.1` 초안 편집기 본문에 `callout`이 전달한 사이트 `components.callout` 표식으로 그려진다
  - `ADM-APP-64.2` 새 참조와 `blocks` 스키마 변경으로 다시 렌더링해도 `GET /api/session`이 재호출되지 않고, 방금 입력한 미저장 본문이 유지되며 `callout`이 갱신된 `components.callout` 표식으로 즉시 바뀌고 `/` 메뉴에서 새 `noteBox` 블록을 삽입할 수 있다
  - `ADM-APP-64.3` 기본 `<ReadingDoc>`에서 `callout`·`color`·`codeBlock`은 사이트 `components`를 상속하고 `link`는 관리자 안전 기본(`target="_blank"`)을 유지하며, 명시적 `codeBlock`·`components.link`를 넘긴 `<ReadingDoc>`에서는 명시적 오버라이드가 우선 적용된다

</details>

<details>
<summary><strong><code>ADM-APP-65</code></strong> <code>[story]</code> 공개 <code>MontiAdmin</code>에 <code>editorComponents</code>를 넘기면 편집기 본문은 에디터 뷰로, <code>ReadingDoc</code>은 블로그 컴포넌트로 그리며 참조가 바뀌어도 세션과 미저장 본문을 유지한다</summary>

- **전제**: 커스텀 블록(`callout`)이 본문에 담긴 글, 블로그 `components.callout`, 에디터 전용 `editorComponents.callout`, 그리고 `context.draft?.body`가 있을 때 `<ReadingDoc doc={context.draft.body} />`를 그리는 플러그인 보기가 준비되어 있고 공개 `<MontiAdmin fetch={fetch} blocks={blocks} components={components} editorComponents={editorComponents} plugins={[readingPlugin]} />`로 그 글을 연다
- **행동**: 초안 편집기에서 `editorComponents.callout` 표식을 확인하고 안쪽 본문에 미저장 글을 입력한 뒤, 갱신된 표식의 새 `editorComponents` 참조로 다시 렌더링하고 플러그인 `ReadingDoc` 보기를 연다
- **결과**:
  - `ADM-APP-65.1` 초안 편집기 본문은 블로그 `components.callout` 대신 `editorComponents.callout`으로 그려진다
  - `ADM-APP-65.2` `editorComponents`를 새 참조로 다시 렌더링해도 `GET /api/session`이 재호출되지 않고 미저장 본문이 유지되며 갱신된 `editorComponents.callout` 표식으로 즉시 바뀐다
  - `ADM-APP-65.3` 플러그인 `ReadingDoc` 화면에서는 `editorComponents`가 아니라 블로그 `components.callout`으로 그려진다

</details>

<details>
<summary><strong><code>ADM-APP-66</code></strong> <code>[story]</code> 설정에서 컬렉션 아이콘을 바꿔 저장하면 앱 사이드바의 해당 컬렉션 아이콘이 즉시 갱신된다</summary>

- **전제**: `posts` 컬렉션(`icon` 미지정)이 있는 개발 서버(`dev: true`)로 `<MontiAdminApp />`을 `/settings/collections/posts`에서 열었다
- **행동**: `기본` 보기에서 `posts` 아이콘을 `"book-open"`으로 골라 상단 `저장`으로 저장한다
- **결과**:
  - `ADM-APP-66.1` 저장 직후 사이드바의 `posts` 항목이 `book-open` 아이콘으로 갱신된다

</details>

<details>
<summary><strong><code>ADM-APP-67</code></strong> <code>[story]</code> 휴지통 목록은 각 글이 속한 컬렉션에 설정된 아이콘을 표시한다</summary>

- **전제**: `posts` 컬렉션의 `icon`이 `"book-open"`으로 설정되어 있고 휴지통에 버려진 `posts` 글 1건이 있는 상태로 `<MontiAdminApp />`을 `/trash`에서 열었다
- **행동**: 휴지통 목록을 확인한다
- **결과**:
  - `ADM-APP-67.1` 휴지통 목록의 `posts` 글 행에 `book-open` 아이콘이 표시된다

</details>

<details>
<summary><strong><code>ADM-APP-68</code></strong> <code>[story]</code> 앱 라우터에서 <code>?preview=form</code> 주소로 폼 미리보기를 직접 열고 닫기와 다시 열기가 같은 주소로 왕복한다</summary>

- **전제**: `posts` 컬렉션이 있는 개발 서버(`dev: true`)로 `<MontiAdminApp />`을 `/settings/collections/posts?preview=form`에서 열었다
- **행동**: 열린 `폼 미리보기`를 닫고 다시 `미리보기` 버튼을 클릭한다
- **결과**:
  - `ADM-APP-68.1` 초기 진입에서 `폼 미리보기` 패널이 열려 있다
  - `ADM-APP-68.2` 패널을 닫으면 라우터 주소가 `"/settings/collections/posts?view=fields"`가 된다
  - `ADM-APP-68.3` `미리보기` 버튼을 다시 누르면 라우터 주소가 따옴표 없는 `"/settings/collections/posts?preview=form"`이 되고 `폼 미리보기` 패널이 열린다

</details>

<details>
<summary><strong><code>ADM-APP-69</code></strong> <code>[story]</code> 앱 라우터에서 미제출 새 필드 입력이 남아 있을 때 미리보기를 켜면 주소를 합쳐 입력을 보존하고 기본 보기로 옮길 때는 이탈 확인이 보호한다</summary>

- **전제**: `posts` 컬렉션이 있는 개발 서버(`dev: true`)의 넓은 화면(`1440×900`)으로 `<MontiAdminApp />`을 `/settings/collections/posts?new=field`에서 열어 이름 칸에 `"부제"`를 입력한 상태다
- **행동**: `미리보기` 버튼을 눌러 미리보기를 연 뒤, 상단의 `기본` 보기를 눌러 이탈 확인 대화창에서 `취소`를 고른다
- **결과**:
  - `ADM-APP-69.1` `미리보기` 클릭 시 이탈 확인 없이 라우터 주소가 `"/settings/collections/posts?new=field&preview=form"`이 되고 `폼 미리보기`와 `"부제"` 입력이 함께 유지된다
  - `ADM-APP-69.2` `기본` 보기를 눌러 이탈 확인을 취소하면 주소와 `"부제"` 입력이 그대로 유지된다

</details>

<details>
<summary><strong><code>ADM-APP-71</code></strong> <code>[story]</code> 쿼리 문자열이 붙은 플러그인 페이지로 이동하면 현재 쿼리가 페이지 컴포넌트에 전달된다</summary>

- **전제**: 인증된 앱에 전달받은 `search`를 화면에 표시하는 플러그인 페이지(`/p/demo/board`)가 등록되어 있다
- **행동**: `#/p/demo/board?item=abc&tab=open`으로 진입한 뒤 페이지 안에서 `api.navigate("/p/demo/board?item=xyz")`를 호출한다
- **결과**:
  - `ADM-APP-71.1` 첫 진입 시 페이지 컴포넌트에 `"?item=abc&tab=open"`이 전달되어 표시된다
  - `ADM-APP-71.2` `api.navigate` 호출 뒤 페이지 컴포넌트의 `search`가 `"?item=xyz"`로 갱신된다

</details>

<details>
<summary><strong><code>ADM-APP-74</code></strong> <code>[story]</code> 본문 없는 항목을 상세 패널에서 내가 저장해도 선택을 유지하고 일괄 공개에 포함한다</summary>

- **전제**: 공개 가능한 초안 두 항목을 선택했고 그중 한 항목의 상세 패널을 열어 선택할 때 본 작업본에서 이름을 수정했다
- **행동**: 이름 수정 내용을 저장한 뒤 상세 패널을 닫고 일괄 `공개`를 누른다
- **결과**:
  - `ADM-APP-74.1` 저장 성공 뒤 두 항목의 선택이 유지되고 수정된 이름이 목록에 보인다
  - `ADM-APP-74.2` 수정한 항목에는 저장 응답의 작업본 버전과 선택 때의 발행본 버전을, 다른 항목에는 선택 때 검토한 두 버전을 담아 공개를 요청하고 두 항목 모두 공개된다

</details>

<details>
<summary><strong><code>ADM-APP-77</code></strong> <code>[story]</code> 본문 없는 항목을 상세 패널에서 공개하면 그 항목만 선택에서 빠진다</summary>

- **전제**: 공개 가능한 초안 두 항목을 골랐고 그중 한 항목의 상세 패널에서 이름을 고쳤다
- **행동**: 상세 패널의 `공개하기`를 눌러 자기 저장과 공개를 완료한 뒤 패널을 닫고 일괄 `공개`를 누른다
- **결과**:
  - `ADM-APP-77.1` 직접 공개한 항목만 선택에서 빠지고 다른 항목의 선택은 유지된다
  - `ADM-APP-77.2` 일괄 공개는 다른 항목의 처음 검토한 두 버전으로만 요청하고 공개에 성공한다

</details>

<details>
<summary><strong><code>ADM-APP-78</code></strong> <code>[story]</code> 본문 없는 항목을 상세 패널에서 공개 취소하면 그 항목만 선택에서 빠진다</summary>

- **전제**: 공개된 두 항목을 골랐고 그중 한 항목의 상세 패널을 열었다
- **행동**: 상세 패널의 공개 취소를 확인해 성공한 뒤 패널을 닫고 일괄 공개 취소를 확인한다
- **결과**:
  - `ADM-APP-78.1` 직접 공개 취소한 항목만 선택에서 빠지고 다른 항목의 선택은 유지된다
  - `ADM-APP-78.2` 일괄 공개 취소는 다른 항목의 처음 검토한 두 버전으로만 요청하고 취소에 성공한다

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

<details>
<summary><strong><code>ADM-APP-32</code></strong> <code>[story]</code> 설정 컬렉션 기본 주소로 들어가면 첫 컬렉션의 기본 보기가 열리고 설정 메뉴가 활성 상태가 된다</summary>

- **전제**: 인증된 앱 스키마에 `posts`와 `tags` 컬렉션이 순서대로 있다
- **행동**: 라우터 상대 경로 `/settings/collections`로 진입한다
- **결과**:
  - `ADM-APP-32.1` 주소가 `/settings/collections/posts`로 이동하고 `posts`의 `기본` 보기가 표시된다
  - `ADM-APP-32.2` `컬렉션` 탭과 사이드바의 `설정` 메뉴가 활성 상태(`aria-current="page"`)다

</details>

<details>
<summary><strong><code>ADM-APP-36</code></strong> <code>[story]</code> 조건부 하위 필드 주소로 바로 들어가면 해당 조건부가 자동으로 펼쳐지고 오른쪽 패널이 열린다</summary>

- **전제**: 인증된 앱 스키마에 `posts`(조건부 필드 `hero`의 `영상` 분기 하위 필드 `url` 포함)가 있다
- **행동**: `#/settings/collections/posts?field=hero.%EC%98%81%EC%83%81.url`로 진입한다
- **결과**:
  - `ADM-APP-36.1` `hero` 조건부가 자동으로 펼쳐져 `url` 하위 필드가 목록에 표시된다
  - `ADM-APP-36.2` 오른쪽 상세 패널에 `url` 필드가 열린다

</details>

<details>
<summary><strong><code>ADM-APP-37</code></strong> <code>[story]</code> 없는 컬렉션 주소로 들어가면 첫 번째 컬렉션의 기본 보기로 이동한다</summary>

- **전제**: 인증된 앱 스키마에 `posts`와 `tags`가 순서대로 있다
- **행동**: 라우터 상대 경로 `/settings/collections/missing`으로 진입한다
- **결과**:
  - `ADM-APP-37.1` 주소가 `/settings/collections/posts`로 이동한다
  - `ADM-APP-37.2` `posts`의 `기본` 보기가 표시된다

</details>

<details>
<summary><strong><code>ADM-APP-41</code></strong> <code>[story]</code> 없는 필드 쿼리로 들어가면 패널 없이 컬렉션 필드 목록을 연다</summary>

- **전제**: 인증된 앱 스키마에 `posts`가 있다
- **행동**: `#/settings/collections/posts?field=missing`으로 진입한다
- **결과**:
  - `ADM-APP-41.1` 오른쪽 상세 패널 없이 `posts` 필드 목록이 표시된다

</details>

<details>
<summary><strong><code>ADM-APP-46</code></strong> <code>[story]</code> 잘못된 컬렉션 검색값은 기본 보기로 열고 유효한 필드·생성 쿼리는 필드 보기를 우선하며 패널을 닫아도 필드 보기를 유지한다</summary>

- **전제**: 인증된 개발 서버(`dev: true`) 앱 스키마에 `posts`(필드 `title` 포함)가 있다
- **행동**: 라우터 상대 경로 ① `/settings/collections/posts?view=invalid&new=unknown`, ② `/settings/collections/posts?view=invalid&field=title`, ③ `/settings/collections/posts?view=invalid&new=field`를 차례로 연 뒤, ③에서 열린 `새 필드` 패널의 닫기 버튼을 클릭한다
- **결과**:
  - `ADM-APP-46.1` 첫 주소에서는 오른쪽 상세 패널과 오류 없이 `posts`의 `기본` 보기가 표시된다
  - `ADM-APP-46.2` 두 번째 주소에서는 `field`가 우선해 `필드` 보기와 `title` 상세 패널이 열린다
  - `ADM-APP-46.3` 세 번째 주소에서는 `new=field`가 우선해 `필드` 보기와 `새 필드` 패널이 열리고, 패널을 닫으면 주소가 `/settings/collections/posts?view=fields`가 되며 `필드` 보기가 유지된다

</details>

<details>
<summary><strong><code>ADM-APP-42</code></strong> <code>[story]</code> 운영 서버에서 컬렉션 생성 주소로 직접 들어가도 생성 폼을 열지 않고 읽기 전용 기본 보기를 표시한다</summary>

- **전제**: 인증된 운영 서버(`dev: false`) 앱 스키마에 `posts`가 있다
- **행동**: 라우터 상대 경로 `/settings/collections?new=collection`으로 진입한다
- **결과**:
  - `ADM-APP-42.1` 새 컬렉션 생성 폼이 열리지 않는다
  - `ADM-APP-42.2` `posts`의 `기본` 보기가 읽기 전용으로 표시된다

</details>

<details>
<summary><strong><code>ADM-APP-45</code></strong> <code>[story]</code> 운영 서버에서 새 필드 생성 주소로 직접 들어가도 생성 패널을 열지 않고 읽기 전용 목록을 표시한다</summary>

- **전제**: 인증된 운영 서버(`dev: false`) 앱 스키마에 `posts`가 있다
- **행동**: `#/settings/collections/posts?new=field`로 진입한다
- **결과**:
  - `ADM-APP-45.1` `새 필드` 패널이 열리지 않는다
  - `ADM-APP-45.2` `posts` 필드 목록이 읽기 전용으로 표시된다

</details>

<details>
<summary><strong><code>ADM-APP-43</code></strong> <code>[story]</code> 인코딩된 예약 컬렉션 주소로 들어가면 크래시 없이 페이지를 찾을 수 없어요 안내를 표시한다</summary>

- **전제**: 인증된 앱 스키마에 `posts`가 있다
- **행동**: `#/settings/%63ollections/posts`로 진입한다
- **결과**:
  - `ADM-APP-43.1` 설정 탭 줄을 유지한 채 `페이지를 찾을 수 없어요` 안내가 표시된다

</details>

<details>
<summary><strong><code>ADM-APP-33</code></strong> <code>[story]</code> 설정 컬렉션에서 새 컬렉션을 만들어 저장하면 사이드바에 즉시 추가된다</summary>

- **전제**: 인증된 개발 서버(`dev: true`) 앱의 `#/settings/collections/posts` 화면이 열려 있다
- **행동**: 새 컬렉션 `notices`(이름 `"공지"`)를 초안에 추가한 뒤 설정 헤더 우측의 `저장` 버튼을 클릭한다
- **결과**:
  - `ADM-APP-33.1` 사이드바에 `공지` 메뉴가 추가된다
  - `ADM-APP-33.2` 주소가 `/settings/collections/notices`로 바뀐다

</details>

<details>
<summary><strong><code>ADM-APP-38</code></strong> <code>[story]</code> 설정 컬렉션에서 컬렉션을 삭제해 저장하면 사이드바에서 즉시 사라진다</summary>

- **전제**: 인증된 개발 서버(`dev: true`) 앱의 라우터 상대 경로 `/settings/collections/tags`(`기본` 보기) 화면이 열려 있다
- **행동**: `tags`의 컬렉션 삭제 버튼을 눌러 초안에서 제외한 뒤 설정 헤더 우측의 `저장` 버튼을 누르고 확인 대화창에서 승인한다
- **결과**:
  - `ADM-APP-38.1` 사이드바에서 `tags` 메뉴가 사라진다
  - `ADM-APP-38.2` 주소가 남은 첫 컬렉션(`/settings/collections/posts`)으로 이동한다

</details>

<details>
<summary><strong><code>ADM-APP-34</code></strong> <code>[story]</code> 기본 주소로 들어가면 인증 확인 뒤 스키마의 첫 번째 컬렉션으로 이동한다</summary>

- **전제**: 인증된 앱 스키마에 `articles`와 `guides` 두 컬렉션이 순서대로 있다(`posts` 없음)
- **행동**: `#/`로 진입한다
- **결과**:
  - `ADM-APP-34.1` 주소가 첫 번째 컬렉션 `/c/articles`로 이동한다

</details>

<details>
<summary><strong><code>ADM-APP-39</code></strong> <code>[story]</code> 컬렉션이 비어 있는 인증 스키마에서 기본 주소로 들어가면 설정 컬렉션으로 이동한다</summary>

- **전제**: 컬렉션이 비어 있는 인증된 앱이 준비되어 있다
- **행동**: `#/`로 진입한다
- **결과**:
  - `ADM-APP-39.1` 주소가 `/settings/collections`로 이동한다

</details>

<details>
<summary><strong><code>ADM-APP-44</code></strong> <code>[story]</code> 미인증 상태에서 기본 주소로 들어가면 스키마를 조회하지 않고 로그인 화면으로 이동한다</summary>

- **전제**: `session.get`이 `{ admin: null }`을 돌려주는 미인증 앱이 준비되어 있다
- **행동**: `#/`로 진입한다
- **결과**:
  - `ADM-APP-44.1` `schema.get`이 호출되지 않는다
  - `ADM-APP-44.2` `/sign-in`으로 이동한다

</details>

<details>
<summary><strong><code>ADM-APP-35</code></strong> <code>[story]</code> 설정 컬렉션에서 저장하지 않은 변경이 있을 때 사이드바로 이탈하려 하면 확인 창이 뜨고 주소가 유지된다</summary>

- **전제**: 인증된 개발 서버(`dev: true`) 앱에서 `#/settings/collections/posts?field=title` 화면을 열어 이름을 수정해 저장하지 않은 상태다
- **행동**: 사이드바에서 `미디어` 항목을 클릭한다
- **결과**:
  - `ADM-APP-35.1` 나가기 확인 대화창이 표시된다
  - `ADM-APP-35.2` 주소가 `/settings/collections/posts?field=title`에 그대로 머문다

</details>

<details>
<summary><strong><code>ADM-APP-40</code></strong> <code>[story]</code> 설정 통합 초안 편집 중 세션이 만료되어 확인 창을 취소한 뒤 다른 화면으로 옮기면 로그인 화면으로 이동한다</summary>

- **전제**: 인증된 개발 서버(`dev: true`) 앱에서 `#/settings/collections/posts?field=title` 화면을 열어 이름을 수정해 저장하지 않은 상태이고, `session.get`이 `{ admin: null }`로 바뀌어 뜬 이탈 확인 창을 취소했다
- **행동**: 사이드바에서 `미디어` 항목을 클릭해 이탈 확인 창에서 나가기를 승인한다
- **결과**:
  - `ADM-APP-40.1` 이동 대상 경로(`/media`)를 `next`에 담아 `/sign-in`으로 이동한다
  - `ADM-APP-40.2` 이동을 승인한 시점부터 추가 보호 API가 호출되지 않는다

</details>

<details>
<summary><strong><code>ADM-APP-49</code></strong> <code>[story]</code> 지정한 서버 주소의 HTTP 보호 요청이 인증 오류로 실패하면 그 주소의 세션을 다시 확인해 로그인 화면으로 이동한다</summary>

- **전제**: `baseUrl="/cms/api"`로 마운트한 인증된 `<MontiAdmin />`이 `/admin/trash`를 열어 둔 뒤, 다음 보호 HTTP 요청이 `401` `{ error: { code: "UNAUTHORIZED", message: "로그인이 필요해요" } }`를 돌려주고 이후 `GET /cms/api/session`은 `{ admin: null }`을 돌려준다
- **행동**: 휴지통 화면에서 항목 삭제를 확인해 보호 HTTP 요청을 실행한다
- **결과**:
  - `ADM-APP-49.1` 보호 요청의 `401` 실패 뒤 `GET /cms/api/session`이 다시 호출된다
  - `ADM-APP-49.2` 원래 경로(`/trash`)를 `next`에 담아 `/admin/sign-in`으로 이동한다

</details>

<details>
<summary><strong><code>ADM-APP-52</code></strong> <code>[story]</code> 같은 서버 주소와 쿠키 정책에서 콜백과 플러그인만 바뀌어 다시 렌더링되어도 재인증이나 화면 초기화 없이 새 값을 반영한다</summary>

- **전제**: `baseUrl="/api"`와 `credentials="same-origin"`으로 마운트한 `<MontiAdmin />`이 `/admin/c/posts`에서 인증 완료 뒤 글 목록을 표시하고 있다
- **행동**: 같은 `baseUrl`·`credentials`를 유지한 채 새로운 `fetch`, `headers`(`X-Next: v2`), 그리고 사이드바 페이지 `새 도구`가 포함된 `plugins`로 다시 렌더링한 뒤 사이드바에서 `미디어` 화면으로 이동한다
- **결과**:
  - `ADM-APP-52.1` 다시 렌더링한 시점에 `GET /api/session`이 추가로 호출되지 않는다
  - `ADM-APP-52.2` 열려 있던 글 목록 화면이 그대로 유지된다
  - `ADM-APP-52.3` 사이드바에 새 플러그인 페이지 `새 도구`가 표시된다
  - `ADM-APP-52.4` 이후 `미디어` 이동으로 발생한 요청이 새 `fetch`와 `x-next: v2` 헤더로 전달된다

</details>

<details>
<summary><strong><code>ADM-APP-55</code></strong> <code>[story]</code> 같은 서버 주소와 쿠키 정책에서 파일 전송기만 바뀌어 다시 렌더링되면 재인증 없이 다음 업로드부터 새 전송기를 쓴다</summary>

- **전제**: `baseUrl="/api"`, `credentials="same-origin"`, 첫 번째 `transport`로 마운트한 `<MontiAdmin />`이 `/admin/media`에서 인증 완료 상태로 열려 있다
- **행동**: 같은 `baseUrl`·`credentials`를 유지한 채 두 번째 `transport`를 넘겨 다시 렌더링한 뒤 파일 하나를 업로드한다
- **결과**:
  - `ADM-APP-55.1` 다시 렌더링한 시점에 `GET /api/session`이 추가로 호출되지 않는다
  - `ADM-APP-55.2` 첫 번째 `transport`는 호출되지 않는다
  - `ADM-APP-55.3` 두 번째 `transport`가 발급받은 티켓과 파일로 호출된다

</details>

<details>
<summary><strong><code>ADM-APP-53</code></strong> <code>[story]</code> 서버 주소가 바뀌면 새 세션 확인 전 이전 화면과 보호 호출을 차단하고 뒤늦게 도착한 이전 응답이 새 화면에 섞이지 않는다</summary>

- **전제**: `baseUrl="/site-a/api"`로 마운트한 `<MontiAdmin />`이 `site-a` 글 목록을 표시하고 있고, `site-a`의 보류 중인 목록 응답이 남아 있으며 `site-b`의 `GET /site-b/api/session`과 `GET /site-b/api/entries`는 처음에 보류 상태다
- **행동**: `baseUrl`을 `"/site-b/api"`로 바꿔 다시 렌더링해 세션 보류 중 화면과 호출 내역을 확인한 뒤, `site-b`의 세션 응답만 먼저 완료해 목록 보류 중 이전 글 비노출을 확인하고, 이어서 `site-b`의 목록 응답과 보류 중이던 `site-a`의 늦은 응답을 차례로 완료한다
- **결과**:
  - `ADM-APP-53.1` `site-b` 세션 확인이 끝나기 전에는 `site-a`의 글 목록이 화면에 표시되지 않는다
  - `ADM-APP-53.2` `site-b` 세션 확인이 끝나기 전에는 이전 주소(`/site-a/api`)와 새 주소(`/site-b/api`) 모두에서 `GET /site-b/api/session` 외 어떤 새 보호 API도 호출되지 않는다
  - `ADM-APP-53.3` 새 주소의 `GET /site-b/api/session`이 호출된다
  - `ADM-APP-53.4` `site-b` 세션 확인 직후 `GET /site-b/api/entries`가 보류된 상태에서도 `site-a`의 글이 표시되지 않는다
  - `ADM-APP-53.5` 새 주소의 `GET /site-b/api/entries`가 호출된다
  - `ADM-APP-53.6` `site-a`의 늦은 응답이 도착한 뒤에도 화면에는 `site-b`의 글만 표시되고 `site-a`의 글은 표시되지 않는다

</details>

<details>
<summary><strong><code>ADM-APP-54</code></strong> <code>[story]</code> 쿠키 정책이 바뀌면 새 세션 확인 전 이전 화면과 보호 호출을 차단하고 뒤늦게 도착한 이전 응답이 새 화면에 섞이지 않는다</summary>

- **전제**: `baseUrl="/api"`와 `credentials="same-origin"`으로 마운트한 `<MontiAdmin />`이 `/admin/c/posts`에서 첫 번째 세션의 글 목록을 표시하고 있고, `same-origin`으로 시작한 보류 중인 목록 응답이 남아 있으며 `credentials: "include"`의 `GET /api/session`과 `GET /api/entries`는 처음에 보류 상태다
- **행동**: 같은 `baseUrl`에서 `credentials`를 `"include"`로 바꿔 다시 렌더링해 세션 보류 중 화면과 호출 내역을 확인한 뒤, `include`의 세션 응답만 먼저 완료해 목록 보류 중 이전 글 비노출을 확인하고, 이어서 `include`의 목록 응답과 보류 중이던 이전 응답을 차례로 완료한다
- **결과**:
  - `ADM-APP-54.1` 새 세션 확인이 끝나기 전에는 이전 세션의 글 목록이 화면에 표시되지 않는다
  - `ADM-APP-54.2` 새 세션 확인이 끝나기 전에는 이전 쿠키 정책(`"same-origin"`)과 새 쿠키 정책(`"include"`) 모두에서 `GET /api/session` 외 어떤 새 보호 API도 호출되지 않는다
  - `ADM-APP-54.3` `GET /api/session`이 `credentials: "include"`로 호출된다
  - `ADM-APP-54.4` 새 세션 확인 직후 `GET /api/entries`가 보류된 상태에서도 이전 세션의 글이 표시되지 않는다
  - `ADM-APP-54.5` `GET /api/entries`가 `credentials: "include"`로 호출된다
  - `ADM-APP-54.6` 이전 세션의 늦은 응답이 도착한 뒤에도 화면에는 새 세션의 글만 표시되고 이전 세션의 글은 표시되지 않는다

</details>

<details>
<summary><strong><code>ADM-APP-56</code></strong> <code>[story]</code> <code>config.get</code>의 <code>previewCollections</code>에 포함된 컬렉션 편집기에서는 <code>미리보기</code> 버튼이 자동으로 표시되어 클릭 시 탭을 먼저 확보한 뒤 변경 저장 완료 후 <code>&lt;baseUrl&gt;/preview?id=&lt;id&gt;&amp;locale=&lt;locale&gt;</code>로 이동하고, 포함되지 않은 컬렉션에서는 버튼이 숨겨진다</summary>

- **전제**: `config.get` 응답에 `previewCollections: ["posts"]`가 포함되고, `<MontiAdmin baseUrl="/cms/api/" />`가 인증 완료 상태로 `posts` 글 편집 화면(`/admin/c/posts/<id>`)에 열려 있다. `notes` 컬렉션은 `previewCollections`에 없다
- **행동**: `posts` 편집 화면에서 제목을 수정해 상단 `미리보기` 버튼을 클릭하고(`PATCH` 응답을 의도적으로 지연한 뒤 완료), 이어서 저장이 실패하는 상태에서 `미리보기`를 한 번 더 클릭한 다음 `notes` 글 편집 화면으로 이동한다
- **결과**:
  - `ADM-APP-56.1` `posts` 글 편집 화면 상단에 `미리보기` 버튼이 표시된다
  - `ADM-APP-56.2` `미리보기` 클릭 직후(`PATCH` 완료 전) `window.open("", "_blank")`으로 탭이 동기 확보되고 `opener`가 `null`로 끊어지며, `PATCH /cms/api/entries/:id` 저장 완료 뒤 그 탭이 `"/cms/api/preview?id=<encodedId>&locale=<encodedLocale>"`로 이동한다
  - `ADM-APP-56.3` `PATCH` 저장이 실패하면 미리 확보한 탭이 닫히고 미리보기 주소로 이동하지 않는다
  - `ADM-APP-56.4` `previewCollections`에 없는 `notes` 글 편집 화면으로 이동하면 상단 `미리보기` 버튼이 표시되지 않는다

</details>

<details>
<summary><strong><code>ADM-APP-59</code></strong> <code>[story]</code> <code>config.get</code> 응답에 <code>previewCollections</code>가 없으면 편집기가 정상 열리고 미리보기 버튼은 숨겨진다</summary>

- **전제**: `config.get` 응답에 `previewCollections` 키가 없고, `<MontiAdmin baseUrl="/api" />`가 인증 완료 상태로 `posts` 글 편집 화면(`/admin/c/posts/<id>`)에 열려 있다
- **행동**: 편집 화면이 열린 뒤 상단 제어 영역을 확인한다
- **결과**:
  - `ADM-APP-59.1` 글 제목 입력칸이 정상적으로 표시된다
  - `ADM-APP-59.2` 상단 `미리보기` 버튼이 표시되지 않는다

</details>

<details>
<summary><strong><code>ADM-APP-60</code></strong> <code>[story]</code> <code>MontiAdmin</code>은 기본 <code>basePath</code>(<code>"/admin"</code>)와 커스텀·루트 <code>basePath</code>에서 해시 없는 브라우저 경로 라우팅으로 동작하고, 내부 링크와 모든 플러그인 표면(상태 줄·페이지·설정 탭)의 <code>api.href</code>·<code>api.navigate</code>도 경로 형식으로 동작한다</summary>

- **전제**: 인증된 HTTP 서버 대역, 글·미디어 폴더 데이터, 그리고 상태 줄 팝업(`api.href("/tools/keys")` 링크와 `api.navigate("/p/inbox/list")` 버튼), 플러그인 페이지(`/p/inbox/list`, `api.href("/settings/inbox/model")` 링크), 설정 탭(`/settings/inbox/model`, `api.href("/tools/keys")` 링크)을 제공하는 `inbox` 플러그인이 준비되어 있다
- **행동**: ① 기본 `<MontiAdmin />`을 `/admin/c/posts`에서 열어 글 링크 `href`와 팝업의 `api.href`·`api.navigate` 이동을 확인하고 사이드바 `미디어`를 클릭해 폴더 링크 `href`를 확인하며, ② `basePath="/cms"`로 `/cms/c/posts`에서 `미디어`, 팝업 → 플러그인 페이지(`/cms/p/inbox/list`), 설정 탭(`/cms/settings/inbox/model`)을 차례로 열어 링크 `href`를 확인하고, ③ `basePath="/"`로 `/c/posts`에서 `미디어`로 이동한다
- **결과**:
  - `ADM-APP-60.1` 기본 `basePath`에서 `미디어` 클릭 시 `window.location.pathname`이 `"/admin/media"`가 되고 `window.location.hash`가 비어 있다
  - `ADM-APP-60.2` 글 목록의 글 링크, 미디어 폴더 링크, 플러그인 팝업의 `api.href("/tools/keys")` 링크가 모두 `#/`가 아니라 `"/admin/..."` 경로로 생성된다
  - `ADM-APP-60.3` 플러그인 팝업에서 `api.navigate("/p/inbox/list")`를 실행하면 `window.location.pathname`이 `"/admin/p/inbox/list"`가 되고 `inbox` 페이지가 열린다
  - `ADM-APP-60.4` `basePath="/cms"`에서 `미디어` 클릭 시 `window.location.pathname`이 `"/cms/media"`가 되고, 상태 줄 팝업의 `api.href("/tools/keys")` 링크가 `"/cms/tools/keys"`로, 플러그인 페이지의 `api.href("/settings/inbox/model")` 링크가 `"/cms/settings/inbox/model"`로, 설정 탭의 `api.href("/tools/keys")` 링크가 `"/cms/tools/keys"`로 생성된다
  - `ADM-APP-60.5` `basePath="/"`에서 `미디어` 클릭 시 `window.location.pathname`이 `"/media"`가 된다

</details>

<details>
<summary><strong><code>ADM-APP-62</code></strong> <code>[story]</code> 미인증 상태로 브라우저 경로의 보호 화면에 진입하면 라우터 상대 <code>next</code>로 로그인 화면에 갔다가 원래 경로와 폴더로 <code>replace</code> 복귀한다</summary>

- **전제**: 미디어 폴더 `f1`과 그 폴더에 속한 파일이 존재하고, 이전 브라우저 히스토리 항목 뒤에 `/admin/media?folder=f1`에 놓인 창에서 처음에는 미인증(`{ admin: null }`)이었다가 로그인 성공 뒤 인증 세션을 돌려주는 HTTP 서버 대역으로 `<MontiAdmin />`을 마운트했다
- **행동**: 로그인 화면으로 이동한 URL을 확인한 뒤 유효한 이메일과 비밀번호로 로그인해 열린 폴더와 파일을 확인하고, 이어서 브라우저 뒤로 가기(`window.history.back()`)를 실행한다
- **결과**:
  - `ADM-APP-62.1` `window.location.pathname`이 `"/admin/sign-in"`, `next` 쿼리가 `"/admin"` 중복 없이 `"/media?folder=f1"`이고 `window.location.hash`는 비어 있다
  - `ADM-APP-62.2` 로그인에 성공하면 `window.location.pathname`이 `"/admin/media"`, `window.location.search`가 `"?folder=f1"`로 복귀하고 `f1` 폴더와 그 안의 파일이 실제로 열린다
  - `ADM-APP-62.3` 로그인 왕복이 `replace`로 처리되어 로그인 직후 `window.history.back()`을 실행해도 `/admin/sign-in`으로 되돌아가지 않고 진입 직전 히스토리 항목으로 이동한다

</details>

<details>
<summary><strong><code>ADM-APP-63</code></strong> <code>[story]</code> <code>MontiAdmin</code>의 <code>basePath</code>가 바뀌어 다시 렌더링되면 새 세션 확인 전 이전 화면과 보호 호출을 차단하고 뒤늦은 이전 응답을 격리한 채 새 <code>basePath</code> 기준으로 동작한다</summary>

- **전제**: `basePath="/admin"`으로 마운트한 `<MontiAdmin />`이 `/admin/c/posts`에서 첫 번째 세션의 글 목록을 표시하고 있고, 첫 번째 세션의 보류 중인 목록 응답이 남아 있으며 `basePath="/cms"` 전환 시의 새 `GET /api/session`과 새 `GET /api/entries`는 처음에 보류 상태다
- **행동**: 브라우저 주소를 `/cms/c/posts`로 두고 `basePath`를 `"/cms"`로 바꿔 다시 렌더링해 세션 보류 중 화면과 호출 내역을 확인한 뒤, 새 세션 응답만 먼저 완료해 목록 보류 중 이전 글 비노출을 확인하고, 이어서 새 목록 응답과 보류 중이던 이전 목록의 늦은 응답을 차례로 완료해 글 링크 `href`를 확인한다
- **결과**:
  - `ADM-APP-63.1` 새 세션 확인이 끝나기 전에는 이전 세션의 글 목록이 화면에 표시되지 않는다
  - `ADM-APP-63.2` 새 세션 확인이 끝나기 전에는 `GET /api/session` 외 어떤 새 보호 API도 호출되지 않는다
  - `ADM-APP-63.3` 새 세션 확인 직후 `GET /api/entries`가 보류된 상태에서도 이전 세션의 글이 표시되지 않는다
  - `ADM-APP-63.4` 이전 세션의 늦은 목록 응답이 도착한 뒤에도 화면에는 새 세션의 글만 표시되고 이전 세션의 글은 표시되지 않는다
  - `ADM-APP-63.5` 전환 완료 뒤 새 세션의 글 링크 `href`가 `"/cms/c/posts/..."`로 생성된다

</details>

<details>
<summary><strong><code>ADM-APP-70</code></strong> <code>[story]</code> <code>useUnsavedGuard</code>가 켜진 플러그인 페이지에서 다른 화면으로 이동하려 하면 호스트 이탈 확인 창으로 보호한다</summary>

- **전제**: 인증된 앱에 `useUnsavedGuard(dirty)`를 사용하는 플러그인 페이지(`/p/demo/board`)가 등록되어 있고 `dirty` 상태가 참으로 켜져 있다
- **행동**: 사이드바에서 `미디어`를 클릭해 열린 확인 창에서 `취소`를 누른 뒤, 다시 `미디어`를 클릭해 확인 창에서 `나가기`를 누른다
- **결과**:
  - `ADM-APP-70.1` 첫 클릭 시 호스트 이탈 확인 창이 열리고 `취소`를 누르면 `/p/demo/board`에 그대로 머문다
  - `ADM-APP-70.2` 다시 클릭해 `나가기`를 누르면 `/media`로 이동한다

</details>

<details>
<summary><strong><code>ADM-APP-72</code></strong> <code>[story]</code> <code>useUnsavedGuard</code>의 <code>confirmDiscard</code>는 변경이 없으면 바로 통과하고 변경이 있으면 공통 확인 창을 공유해 결과를 돌려준다</summary>

- **전제**: 인증된 앱에 `useUnsavedGuard(dirty)`의 `confirmDiscard()`를 호출해 반환 결과를 표시하는 플러그인 페이지(`/p/demo/board`)가 등록되어 있고 처음에는 `dirty`가 거짓이다
- **행동**: ① `dirty`가 거짓일 때 `confirmDiscard()`를 호출한 뒤, ② `dirty`를 참으로 켜고 `confirmDiscard()`를 호출해 열린 확인 창에서 `취소`를 누르고, ③ 다시 `confirmDiscard()`를 연속으로 두 번 호출해 열린 하나의 확인 창에서 `나가기`를 누른다
- **결과**:
  - `ADM-APP-72.1` `dirty`가 거짓일 때는 확인 창 없이 즉시 `true`를 돌려준다
  - `ADM-APP-72.2` `dirty`가 참일 때 `취소`를 누르면 `false`를 돌려준다
  - `ADM-APP-72.3` 연속 호출 시 확인 창은 하나만 열리고 `나가기`를 누르면 대기 중인 두 호출 모두 `true`를 돌려준다

</details>

<details>
<summary><strong><code>ADM-APP-73</code></strong> <code>[story]</code> 관리자 화면의 업로드 영역 밖에 파일을 끌어 놓아도 현재 화면을 떠나지 않는다</summary>

- **전제**: 인증된 관리자 앱에서 글 편집 화면을 열고 제목을 수정했다.
- **행동**: 파일이 포함된 드래그를 본문 업로드 영역이 아닌 제목 입력칸, 사이드바 및 글 설정 영역 위로 이동해 각각 놓는다.
- **결과**:
  - `ADM-APP-73.1` 각 위치에서 파일 드래그 오버와 드롭의 브라우저 기본 동작이 취소된다.
  - `ADM-APP-73.2` 현재 편집 화면의 주소가 변경되지 않는다.
  - `ADM-APP-73.3` 작성 중인 제목이 그대로 유지된다.

</details>

---

<details>
<summary><strong><code>ADM-APP-75</code></strong> <code>[story]</code> 선택 뒤 다른 편집기가 바꾼 항목은 상세 패널에서 다시 저장해도 옛 선택 검토값이 바뀌지 않는다</summary>

- **전제**: 공개 가능한 초안 두 항목을 선택한 뒤 다른 편집기가 한 항목만 수정했고, 그 최신 항목을 상세 패널에서 읽었다
- **행동**: 해당 항목을 상세 패널에서 수정해 성공적으로 저장한 뒤 일괄 `공개`를 누른다
- **결과**:
  - `ADM-APP-75.1` 두 항목의 공개 요청은 각자 처음 선택할 때의 작업본·발행본 검토 버전을 담는다
  - `ADM-APP-75.2` 외부 변경이 있었던 항목은 충돌로 공개되지 않고 정상 항목만 공개된다

</details>

<details>
<summary><strong><code>ADM-APP-76</code></strong> <code>[story]</code> 상세 패널의 저장 응답은 실패한 저장이나 나중에 바뀐 선택의 검토값을 갱신하지 않는다</summary>

- **전제**: 본문 없는 항목을 골라 상세 패널에서 수정하고 저장 요청을 보내고 있다
- **행동**: ① 저장이 실패하거나 ② 응답 전에 같은 항목을 선택 해제하고 다시 선택하거나 ③ 목록 조회 범위를 바꾼 뒤 항목을 고르고, 응답을 마친다
- **결과**:
  - `ADM-APP-76.1` 실패한 저장으로 기존 선택의 검토값이 바뀌지 않는다
  - `ADM-APP-76.2` 저장 요청 뒤 새로 선택한 행 또는 다른 조회 범위의 선택과 검토값은 그 저장 응답으로 바뀌지 않는다

</details>

<details>
<summary><strong><code>ADM-APP-79</code></strong> <code>[story]</code> 상세 패널의 공개 응답은 실패한 요청이나 도중에 다시 고른 행의 선택을 지우지 않는다</summary>

- **전제**: 본문 없는 항목을 골라 상세 패널에서 공개 또는 공개 취소 요청을 보냈다
- **행동**: ① 요청이 실패하거나 ② 성공 응답 전에 항목의 선택을 해제하고 다시 고르거나 ③ 다른 조회 범위로 이동해 항목을 고른 뒤 응답을 받는다
- **결과**:
  - `ADM-APP-79.1` 실패한 공개·공개 취소 요청으로 기존 선택이 해제되지 않는다
  - `ADM-APP-79.2` 요청 뒤 다시 고른 행이나 다른 조회 범위의 선택을 성공 응답으로 해제하지 않는다

</details>

<details>
<summary><strong><code>ADM-APP-81</code></strong> <code>[story]</code> 운영 화면의 읽기 일시 실패는 자동 복구하고 계속 실패하면 기존 안내를 보인다</summary>

- **전제**: 실제 공개 MontiAdmin에서 정상 인증된 글 목록 및 기존 글 편집기의 작업본을 처음 읽는 중 서버가 한 번만 INTERNAL_ERROR 후 성공하는 경우와 계속 실패하는 경우, 없는 글을 읽어 NOT_FOUND인 경우가 있다. 메모리 MontiAdminDemo의 테스트 플러그인 조회 실패도 있다.
- **행동**: 각 관리자 진입점에서 읽기를 시작하고 응답 결과를 기다린다.
- **결과**:
  - `ADM-APP-81.1` 일시 실패는 자동으로 한 번만 재요청하여 오류 화면 없이 정상 목록을 표시한다.
  - `ADM-APP-81.2` 계속 실패하면 두 번의 읽기 뒤 기존 초기 오류 안내와 사용자 다시 시도를 표시한다.
  - `ADM-APP-81.3` 메모리 데모에서는 같은 오류가 첫 읽기에서 즉시 실패하고 자동 재요청하지 않는다.
  - `ADM-APP-81.4` 편집기의 작업본 첫 읽기가 일시 실패하면 자동으로 한 번만 재요청하고 오류 화면 없이 해당 글을 편집할 수 있다. 계속 실패하면 두 번의 읽기 뒤 기존 읽기 실패 안내와 사용자 다시 시도를 표시한다.
  - `ADM-APP-81.5` 없는 글은 한 번의 읽기 뒤 기존 글 없음 안내를 표시하고 자동 재호출하지 않는다.

</details>

<details>
<summary><strong><code>ADM-APP-82</code></strong> <code>[story]</code> 관리자 언어가 공용 UI의 기본 표시와 접근성 이름에도 적용된다</summary>

- **전제**: 공용 UI의 기본 문구를 쓰는 로그인 비밀번호, 폴더 만들기 창, 언어 검색, 기존 글의 언어 메뉴가 있고 별도의 명시적 라벨을 넘기는 UI 부품과 관리자 밖 독립 부품이 있다.
- **행동**: 영어 관리자에서 이 UI를 열어 조작하고, 같은 화면에서 관리자 표시 언어를 한국어↔영어로 바꾸며 명시값과 독립 부품을 확인한다.
- **결과**:
  - `ADM-APP-82.1` 영어 로그인 비밀번호 보기/숨기기 및 폴더 창 닫기 접근성 이름이 각각 영어이며 동작은 이전과 같다.
  - `ADM-APP-82.2` 언어 검색의 지우기 및 글 언어 메뉴 상태 읽기 이름이 영어이며 찾기/언어 전환 동작과 명시적 언어 이름은 유지한다. 표의 열 너비 조절 손잡이 접근성 설명도 영어이며 열 이름 자체는 유지한다.
  - `ADM-APP-82.3` 관리자 표시 언어를 바꾸면 재마운트/별도 설정 없이 공용 기본 문구도 같은 언어로 바뀐다.
  - `ADM-APP-82.4` 호출자가 명시적으로 준 문구는 기본 문구보다 우선하며 관리자 밖 독립 UI에서 지정하지 않은 기본 문구는 기존 한국어로 남는다.

</details>

## 2. 순수 계산 규칙 (`[unit]`)

### 핵심 요구사항

<details>
<summary><strong><code>ADM-APP-80</code></strong> <code>[unit]</code> 관리자 조회 캐시는 일시 실패한 읽기만 제한적으로 다시 시도한다</summary>

- **전제**: 실제 HTTP 어댑터와 운영 쿼리 캐시가 있고 첫 정상 읽기에 ① 한 번만 INTERNAL_ERROR 또는 네트워크 오류 ② 계속 INTERNAL_ERROR ③ 도메인 오류·취소·정규화되지 않은 오류 ④ 조회별 retry 재정의가 각각 있다. 메모리 데모 쿼리 캐시와 쓰기 요청도 있다.
- **행동**: 같은 조회·변경을 각각 따로 실행한다.
- **결과**:
  - `ADM-APP-80.1` INTERNAL_ERROR로 정규화된 첫 읽기 실패는 1초 지연 뒤 한 번만 재호출하고 성공 결과를 전달한다.
  - `ADM-APP-80.2` 두 번째 읽기도 실패하면 오류를 그대로 전달하고 세 번째 요청은 발행하지 않는다.
  - `ADM-APP-80.3` 도메인 오류(BAD_REQUEST, UNAUTHORIZED, FORBIDDEN, NOT_FOUND, CONFLICT), 취소 사유와 정규화되지 않은 오류를 받은 읽기는 자동 재호출하지 않는다. 재호출 지연 중 조회가 취소된 경우에도 재호출하지 않는다.
  - `ADM-APP-80.4` 조회별 명시적 retry 설정(false, 횟수, 함수)을 기본값으로 덮어쓰지 않는다.
  - `ADM-APP-80.5` 메모리 데모 조회, TanStack mutation 및 쓰기 요청의 기존 호출 계약은 바뀌지 않는다. 외부 효과를 발생시키는 inbox.fetchLink는 명시적 retry:false를 유지한다. HTTP 어댑터 자체와 독립 AI 클라이언트는 바뀌지 않는다.

</details>

<details>
<summary><strong><code>ADM-APP-10</code></strong> <code>[unit]</code> 로그인 화면으로 보낼 복귀 경로를 정규화해 기본 경로나 안전하지 않은 경로·로그인 경로는 생략하고 나머지는 유지한다</summary>

- **전제**: 쿼리가 포함된 보호 경로(`"/media?folder=f1"`, `"/c/posts?q=../a"`), 기본 경로(`"/"`, `""`), 로그인·우회 경로(`"/sign-in"`, `"/sign-in?next=/media"`, `"/Sign-In/"`, `"/c/../sign-in"`, `"/c\\..\\sign-in"`)가 있다
- **행동**: 각 경로에 `signInNextOf`를 호출한다
- **결과**:
  - `ADM-APP-10.1` 안전한 보호 경로와 쿼리는 그대로 돌려준다
  - `ADM-APP-10.2` 기본 경로·로그인 경로·우회 경로는 `undefined`를 돌려준다

</details>

<details>
<summary><strong><code>ADM-APP-58</code></strong> <code>[unit]</code> 미리보기 진입 URL은 <code>baseUrl</code> 끝 슬래시와 빈 루트를 정규화하고 <code>id</code>와 <code>locale</code> 쿼리 값을 인코딩한다</summary>

- **전제**: `baseUrl` 후보(`"/cms/api/"`, `"/api"`, `""`, `"/"`)와 특수 문자가 포함된 `id`(`"id&x=1"`), `locale`(`"한국어&a=b"`)가 있다
- **행동**: 각 조합으로 미리보기 진입 URL 생성 함수를 호출한다
- **결과**:
  - `ADM-APP-58.1` `"/cms/api/"`와 `"/api"`는 각각 `"/cms/api/preview?..."`, `"/api/preview?..."`로 정규화된다
  - `ADM-APP-58.2` `""`와 `"/"`는 모두 `"/preview?..."`로 정규화된다
  - `ADM-APP-58.3` `id`와 `locale` 값이 각각 쿼리 파라미터 경계를 깨지 않도록 퍼센트 인코딩된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ADM-APP-57</code></strong> <code>[unit]</code> <code>createAdminHashHistory</code>는 해시 안 경로와 쿼리가 바뀌지 않은 호스트 <code>window.history.replaceState</code> 호출에는 구독자에게 알림을 보내지 않고, 해시 변경은 커밋 이후 마이크로태스크로 안전하게 반영하며 대기 중인 관리자 이동을 덮어쓰지 않는다</summary>

- **전제**: 현재 주소 해시가 `#/media?folder=a`인 브라우저 창에서 `createAdminHashHistory`를 만들고 구독자 콜백을 등록했다
- **행동**: ① 같은 전체 URL에서 `window.history.replaceState`로 호스트 상태(`{ host: 1 }`)만 바꾸고, ② 같은 해시(`#/media?folder=a`)를 유지한 채 호스트 쿼리만 바꾸며, ③ 자체 `history.replace("/media?folder=a", { own: 1 })`를 호출하고, ④ `window.history.replaceState`로 해시 쿼리를 `#/media?folder=b`로, 이어서 쿼리를 유지한 채 경로를 `#/trash?folder=b`로 바꾸며, ⑤ 같은 실행 구간에서 `history.replace("/c/posts")` 직후 호스트가 `window.history.replaceState`로 해시를 `#/settings/site`로 바꾼 뒤 마이크로태스크가 모두 끝나기를 기다리고, ⑥ `history.destroy()`를 호출하고 다시 `window.history.replaceState`로 해시를 `#/c/posts`로 바꾼다
- **결과**:
  - `ADM-APP-57.1` 같은 URL에서 호스트 상태만 바꾼 `window.history.replaceState` 호출은 `window.history.state`를 갱신하되 구독자 콜백을 호출하지 않는다
  - `ADM-APP-57.2` 같은 해시를 유지한 채 호스트 쿼리만 바꾼 `window.history.replaceState` 호출에서도 구독자 콜백이 호출되지 않는다
  - `ADM-APP-57.3` 같은 경로의 자체 `history.replace` 호출은 구독자 콜백에 알림을 전달한다
  - `ADM-APP-57.4` 해시 쿼리가 `#/media?folder=b`로 바뀐 `window.history.replaceState` 호출에서는 동기 호출이 아닌 마이크로태스크에서 구독자 콜백이 호출되고 현재 위치가 `pathname: "/media"`, `search: "?folder=b"`로 갱신된다
  - `ADM-APP-57.5` 쿼리를 유지한 채 해시 경로가 `#/trash?folder=b`로 바뀐 `window.history.replaceState` 호출에서는 마이크로태스크에서 구독자 콜백이 호출되고 현재 위치가 `pathname: "/trash"`, `search: "?folder=b"`로 갱신된다
  - `ADM-APP-57.6` 같은 실행 구간에서 `history.replace("/c/posts")` 직후 호스트가 `#/settings/site`로 바꾼 뒤 마이크로태스크가 끝나면 최종 주소와 현재 위치가 모두 `pathname: "/settings/site"`로 유지된다
  - `ADM-APP-57.7` `history.destroy()` 호출 뒤에는 `window.history.replaceState`가 원래 함수로 복원되고 이후 호출에는 구독자 콜백이 호출되지 않는다

</details>

<details>
<summary><strong><code>ADM-APP-61</code></strong> <code>[unit]</code> <code>createAdminBrowserHistory</code>와 <code>basePath</code> 정규화는 안전하지 않은 <code>basePath</code>를 거절하고, 경로·쿼리가 같은 호스트 <code>replaceState</code>에는 알림을 보내지 않으며, 변경은 마이크로태스크로 반영하고 <code>pushState</code> 경합과 <code>destroy()</code> 정리를 보장한다</summary>

- **전제**: `basePath` 후보(`"/admin/"`, `""`, `"/"`, `"admin"`, `"//evil"`, `"/admin?a=1"`, `"/admin#x"`, `"/admin/.."`, `"/admin/%2e%2e"`, `"/admin/%E0%A4%A"`)와 현재 주소가 `/admin/media?folder=a`인 브라우저 창이 준비되어 있다
- **행동**: ① `normalizeAdminBasePath`로 각 `basePath`를 검사하고, ② `createAdminBrowserHistory()`를 만들어 같은 URL에서 호스트 상태만 바꾼 `window.history.replaceState`를 호출하며, ③ `window.history.replaceState`로 `/admin/media?folder=b`와 `/admin/trash?folder=b`로 바꾸고, ④ 대기 중인 `history.replace("/admin/c/posts")` 직후 호스트가 `window.history.pushState({ host: 1 }, "", "/admin/settings/site")`를 호출해 마이크로태스크 완료 후 주소·상태·구독 알림을 확인한 뒤, 뒤로 가기(`window.history.back()`)로 직전 항목과 구독 알림을 확인하며, ⑤ 새 쓰기(`history.replace`)와 호스트 해시/경로 알림을 예약한 직후 `history.destroy()`를 호출해 둘 다 취소되는지 확인한다
- **결과**:
  - `ADM-APP-61.1` `"/admin/"`은 `"/admin"`, `""`와 `"/"`는 `""`로 정규화되고, 비선행 슬래시·`//`·`\`·`?`·`#`·제어 문자·잘못된 `%` 인코딩·원문/퍼센트 인코딩 점 세그먼트(`"/admin/.."`, `"/admin/%2e%2e"`)는 오류를 던진다
  - `ADM-APP-61.2` 같은 URL에서 호스트 상태만 바꾼 `window.history.replaceState` 호출은 `window.history.state`를 갱신하되 구독자 콜백을 호출하지 않는다
  - `ADM-APP-61.3` 호스트 `window.history.replaceState`로 경로 또는 쿼리가 바뀌면 동기 호출이 아닌 마이크로태스크에서 구독자 콜백이 호출되고 `location`이 갱신된다
  - `ADM-APP-61.4` 대기 중인 `history.replace` 직후 호스트 `pushState`가 호출되면 대기 중 이동이 먼저 반영되어 호스트가 푸시한 주소·상태가 유지되고 구독자 `location`이 `"/admin/settings/site"`로 갱신되며, 뒤로 가면 브라우저 주소와 구독자 `location`이 모두 대기 중이던 관리자 주소(`"/admin/c/posts"`)로 갱신된다
  - `ADM-APP-61.5` 예약된 쓰기와 알림 직후 `history.destroy()`를 호출하면 `window.history.pushState`·`replaceState`가 원래 함수로 복원되고 예약된 쓰기와 알림이 모두 실행되지 않는다

</details>
