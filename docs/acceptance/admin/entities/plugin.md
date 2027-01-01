# `entities/plugin/` 인수 조건

[`docs/refactor/admin.md`](../../../refactor/admin.md) 4절과 [`docs/design/admin/design-components.md`](../../../design/admin/design-components.md) 상태 줄 절을 바탕으로 정한 화면 확장 플러그인(`AdminPlugin`)과 공통 상태 줄의 인수 조건이다.

| 기능 | 하는 일 | 주요 경계 · 거절 |
|---|---|---|
| 상태 줄 단추 · 팝업 · 드래그 정렬 | 등록한 플러그인의 상태 줄 단추를 세우고(`useBadge`로 동적 배지 표시), 좌우 드래그 앤 드롭으로 바꾼 순서(`order`)를 `localStorage`(`monti.admin.statusBarTools`)에 기억하며(이전 버전이 남긴 `hidden` 필드는 무시해 도구가 영구 숨김으로 고립되지 않게 함), 단추를 누르면 우하단 팝업(`FloatingPanel surface="floating"`)을 열어 `AdminPluginApi`와 화면 맥락을 전달하고 화면 맥락이 바뀌어도 열린 팝업의 입력 상태와 새 맥락을 유지한다 | 한 번에 팝업 하나만 열림(다른 상태 줄 단추 클릭 시 기존 팝업 닫힘), 닫기 단추·`Escape`로 닫힘, `when(context)`가 거짓이 되면 단추 숨김 및 열린 팝업 자동 닫힘, `useBadge` 오류 시 배지만 숨기고 단추·팝업 유지, 팝업 본문 오류 시 해당 팝업 안에만 오류 안내(`화면을 열지 못했어요`)와 `다시 시도` 표시 |
| 순수 항목 해석 · 순서 계산 · 글쓰기 진단 수집 | `resolveStatusBarItems`로 저장된 순서(`order`)와 화면 조건을 합쳐 표시할 상태 줄 항목을 추리고(이전 버전의 `hidden` 목록은 무시), `reorderStatusBarKeys`로 드래그 이동 후의 새 키 순서를 계산하며, `resolvePluginPages`로 사이드바 플러그인 페이지를, `resolvePluginToolsTabs`로 도구 화면 플러그인 탭을, `resolvePluginSettingsTabs`로 설정 화면 플러그인 탭을 추리고, `collectPluginDiagnostics`로 각 플러그인의 `diagnoseEntry` 결과를 등록 순서대로 수집한다 | 사라진 플러그인 저장 키 자동 제외 및 새 플러그인 뒤쪽 추가, 이전 버전 `hidden` 무시 및 드래그 `order` 보존, 같은 위치·없는 키 이동 시 기존 순서 유지, `when` · `label` · `diagnoseEntry` 예외 격리, 중복 플러그인 이름·중복 항목/페이지/도구 탭/설정 탭 `id` 선행 항목 우선 유지, 경로 세그먼트로 안전하지 않은 이름·`id`와 내장 도구 탭(`keys`·`templates`)·내장 설정 탭(`site`·`languages`·`collections`·`admin`) 예약 이름 제외 |
| 플러그인 데이터 · 이동 API (`AdminPluginApi`) | `api.resource<T>(name)`로 코어·플러그인 리소스 작업을 `Jsonified` 응답과 선택적 호출 옵션(`dryRun`·`signal`)으로 호출하고, `api.invalidate(...scopes)`로 관련 쿼리 캐시를 무효화하며, `api.href(to)`·`api.navigate(to, options?)`로 관리자 내부 화면 주소를 만들고 이동한다 | `"session"`·`"admin"` 리소스 접근 `FORBIDDEN` 거절, 잘못된 리소스·액션 이름(`""`·`"."`·`".."`·`"/"` 등) `BAD_REQUEST` 거절, 프로토타입·예약 속성(`then`·`toJSON`·`toString`·`valueOf`·`constructor`·`__proto__`·`symbol`) 조회 시 `undefined` 반환 및 하위 호출 차단, `invalidate`에서 `"session"`·빈 범위(`""`·`[]`) 무시 및 지정 외 쿼리 유지, 쓰기 `dryRun`은 상태 미변경·읽기 `dryRun`은 `BAD_REQUEST` 거절, 오류 정규화(`AdminErrorCode` 유지·그 외 코드와 코드 없는 오류는 `INTERNAL_ERROR`·취소 오류는 동일 객체 그대로 전파), `href`·`navigate`에서 외부 출처·스킴·프래그먼트·점 세그먼트(원문/퍼센트 인코딩)·제어 문자 차단 |

> **공통 계약**:
> - **배지 훅 통일 (`useBadge`)**: 상태 줄 단추(`useBadge(api, context)`)와 사이드바 페이지(`useBadge(api)`)는 모두 React 훅 기반 `useBadge`로 동적 배지를 계산한다(기존 정적 `badgeCount` 제거, `0` 이하와 `undefined`는 숨김). 각 배지는 독립 `PluginErrorBoundary` 안에서 렌더해 예외가 나도 단추·메뉴·팝업은 유지하고 배지만 숨긴다.
> - **팝업·페이지 오류 격리 (`PluginErrorBoundary`)**: 플러그인 팝업과 페이지 본문은 각각 `PluginErrorBoundary`로 감싸, 플러그인 코드가 렌더 오류를 던져도 관리자 틀과 다른 플러그인에 영향을 주지 않고 해당 영역 안에만 오류 안내(`화면을 열지 못했어요`)와 `다시 시도` 버튼을 표시한다.
> - **호출 경계 및 시험 실행**: `AdminCall` 단일 계층이 메모리 어댑터와 HTTP 어댑터의 호출·`dryRun`(쓰기 작업 전용)·`signal` 취소·오류 정규화(`AdminClientError`, 취소 오류는 원형 전파)·보호 호출 `UNAUTHORIZED` 감지를 공통으로 처리한다. `toolsTabs` 슬롯(`/tools/$plugin/$tab`)과 `settingsTabs` 슬롯(`/settings/$plugin/$tab`)은 `pages`와 같은 경로 안전성(제어 문자·단독 UTF-16 대리 문자 포함)·중복 제거 규칙에 더해 대소문자를 구분하지 않고 각각의 내장 경로(`keys`·`templates`, `site`·`languages`·`collections`·`admin`)와 겹치는 플러그인 이름을 제외한다. 페이지·도구 탭·설정 탭 모두 콜론(`:`) 충돌을 피하기 위해 인코딩된 경로 쌍(`routeKey`)을 식별·오류 경계 키로 사용한다.

---

## 1. 화면 흐름 (`[story]`)

### 핵심 요구사항

<details>
<summary><strong><code>ADM-PLG-1</code></strong> <code>[story]</code> 상태 줄에 등록한 플러그인 단추를 누르면 우하단에 해당 팝업을 연다</summary>

- **전제**: 상태 줄에 `배포`(`useBadge`가 `2` 반환)와 `SEO`(`useBadge`가 `0` 반환) 단추를 순서대로 등록한 두 플러그인이 있다
- **행동**: 상태 줄의 `배포` 단추를 클릭한다
- **결과**:
  - `ADM-PLG-1.1` 상태 줄 오른쪽에 `배포` 단추(배지 `2`)와 배지 없는 `SEO` 단추가 등록 순서대로 표시된다
  - `ADM-PLG-1.2` `배포` 단추의 `aria-pressed`가 `"true"`가 된다
  - `ADM-PLG-1.3` 우하단에 `배포` 팝업이 열린다

</details>

<details>
<summary><strong><code>ADM-PLG-2</code></strong> <code>[story]</code> 다른 상태 줄 단추를 누르면 열려 있던 팝업을 닫고 새 팝업만 연다</summary>

- **전제**: 상태 줄에 `배포`와 `SEO` 플러그인 단추가 있고 `배포` 팝업이 열려 있다
- **행동**: 상태 줄의 `SEO` 단추를 클릭한다
- **결과**:
  - `ADM-PLG-2.1` `배포` 팝업이 닫힌다
  - `ADM-PLG-2.2` `배포` 단추의 `aria-pressed`가 `"false"`가 된다
  - `ADM-PLG-2.3` `SEO` 팝업이 열린다

</details>

<details>
<summary><strong><code>ADM-PLG-3</code></strong> <code>[story]</code> 화면 맥락이 바뀌어도 열려 있는 플러그인 팝업의 입력 상태는 유지되고 새 맥락이 전달된다</summary>

- **전제**: 메모 입력칸과 현재 `context.collection` 표시를 둔 `배포` 팝업이 `collection: "posts"` 맥락에서 열려 있고 메모 입력칸에 `"1차 배포"`가 입력되어 있다
- **행동**: 화면 맥락을 `collection: "tags"`로 바꾼다
- **결과**:
  - `ADM-PLG-3.1` `배포` 팝업 안 메모 입력칸의 값이 `"1차 배포"`로 유지된다
  - `ADM-PLG-3.2` `배포` 팝업에 표시된 컬렉션이 `"tags"`로 바뀐다

</details>

<details>
<summary><strong><code>ADM-PLG-4</code></strong> <code>[story]</code> 열린 플러그인 팝업의 닫기 단추를 누르면 팝업이 닫힌다</summary>

- **전제**: `배포` 플러그인 팝업이 열려 있다
- **행동**: 팝업 헤더의 `닫기` 단추를 클릭한다
- **결과**:
  - `ADM-PLG-4.1` `배포` 팝업이 화면에서 사라진다
  - `ADM-PLG-4.2` `배포` 단추의 `aria-pressed`가 `"false"`가 된다

</details>

<details>
<summary><strong><code>ADM-PLG-12</code></strong> <code>[story]</code> 상태 줄의 플러그인 단추를 끌어 놓으면 순서가 바뀌고 브라우저에 저장된다</summary>

- **전제**: 상태 줄에 `배포`(`deploy:main`)와 `SEO`(`seo:main`) 단추를 순서대로 등록한 두 플러그인이 있다
- **행동**: 상태 줄의 `SEO` 단추를 `배포` 단추 앞으로 끌어 놓는다
- **결과**:
  - `ADM-PLG-12.1` 상태 줄에서 `SEO` 단추가 `배포` 단추보다 앞에 표시된다
  - `ADM-PLG-12.2` `localStorage`의 `monti.admin.statusBarTools`에 `order`가 `["seo:main", "deploy:main"]`으로 저장된다

</details>

<details>
<summary><strong><code>ADM-PLG-36</code></strong> <code>[story]</code> 이전 버전의 숨김 설정이 localStorage에 남아 있어도 모든 상태 줄 단추가 저장된 순서대로 표시된다</summary>

- **전제**: `localStorage`의 `monti.admin.statusBarTools`에 `{ order: ["seo:main", "deploy:main"], hidden: ["seo:main"] }`가 미리 저장되어 있고 `배포`(`deploy:main`)와 `SEO`(`seo:main`) 단추를 등록한 플러그인들이 있다
- **행동**: 상태 줄 호스트 화면을 연다
- **결과**:
  - `ADM-PLG-36.1` `hidden`에 있던 `SEO` 단추를 포함해 두 단추가 모두 표시되고 `SEO`가 `배포`보다 앞에 선다

</details>

<details>
<summary><strong><code>ADM-PLG-14</code></strong> <code>[story]</code> 상태 줄 배지가 서버 데이터를 보여 주고 팝업에서 바꾼 내용이 배지에 바로 반영된다</summary>

- **전제**: `inbox` 리소스(`list` · `markRead`)를 등록한 메모리 클라이언트에 읽지 않은 항목이 2건 있고, `useBadge`가 `useQuery`로 `["inbox", "list"]` 키에서 `api.resource("inbox").list()`를 조회해 읽지 않은 건수를 돌려주며 팝업에서 `markRead` 호출 뒤 `api.invalidate("inbox")`를 실행하는 상태 줄 플러그인이 등록되어 있다
- **행동**: 상태 줄 단추에 배지 `2`가 표시된 것을 확인한 뒤 단추를 눌러 팝업을 열고 `읽음 처리` 단추를 클릭한다
- **결과**:
  - `ADM-PLG-14.1` 처음에 상태 줄 단추에 배지 `2`가 표시된다
  - `ADM-PLG-14.2` `읽음 처리`를 누르면 `api.invalidate`로 캐시가 갱신되어 상태 줄 단추의 배지가 `1`로 바뀐다

</details>

<details>
<summary><strong><code>ADM-PLG-34</code></strong> <code>[story]</code> 플러그인 팝업은 관리자 표시 언어를 따른다</summary>

- **전제**: `I18nProvider`의 표시 언어가 `"en"`이고 팝업 안에 `api.language`를 표시하는 상태 줄 플러그인이 등록되어 있다
- **행동**: 상태 줄 단추를 눌러 팝업을 연다
- **결과**:
  - `ADM-PLG-34.1` 팝업에 현재 관리자 표시 언어 `"en"`이 표시된다

</details>

<details>
<summary><strong><code>ADM-PLG-32</code></strong> <code>[story]</code> 편집기 전체 화면 모드 플러그인은 상태 줄 단추와 배지로 표시되고 누르면 활성 상태가 전환된다</summary>

- **전제**: `editorViews` 항목 `이력`(`revisions:history`, `useBadge`로 `3` 반환, `when`이 편집 화면에서만 참)을 가진 플러그인이 등록되어 있다
- **행동**: 편집 화면 맥락에서 상태 줄의 `이력` 단추를 클릭한 뒤 다시 한 번 클릭한다
- **결과**:
  - `ADM-PLG-32.1` 상태 줄에 배지 `3`이 붙은 `이력` 단추가 표시된다
  - `ADM-PLG-32.2` 첫 클릭 시 `aria-pressed`가 `"true"`가 되고 두 번째 클릭 시 `"false"`로 돌아온다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ADM-PLG-5</code></strong> <code>[story]</code> 열린 플러그인 팝업에서 Escape 키를 누르면 팝업이 닫힌다</summary>

- **전제**: `배포` 플러그인 팝업이 열려 있다
- **행동**: `Escape` 키를 누른다
- **결과**:
  - `ADM-PLG-5.1` `배포` 팝업이 화면에서 사라진다
  - `ADM-PLG-5.2` `배포` 단추의 `aria-pressed`가 `"false"`가 된다

</details>

<details>
<summary><strong><code>ADM-PLG-6</code></strong> <code>[story]</code> 플러그인의 표시 조건이 거짓이 되면 단추를 숨기고 열려 있던 팝업도 닫는다</summary>

- **전제**: `when: (ctx) => ctx.screen === "editor"` 조건을 가진 `MDX` 플러그인의 팝업이 `screen: "editor"` 맥락에서 열려 있다
- **행동**: 화면 맥락을 `screen: "list"`로 바꾼다
- **결과**:
  - `ADM-PLG-6.1` 상태 줄에서 `MDX` 단추가 사라진다
  - `ADM-PLG-6.2` 열려 있던 `MDX` 팝업이 닫힌다

</details>

<details>
<summary><strong><code>ADM-PLG-15</code></strong> <code>[story]</code> 상태 줄 배지를 불러오다 오류가 나도 단추와 팝업은 그대로 열린다</summary>

- **전제**: `useBadge` 훅에서 오류를 던지는 `배포` 상태 줄 항목과 정상 `SEO` 항목이 함께 등록되어 있다
- **행동**: 상태 줄의 `배포` 단추를 클릭한다
- **결과**:
  - `ADM-PLG-15.1` 상태 줄에 배지 없는 `배포` 단추가 표시된다
  - `ADM-PLG-15.2` 상태 줄에 `SEO` 단추가 그대로 표시된다
  - `ADM-PLG-15.3` `배포` 팝업이 정상적으로 열린다

</details>

<details>
<summary><strong><code>ADM-PLG-16</code></strong> <code>[story]</code> 플러그인 팝업 본문에서 오류가 나면 그 팝업 안에만 오류 안내를 보여 주고 다시 시도로 복구한다</summary>

- **전제**: 첫 렌더에서 오류를 던지고 복구 플래그가 켜지면 정상 본문을 그리는 `배포` 팝업과 정상 `SEO` 플러그인이 함께 등록되어 있다
- **행동**: `배포` 단추를 클릭해 오류 안내를 확인한 뒤 복구 플래그를 켜고 팝업 안 `다시 시도` 단추를 클릭한다
- **결과**:
  - `ADM-PLG-16.1` 상태 줄의 `SEO` 단추가 그대로 유지된다
  - `ADM-PLG-16.2` `배포` 팝업 안에 오류 안내(`화면을 열지 못했어요`)가 표시된다
  - `ADM-PLG-16.3` `다시 시도`를 누르면 `배포` 팝업의 정상 본문이 표시된다

</details>

---

## 2. 순수 계산 규칙 (`[unit]`)

### 핵심 요구사항

<details>
<summary><strong><code>ADM-PLG-7</code></strong> <code>[unit]</code> 저장된 순서와 화면 조건을 합쳐 표시할 상태 줄 항목을 순서대로 추린다</summary>

- **전제**: `배포`(`deploy:main`), `MDX`(`mdx:main`, `when`이 `false` 반환), `SEO`(`seo:main`), 새로 추가된 `통계`(`stats:main`)가 순서대로 등록되어 있고, 저장된 순서 배열 `["seo:main", "removed:old", "deploy:main"]`이 주어진다
- **행동**: `resolveStatusBarItems(plugins, context, savedOrder)`를 호출한다
- **결과**:
  - `ADM-PLG-7.1` 사라진 `"removed:old"`와 `when`이 `false`인 `"mdx:main"`은 결과에서 제외된다
  - `ADM-PLG-7.2` 저장된 순서를 따른 `"seo:main"` → `"deploy:main"` 뒤에 새 항목 `"stats:main"`이 붙어 반환된다

</details>

<details>
<summary><strong><code>ADM-PLG-8</code></strong> <code>[unit]</code> 등록된 플러그인들의 글쓰기 진단을 등록 순서대로 수집한다</summary>

- **전제**: 진단 항목을 1개씩 반환하는 두 플러그인 `seo`와 `style`이 순서대로 등록되어 있다
- **행동**: 현재 초안 맥락으로 `collectPluginDiagnostics(plugins, context)`를 호출한다
- **결과**:
  - `ADM-PLG-8.1` 고유 키 `"seo:<id>"`, `"style:<id>"`가 붙은 진단 항목 2개가 등록 순서대로 반환된다

</details>

<details>
<summary><strong><code>ADM-PLG-13</code></strong> <code>[unit]</code> 상태 줄 단추를 다른 단추 자리로 옮기면 바뀐 키 순서를 계산한다</summary>

- **전제**: 현재 키 순서 `["deploy:main", "seo:main", "stats:main"]`이 있다
- **행동**: `"stats:main"`을 `"deploy:main"` 자리로 옮겨 `reorderStatusBarKeys(keys, "stats:main", "deploy:main")`을 호출한다
- **결과**:
  - `ADM-PLG-13.1` `["stats:main", "deploy:main", "seo:main"]`이 반환된다

</details>

<details>
<summary><strong><code>ADM-PLG-17</code></strong> <code>[unit]</code> 등록된 플러그인의 사이드바 페이지를 등록 순서대로 추리고 겹치는 항목은 먼저 등록한 것만 남긴다</summary>

- **전제**: 같은 페이지 `id: "list"`를 두 번 가진 첫 번째 `"inbox"` 플러그인, 페이지 `id: "overview"`를 가진 `"analytics"` 플러그인, 그리고 같은 이름 `"inbox"`로 등록된 두 번째 플러그인이 있다
- **행동**: `resolvePluginPages(plugins)`를 호출한다
- **결과**:
  - `ADM-PLG-17.1` 첫 번째 `"inbox"`의 첫 `"inbox:list"`와 `"analytics:overview"`만 등록 순서대로 반환된다

</details>

<details>
<summary><strong><code>ADM-PLG-27</code></strong> <code>[unit]</code> 등록된 플러그인의 도구 탭을 등록 순서대로 추리고 겹치는 항목은 먼저 등록한 것만 남긴다</summary>

- **전제**: 같은 도구 탭 `id: "data"`를 서로 다른 라벨(`"데이터 1"`, `"데이터 2"`)로 두 번 가진 첫 번째 `"transfer"` 플러그인, 도구 탭 `id: "audit"`을 가진 `"seo"` 플러그인, 그리고 같은 이름 `"transfer"`로 별도 탭 `id: "extra"`를 가진 두 번째 플러그인이 있다
- **행동**: `resolvePluginToolsTabs(plugins)`를 호출한다
- **결과**:
  - `ADM-PLG-27.1` 첫 번째 `"transfer"`의 `"데이터 1"`(`transfer:data`)과 `"seo"`의 `seo:audit`만 등록 순서대로 반환된다
  - `ADM-PLG-27.2` 중복 `"transfer"` 플러그인의 `transfer:extra`는 제외된다

</details>

<details>
<summary><strong><code>ADM-PLG-29</code></strong> <code>[unit]</code> 등록된 플러그인의 설정 탭을 등록 순서대로 추리고 겹치는 항목은 먼저 등록한 것만 남긴다</summary>

- **전제**: 같은 설정 탭 `id: "index"`를 서로 다른 라벨(`"검색 1"`, `"검색 2"`)로 두 번 가진 첫 번째 `"search"` 플러그인, 설정 탭 `id: "rules"`를 가진 `"seo"` 플러그인, 그리고 같은 이름 `"search"`로 별도 탭 `id: "extra"`를 가진 두 번째 플러그인이 있다
- **행동**: `resolvePluginSettingsTabs(plugins)`를 호출한다
- **결과**:
  - `ADM-PLG-29.1` 첫 번째 `"search"`의 `"검색 1"`(`search:index`)과 `"seo"`의 `seo:rules`만 등록 순서대로 반환된다
  - `ADM-PLG-29.2` 중복 `"search"` 플러그인의 `search:extra`는 제외된다

</details>

<details>
<summary><strong><code>ADM-PLG-31</code></strong> <code>[unit]</code> 이전 버전이 남긴 숨김 목록이 있어도 상태 줄 항목은 숨기지 않고 드래그 순서만 보존한다</summary>

- **전제**: 상태 줄 항목 `배포`(`deploy:main`), `SEO`(`seo:main`), `통계`(`stats:main`)를 등록한 플러그인들과 저장된 순서 `["seo:main", "gone:old"]`가 있다
- **행동**: `resolveStatusBarItems(plugins, context, ["seo:main", "gone:old"])`를 호출한다
- **결과**:
  - `ADM-PLG-31.1` 모든 등록 항목이 `["seo:main", "deploy:main", "stats:main"]` 순서로 반환되고 어느 항목도 숨겨지지 않는다

</details>

<details>
<summary><strong><code>ADM-PLG-18</code></strong> <code>[unit]</code> 플러그인이 서버 작업을 호출할 때 입력과 시험 실행·취소 옵션이 그대로 전달된다</summary>

- **전제**: 호출 인자를 기록하고 고정 결과를 돌려주는 `AdminCall`로 만든 `AdminPluginApi`와 `AbortController`가 있다
- **행동**: `api.resource("inbox").archive({ id: "m1" }, { dryRun: true, signal })`를 호출한다
- **결과**:
  - `ADM-PLG-18.1` 하위 `AdminCall`이 `{ resource: "inbox", action: "archive" }`, `{ id: "m1" }`, `{ dryRun: true, signal }`으로 1회 호출된다
  - `ADM-PLG-18.2` 하위 `AdminCall`의 반환값이 그대로 돌아온다

</details>

<details>
<summary><strong><code>ADM-PLG-19</code></strong> <code>[unit]</code> 플러그인이 화면 캐시를 새로 고칠 때 지정한 범위만 갱신되고 세션과 다른 범위는 건드리지 않는다</summary>

- **전제**: `["entries", "list"]`, `["inbox", "list"]`, `["media", "list"]`, `["session", "current"]` 쿼리가 캐시에 채워진 `QueryClient`로 만든 `AdminPluginApi`가 있다
- **행동**: `api.invalidate("entries", ["inbox", "list"], "session", ["session", "current"], "", [])`를 호출한다
- **결과**:
  - `ADM-PLG-19.1` `["entries", "list"]` 쿼리가 무효화된다
  - `ADM-PLG-19.2` `["inbox", "list"]` 쿼리가 무효화된다
  - `ADM-PLG-19.3` `["session", "current"]` 쿼리는 무효화되지 않는다
  - `ADM-PLG-19.4` 지정하지 않은 `["media", "list"]` 쿼리는 무효화되지 않는다

</details>

<details>
<summary><strong><code>ADM-PLG-25</code></strong> <code>[unit]</code> 플러그인이 쓰기 작업을 시험 실행하면 결과만 돌려주고 저장된 데이터를 바꾸지 않는다</summary>

- **전제**: 메모리 클라이언트에 연결된 `AdminPluginApi`와 초기 글 목록 스냅샷이 있다
- **행동**: `api.resource("entries").create({ collection: "posts", locale: "ko", fields: { title: "시험 글" } }, { dryRun: true })`를 호출한다
- **결과**:
  - `ADM-PLG-25.1` `collection: "posts"`, `fields.title: "시험 글"`을 담은 생성 결과가 반환된다
  - `ADM-PLG-25.2` 메모리 저장소 스냅샷은 호출 전과 그대로 유지된다

</details>

<details>
<summary><strong><code>ADM-PLG-38</code></strong> <code>[unit]</code> 플러그인 API의 <code>uploadMedia</code>는 호스트 업로드 경로로 파일을 등록하고 미디어 하위 쿼리 캐시를 모두 무효화한다</summary>

- **전제**: `["media", "list"]`, `["media", "batches"]`, `["session", "current"]` 쿼리가 캐시에 채워진 `QueryClient`, 호출 인자와 진행률 콜백을 기록하는 업로드 핸들러로 만든 `AdminPluginApi`, `File`과 `AbortController`가 있다
- **행동**: `api.uploadMedia(file, { folderId: "folder-inbox", onProgress, signal })`를 호출한다
- **결과**:
  - `ADM-PLG-38.1` 하위 업로드 핸들러가 `file`과 `{ folderId: "folder-inbox", onProgress, signal }`로 1회 호출되고 등록된 미디어 항목을 돌려준다
  - `ADM-PLG-38.2` `["media", "list"]`와 `["media", "batches"]` 쿼리가 모두 무효화되고 `["session", "current"]` 쿼리는 무효화되지 않는다

</details>

<details>
<summary><strong><code>ADM-PLG-39</code></strong> <code>[unit]</code> 등록된 플러그인의 미디어 사용처 렌더러를 추리고 예약 종류·빈 문자열·중복 종류·중복 플러그인을 제외한다</summary>

- **전제**: `"entry"`, `"template"`, `""`, `"  "`, 유효한 `"inbox"`(두 번 등록), 유효한 `"notes"` `mediaUses` 항목을 가진 플러그인들과, 선행 플러그인과 이름이 겹치면서 고유한 `"duplicate-plugin-kind"`를 가진 두 번째 플러그인이 등록되어 있다
- **행동**: `resolvePluginMediaUses(plugins)`를 호출한다
- **결과**:
  - `ADM-PLG-39.1` `"entry"`·`"template"`·빈 문자열·공백과 중복 `kind` 및 중복 이름 플러그인의 `"duplicate-plugin-kind"`는 제외되고 먼저 등록된 `"inbox"`와 `"notes"` 2개만 반환된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ADM-PLG-9</code></strong> <code>[unit]</code> 상태 줄 항목의 조건이나 라벨 계산에서 오류가 나면 그 항목만 건너뛴다</summary>

- **전제**: `when`에서 오류를 던지는 항목, `label` 함수에서 오류를 던지는 항목, 정상 항목 1개가 함께 등록되어 있다
- **행동**: `resolveStatusBarItems(plugins, context)`를 호출한다
- **결과**:
  - `ADM-PLG-9.1` 예외를 던지지 않고 정상 항목 1개만 반환한다

</details>

<details>
<summary><strong><code>ADM-PLG-10</code></strong> <code>[unit]</code> 글쓰기 진단 함수에서 오류가 나면 그 플러그인만 건너뛴다</summary>

- **전제**: `diagnoseEntry`에서 오류를 던지는 플러그인과 정상 진단 1개를 반환하는 플러그인이 함께 등록되어 있다
- **행동**: `collectPluginDiagnostics(plugins, context)`를 호출한다
- **결과**:
  - `ADM-PLG-10.1` 예외를 던지지 않고 정상 플러그인의 진단 1개만 반환한다

</details>

<details>
<summary><strong><code>ADM-PLG-11</code></strong> <code>[unit]</code> 플러그인 이름이나 항목 id가 겹치면 먼저 등록한 항목만 남긴다</summary>

- **전제**: 같은 항목 `id: "dup"`을 두 번 가진 첫 번째 `"alpha"` 플러그인과, 같은 이름 `"alpha"`로 등록된 두 번째 플러그인이 있다
- **행동**: `resolveStatusBarItems(plugins, context)`를 호출한다
- **결과**:
  - `ADM-PLG-11.1` 첫 번째 `"alpha"` 플러그인의 첫 `"alpha:dup"` 항목 하나만 반환된다

</details>

<details>
<summary><strong><code>ADM-PLG-20</code></strong> <code>[unit]</code> 주소에 쓸 수 없는 이름의 플러그인 페이지는 메뉴에서 제외된다</summary>

- **전제**: 빈 문자열, 슬래시(`/`), 역슬래시(`\`), 공백이 들어 있거나 값이 `.` 또는 `..`인 플러그인 이름 또는 페이지 `id`를 가진 항목들과 정상 페이지 1개가 함께 등록되어 있다
- **행동**: `resolvePluginPages(plugins)`를 호출한다
- **결과**:
  - `ADM-PLG-20.1` 안전하지 않은 페이지는 모두 제외되고 정상 페이지 1개만 반환된다

</details>

<details>
<summary><strong><code>ADM-PLG-21</code></strong> <code>[unit]</code> 플러그인은 세션과 관리자 계정 리소스에 접근할 수 없다</summary>

- **전제**: 호출 횟수를 세는 `AdminCall`로 만든 `AdminPluginApi`가 있다
- **행동**: `api.resource("session")`과 `api.resource("admin")`을 호출한다
- **결과**:
  - `ADM-PLG-21.1` 두 호출 모두 `FORBIDDEN` `AdminClientError`를 던진다
  - `ADM-PLG-21.2` 하위 `AdminCall`은 0회 호출된다

</details>

<details>
<summary><strong><code>ADM-PLG-22</code></strong> <code>[unit]</code> 플러그인은 어떤 연결 방식에서도 같은 모양의 오류를 받고 취소 오류는 그대로 전달된다</summary>

- **전제**: 정규화 계층 아래 원시 `AdminCall`이 각각 `AdminErrorCode`에 속한 코드(`code: "CONFLICT"`), `AdminErrorCode` 밖의 코드(`code: "METHOD_NOT_ALLOWED"`), 코드 없는 네트워크 오류(`TypeError`), 그리고 `AbortController.abort(reason)`으로 만든 취소 오류를 던지는 `AdminPluginApi`가 있다
- **행동**: 각 오류 조건에서 `api.resource("inbox").archive({ id: "m1" }, { signal })`를 호출한다
- **결과**:
  - `ADM-PLG-22.1` `AdminErrorCode`에 속한 코드(`"CONFLICT"`)는 같은 코드의 `AdminClientError`로 거절된다
  - `ADM-PLG-22.2` `AdminErrorCode` 밖의 코드와 코드 없는 오류는 `INTERNAL_ERROR` `AdminClientError`로 거절된다
  - `ADM-PLG-22.3` 취소 오류는 `AdminClientError`로 감싸지 않고 원래 취소 오류 객체 그대로 거절된다

</details>

<details>
<summary><strong><code>ADM-PLG-23</code></strong> <code>[unit]</code> 플러그인은 비어 있거나 슬래시·`.`·`..` 같은 잘못된 이름의 작업을 호출할 수 없다</summary>

- **전제**: 호출 횟수를 세는 `AdminCall`로 만든 `AdminPluginApi`가 있다
- **행동**: `api.resource`에 `""`, `"."`, `".."`, `"a/b"`, `"__proto__"`를 넘기고, 정상 리소스 Proxy에서 `""`, `"."`, `".."`, `"a/b"` 액션을 호출한다
- **결과**:
  - `ADM-PLG-23.1` 잘못된 리소스 이름은 모두 `BAD_REQUEST` `AdminClientError`를 던진다
  - `ADM-PLG-23.2` 잘못된 액션 호출은 모두 `BAD_REQUEST` `AdminClientError`로 거절된다
  - `ADM-PLG-23.3` 하위 `AdminCall`은 0회 호출된다

</details>

<details>
<summary><strong><code>ADM-PLG-24</code></strong> <code>[unit]</code> 플러그인 리소스 객체에서 Promise나 객체 기본 속성을 읽어도 서버 호출로 이어지지 않는다</summary>

- **전제**: 호출 횟수를 세는 `AdminCall`로 만든 `AdminPluginApi`가 있다
- **행동**: `api.resource("inbox")`에서 `"then"`, `"catch"`, `"finally"`, `"toJSON"`, `"toString"`, `"valueOf"`, `"constructor"`, `"__proto__"`, `"prototype"`, `Symbol.toStringTag`를 읽는다
- **결과**:
  - `ADM-PLG-24.1` 모든 속성 조회가 `undefined`를 돌려준다
  - `ADM-PLG-24.2` 하위 `AdminCall`은 0회 호출된다

</details>

<details>
<summary><strong><code>ADM-PLG-26</code></strong> <code>[unit]</code> 플러그인은 읽기 작업을 시험 실행할 수 없다</summary>

- **전제**: 메모리 클라이언트에 연결된 `AdminPluginApi`가 있다
- **행동**: `api.resource("entries").list({ collection: "posts" }, { dryRun: true })`를 호출한다
- **결과**:
  - `ADM-PLG-26.1` `BAD_REQUEST` `AdminClientError`로 거절된다

</details>

<details>
<summary><strong><code>ADM-PLG-28</code></strong> <code>[unit]</code> 주소에 쓸 수 없거나 내장 도구 이름과 겹치는 플러그인 도구 탭은 제외된다</summary>

- **전제**: 플러그인 이름 또는 탭 `id`에 빈 문자열·슬래시(`/`)·역슬래시(`\`)·공백·제어 문자·`.`·`..`·단독 UTF-16 대리 문자가 들어 있는 항목들, 내장 도구 이름과 대소문자 무시로 겹치는 플러그인(`"keys"`, `"Keys"`, `"templates"`, `"Templates"`)의 도구 탭들, 그리고 정상 도구 탭 1개가 함께 등록되어 있다
- **행동**: `resolvePluginToolsTabs(plugins)`를 호출한다
- **결과**:
  - `ADM-PLG-28.1` 안전하지 않거나 내장 이름과 겹치는 도구 탭은 모두 제외되고 정상 도구 탭 1개만 반환된다

</details>

<details>
<summary><strong><code>ADM-PLG-30</code></strong> <code>[unit]</code> 주소에 쓸 수 없거나 내장 설정 이름과 겹치는 플러그인 설정 탭은 제외된다</summary>

- **전제**: 플러그인 이름 또는 탭 `id`에 빈 문자열·슬래시(`/`)·역슬래시(`\`)·공백·제어 문자·`.`·`..`·단독 UTF-16 대리 문자가 들어 있는 항목들, 내장 설정 이름과 대소문자 무시로 겹치는 플러그인(`"site"`, `"Site"`, `"languages"`, `"collections"`, `"admin"`, `"ADMIN"`)의 설정 탭들, 그리고 정상 설정 탭 1개가 함께 등록되어 있다
- **행동**: `resolvePluginSettingsTabs(plugins)`를 호출한다
- **결과**:
  - `ADM-PLG-30.1` 안전하지 않거나 내장 이름과 겹치는 설정 탭은 모두 제외되고 정상 설정 탭 1개만 반환된다

</details>

<details>
<summary><strong><code>ADM-PLG-33</code></strong> <code>[unit]</code> 등록된 플러그인의 편집기 전체 화면 모드를 조건과 중복 제거를 거쳐 추린다</summary>

- **전제**: `when`이 참인 항목, `when`이 거짓인 항목, `when`에서 오류를 던지는 항목, 그리고 같은 `id`로 중복 등록된 항목이 주어져 있다
- **행동**: `resolveEditorViews(plugins, context)`를 호출한다
- **결과**:
  - `ADM-PLG-33.1` 예외를 던지지 않고 조건이 참인 첫 번째 정상 항목 1개만 반환한다

</details>

<details>
<summary><strong><code>ADM-PLG-37</code></strong> <code>[unit]</code> <code>placement: "topbar"</code>인 편집기 전체 화면 모드는 상태 줄 항목에서 제외되고 편집기 모드 목록에 <code>topbar</code>로 포함된다</summary>

- **전제**: `placement: "topbar"`인 `mdx:source`와 `placement`를 생략한 `revisions:history` 두 `editorViews`가 등록되어 있고, `savedOrder`에도 `"mdx:source"`가 들어 있는 편집 화면 맥락이 주어져 있다
- **행동**: `resolveStatusBarItems(plugins, context, savedOrder)`와 `resolveEditorViews(plugins, context)`를 각각 호출한다
- **결과**:
  - `ADM-PLG-37.1` `resolveStatusBarItems`는 `revisions:history`만 반환하고 `mdx:source`는 제외한다
  - `ADM-PLG-37.2` `resolveEditorViews`는 두 항목을 모두 반환하며 `mdx:source`는 `placement: "topbar"`, `revisions:history`는 `placement: "statusBar"`를 가진다

</details>

<details>
<summary><strong><code>ADM-PLG-35</code></strong> <code>[unit]</code> <code>AdminPluginApi</code>의 <code>href</code>와 <code>navigate</code>는 안전한 관리자 내부 경로만 현재 라우터 기준으로 변환·이동하고 외부·우회 주소는 차단한다</summary>

- **전제**: ① 라우터 경로 생성기(`to => to === "/" ? "/admin" : "/admin" + to`)와 이동 스파이가 연결된 `AdminPluginApi`와, ② 라우터 옵션을 넘기지 않고 만든 기본 `AdminPluginApi`가 각각 준비되어 있다
- **행동**: 안전한 내부 경로(`"/tools/keys"`, `"/c/posts/1?locale=ko&a=1"`)와 안전하지 않은 주소(`"https://evil.example"`, `"javascript:alert(1)"`, `"//evil.example/x"`, `"/\\evil.example"`, `""`, `"relative"`, `"/tools/keys#top"`, `"/tools/../admin"`, `"/tools/%2e%2e/keys"`, `"/a\nb"`)로 각각 `api.href`와 `api.navigate(..., { replace: true })`를 호출한다
- **결과**:
  - `ADM-PLG-35.1` 라우터가 연결된 API에서 `api.href`는 쿼리를 보존한 현재 라우터 주소(`"/admin/tools/keys"`, `"/admin/c/posts/1?locale=ko&a=1"`)를 돌려주고, `api.navigate`는 정확한 경로와 `{ replace: true }`로 이동 스파이를 호출한다
  - `ADM-PLG-35.2` 안전하지 않은 주소(외부·스킴·프래그먼트·원문/퍼센트 인코딩 점 세그먼트·제어 문자)에 대해 라우터가 연결된 `api.href`는 루트 주소(`"/admin"`)를 돌려주고 `api.navigate`는 이동 스파이를 호출하지 않는다
  - `ADM-PLG-35.3` 라우터 옵션 없이 만든 기본 API에서는 안전한 `api.href("/tools/keys")`가 `"/tools/keys"`, 안전하지 않은 주소가 `"/"`를 돌려주고, `api.navigate`는 예외 없이 무시된다

</details>

<details>
<summary><strong><code>ADM-PLG-40</code></strong> <code>[unit]</code> <code>uploadMedia</code>는 업로드 핸들러가 없으면 거절하고 일반 오류는 정규화한다</summary>

- **전제**: ① 업로드 핸들러 없이 만든 기본 `AdminPluginApi`, ② 알 수 없는 일반 `Error`를 던지는 업로드 핸들러 API, ③ `AdminClientError("BAD_REQUEST", ...)`를 던지는 업로드 핸들러 API가 준비되어 있다
- **행동**: 세 API에서 각각 `api.uploadMedia(file)`를 호출한다
- **결과**:
  - `ADM-PLG-40.1` 기본 API는 `NOT_FOUND` `AdminClientError`로 거절된다
  - `ADM-PLG-40.2` 일반 `Error`는 `INTERNAL_ERROR` `AdminClientError`로 정규화된다
  - `ADM-PLG-40.3` `BAD_REQUEST` `AdminClientError`는 같은 코드로 유지된다

</details>

<details>
<summary><strong><code>ADM-PLG-41</code></strong> <code>[unit]</code> <code>uploadMedia</code>가 취소되면 취소 원인을 원형 그대로 전파하고 취소 뒤 늦게 완료된 등록도 미디어 캐시에 반영한다</summary>

- **전제**: `["media", "batches"]` 쿼리가 캐시에 채워진 `QueryClient`와, `signal` 취소 시 `signal.reason`으로 거절하되 진행 중이던 서버 등록 완료 콜백(`onRegistered`)을 뒤늦게 호출할 수 있는 업로드 핸들러로 만든 `AdminPluginApi`, 사용자 정의 취소 원인(`new Error("user-stop")`)을 가진 `AbortController`가 있다
- **행동**: `api.uploadMedia(file, { signal })` 호출 중 `controller.abort(reason)`으로 취소한 뒤, 지연된 `onRegistered` 완료를 이어서 실행한다
- **결과**:
  - `ADM-PLG-41.1` 호출이 래핑 없이 동일한 `reason` 객체 그대로 거절된다
  - `ADM-PLG-41.2` 뒤늦은 등록 완료 뒤 `["media", "batches"]` 쿼리가 무효화된다

</details>

<details>
<summary><strong><code>ADM-PLG-42</code></strong> <code>[unit]</code> <code>AdminPluginApi</code>의 <code>insertBodyBlocks</code>와 <code>openStatusBar</code>는 연결된 핸들러로 위임하고 미연결 시 안전하게 기본 동작한다</summary>

- **전제**: ① `insertBodyBlocks` 스파이와 `openStatusBar` 스파이가 연결된 `AdminPluginApi`와, ② 기본 옵션만으로 만든 `AdminPluginApi`가 있다
- **행동**: 블록 배열로 `api.insertBodyBlocks(blocks)`를 호출하고 `"inbox:references"`로 `api.openStatusBar("inbox:references")`를 호출한다
- **결과**:
  - `ADM-PLG-42.1` 연결된 API에서는 두 스파이가 정확한 인자로 호출되고 `insertBodyBlocks`의 반환값이 그대로 전달된다
  - `ADM-PLG-42.2` 기본 API에서는 `insertBodyBlocks`가 예외 없이 `false`를 반환하고 `openStatusBar`는 예외 없이 무시된다

</details>

<details>
<summary><strong><code>ADM-PLG-43</code></strong> <code>[unit]</code> 등록된 플러그인의 편집기 슬래시 항목은 <code>when</code> 조건과 중복·예외를 걸러 추린다</summary>

- **전제**: `when`이 참인 항목, `when`이 거짓인 항목, `when`에서 오류를 던지는 항목, 같은 `id`로 중복 등록된 항목을 가진 플러그인 목록과 편집 맥락이 있다
- **행동**: `resolveEditorSlashItems(plugins, context)`를 호출한다
- **결과**:
  - `ADM-PLG-43.1` 예외를 던지지 않고 조건이 참인 첫 번째 정상 항목 1개만 반환한다

</details>

<details>
<summary><strong><code>ADM-PLG-44</code></strong> <code>[unit]</code> 새 글이 만들어지면 등록한 플러그인마다 한 번 알리고 한 플러그인의 오류가 나머지를 막지 않는다</summary>

- **전제**: `onEntryCreated`에서 오류를 던지는 플러그인, 정상 플러그인, 이름이 같은 중복 플러그인, `onEntryCreated`가 없는 플러그인이 등록되어 있다
- **행동**: `notifyEntryCreated(plugins, api, event)`를 호출한다
- **결과**:
  - `ADM-PLG-44.1` 예외를 던지지 않고, 이름마다 먼저 등록한 플러그인만 등록 차례대로 같은 `api`와 `event`로 한 번씩 호출된다

</details>

<details>
<summary><strong><code>ADM-PLG-45</code></strong> <code>[unit]</code> 편집 화면이 끝나면 등록한 플러그인마다 한 번 알리고 한 플러그인의 오류가 나머지를 막지 않는다</summary>

- **전제**: `onEditorSessionEnd`에서 오류를 던지는 플러그인과 정상 플러그인, `onEditorSessionEnd`가 없는 플러그인이 등록되어 있다
- **행동**: `notifyEditorSessionEnd(plugins, api, event)`를 호출한다
- **결과**:
  - `ADM-PLG-45.1` 예외를 던지지 않고 정상 플러그인이 같은 `api`와 `event`로 한 번 호출된다

</details>
