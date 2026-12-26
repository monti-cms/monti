# `pages/settings/` (설정) 인수 조건

[`docs/refactor/admin.md`](../../../refactor/admin.md) 3~5절, [`docs/acceptance/core/schema-config.md`](../../core/schema-config.md), [`docs/acceptance/admin/README.md`](../README.md)를 바탕으로 정한 설정 화면(`#/settings/$tab` · `#/settings/$plugin/$tab`)의 인수 조건이다.

| 영역 | 하는 일 | 주요 경계 · 거절 |
|---|---|---|
| 탭 · 플러그인 설정 탭 | 상단 `설정` 헤더와 탭 줄(`사이트` · `언어` · `컬렉션` · `관리자` · 등록된 플러그인 `settingsTabs`)을 표시하고, 플러그인 설정 탭에 `AdminPluginApi`를 전달한다 | 등록되지 않은 플러그인 설정 탭이면 탭 줄을 유지한 채 `페이지를 찾을 수 없어요` 표시, 플러그인 설정 탭 본문 오류 시 다른 탭 유지 및 `다시 시도` 복구 |
| 사이트 (`site`) | `config.get`으로 현재 사이트 이름을 표시하고, 개발 서버(`config.dev === true`)에서 사이트 이름 수정 · `되돌리기` · `저장`(`config.update`)을 제공한다 | 운영 서버(`config.dev !== true`)에서는 읽기 전용으로 표시하고 수정 컨트롤 미표시, `config.get` 응답의 내부 설정(`plugins` 등) 미노출, 빈/공백 이름 저장 거절, 서버 거절(`FORBIDDEN` 등) 시 입력값 유지 및 오류 안내, 저장 진행 중 중복 클릭 및 `되돌리기` 차단, 초기 조회 실패 시 오류 안내 및 `다시 시도` 복구, 백그라운드 재조회 실패 시 입력 중인 초안 유지, 미저장 변경 시 이탈 보호(`leaveGuard`) 연동 |
| 언어 (`languages`) | `schema.get`으로 콘텐츠 언어 목록과 첫 번째 언어(새 글의 기본 언어)의 `원문` 라벨을 보여 주고, 개발 서버(`config.dev === true`)에서 언어 추가 · 보조 언어 순서 변경(`위로` · `아래로`) · `원문으로 정하기` · `빼기`(`schema.update`, 기존 `collections` 보존)를 각 동작마다 즉시 적용한다 | 운영 서버(`config.dev !== true`)에서는 읽기 전용으로 표시하고 추가·편집 메뉴 미표시, 첫 번째 언어(`원문`)는 순서 이동에서 고정하고 `원문으로 정하기`·`빼기` 모두 확인 대화창 필수(취소 시 미호출), 빈 값·잘못된 문자·대소문자 무시 중복 코드 추가 거절(관리자 입력 규칙), 마지막 1개 언어 빼기 불가, 쓰기 진행 중 다른 변경 차단 및 서버 거절 시 목록·입력 유지, 초기 조회 실패 시 오류 안내 및 `다시 시도` 복구 |
| 컬렉션 (`collections`) | `schema.get`으로 스키마의 모든 컬렉션(이름 · 키 · 설명 · `본문` 라벨 · 필드 수)과 8종 필드 표(이름 · 키 · 종류 · 필수 · 세부 옵션 · 조건부 분기 하위 필드)를 개발·운영 서버 모두에서 읽기 전용으로 표시한다 | 등록된 컬렉션이 없으면 빈 상태 안내 표시, 초기 조회 실패 시 오류 안내 및 `다시 시도` 복구(개발 서버 시각 스키마 편집 UI는 후속 범위로 분리) |
| 관리자 (`admin`) | 이 브라우저의 개인 설정(`화면 모드` · `화면 언어` · 등록된 `상태 줄 도구`의 순서/보이기/초기화)을 `localStorage`에 즉시 반영하고 실제 테마·언어·상태 줄에 연동하며, 현재 로그인 계정 이메일과 `로그아웃`(`session.delete`)을 제공한다 | `화면 모드` 변경 시 `data-theme` 즉시 반영, `화면 언어` 변경 시 라벨 즉시 전환, `상태 줄 도구`(`monti.admin.statusBarTools`) 순서 변경·숨김 시 실제 상태 줄과 열린 팝업(숨길 때 닫힘, 다시 켤 때 닫힘 유지) 즉시 반영, 로그아웃 실패 시 오류 안내와 현재 화면 유지, 로그아웃 진행 중 중복 클릭 차단 |

> **공통 계약**:
> - **탭과 주소**: 내장 탭은 `site`(`사이트`), `languages`(`언어`), `collections`(`컬렉션`), `admin`(`관리자`) 넷이다. 플러그인 설정 탭은 `AdminPlugin.settingsTabs`(`#/settings/$plugin/$tab`)로 내장 탭 뒤에 등록 순서대로 붙는다. 탭 식별과 오류 경계 키에는 인코딩된 경로 쌍(`routeKey`)을 써서 콜론(`:`)이 포함된 이름끼리도 충돌하지 않는다.
> - **개발 서버 판정 (`config.dev === true`)**: 사이트 이름 수정(`config.update`)과 언어 구성 수정(`schema.update`)은 코어의 `config.get()`이 돌려준 `dev === true`일 때만 편집 컨트롤을 연다. 운영 서버(`dev !== true`)에서는 같은 화면이 읽기 전용으로 유지되고 편집 컨트롤만 사라진다. `config.get()` 응답에 내부 설정(`storage`·`plugins` 등)이 포함되어 있어도 UI에는 `name`만 표시한다(HTTP 응답 자체에서 내부 속성을 제거하는 변경은 이 PR 범위 밖이다).
> - **언어 변경 규칙과 확인 대화창**: 코어의 `schema.locales` 첫 번째 언어는 새 글의 기본 언어다(기존 글의 `source_locale`은 글별로 유지된다). 코어 `schemaShape`는 `locales`를 문자열 배열로만 검사하므로 빈 값·제어 문자·공백·슬래시·역슬래시·대소문자 무시 중복·마지막 1개 언어 제거 차단은 관리자 입력 규칙으로 `schema.update` 호출 전에 거절한다. 첫 번째 언어(`원문`)는 `위로`·`아래로` 이동 대상에서 고정해 첫 자리가 바뀌는 경로를 `원문으로 정하기` 하나로 통일하고, `원문으로 정하기`(새 글 기본 언어 변경 안내)와 `빼기`(언어 목록 제외 안내)는 반드시 확인 대화창을 거친다. 모든 언어 변경은 `schema.update`에 기존 `collections`를 그대로 담아 즉시 저장한다.
> - **라벨 어휘**: `원문`과 `본문`은 일반 라벨(`Badge` 등)로 표시하고 `StatusDot`은 발행 상태 3종(`초안` · `발행됨` · `바뀜`)에만 쓴다.
> - **백그라운드 재조회 보존**: `config.get`이나 `schema.get`의 초기 로딩(`data === undefined`)이 실패했을 때만 오류 안내와 `다시 시도`를 표시한다. 이미 데이터가 로드된 뒤의 백그라운드 재조회 실패로는 화면을 언마운트하거나 입력 중인 초안을 지우지 않는다.
> - **캐시 무효화와 쓰기 잠금**: `config.update` 성공 뒤 `config` 쿼리를 무효화해 사이드바 사이트 이름을 함께 갱신하고, `schema.update` 성공 뒤 `schema` 쿼리를 무효화한다. 모든 서버 쓰기(`config.update` · `schema.update` · `session.delete`)는 쓰기 잠금(`useWriteLock`)으로 진행 중 중복 클릭과 `되돌리기`·다른 변경을 막는다.
> - **개인 설정 경계 (`localStorage`)**: `화면 모드`(`monti.admin.screenMode`), `화면 언어`(`monti.admin.language`), `상태 줄 도구`(`monti.admin.statusBarTools`)는 서버 API를 호출하지 않고 브라우저 `localStorage`에만 저장한다. 화면 모드 전환은 사이드바 하단 임시 컨트롤에서 `설정 > 관리자`로 옮긴다.
> - **컬렉션 시각 편집 분리**: 이 단계의 `컬렉션` 탭은 현재 스키마 전체(8종 필드와 조건부 분기 하위 필드 포함)를 개발·운영 서버 모두에서 읽기 전용으로 확인하는 범위까지 담당하며, 개발 서버의 컬렉션·필드 생성/수정/삭제 UI는 별도 후속 슬라이스로 나눈다.
> - **시각 · 촉감 검증**: 여백·크기·색·모션 감각은 이 문서에 적지 않고 [`docs/refactor/admin.md`](../../../refactor/admin.md) 6절의 브라우저 3단계 검수와 오너 `agentation` 리뷰에서 확인한다.

---

## 화면 구성

- **메인 영역 (`PageShell`, `flushBottom`)**:
  - **폭 (`width`)**: `사이트` · `언어` · `관리자` 탭은 `"content"`(좌측 정렬 최대 640px `PageSection` 묶음), `컬렉션` · 플러그인 설정 탭은 `"full"`.
  - **상단 헤더 (`PageHeader`)**: 왼쪽 `설정` 제목.
  - **탭 줄 (`Tabs` · `TabList`)**: `사이트` · `언어` · `컬렉션` · `관리자` 뒤에 등록된 플러그인 `settingsTabs`를 등록 순서대로 배치한다.
  - **본문**: 선택된 탭의 내용 또는 `PluginErrorBoundary`로 감싼 플러그인 설정 탭 본문.
  - **상태 줄 (`StatusBarScope`)**: 앱 공통 하단 상태 줄에 연결된다(`{ screen: "other" }`).

---

## 1. 화면 흐름 (`[story]`)

### 핵심 요구사항

<details>
<summary><strong><code>ADM-SET-1</code></strong> <code>[story]</code> 기본 설정 화면에서 현재 사이트 이름과 내장 탭과 등록된 플러그인 설정 탭을 순서대로 표시하고 내부 설정은 노출하지 않는다</summary>

- **전제**: `config.get`이 `{ name: "Monti 블로그", dev: true, plugins: [{ name: "internal-secret-plugin" }] }`을 돌려주는 클라이언트와 플러그인 설정 탭 `검색`(`search:index`)이 등록되어 있다
- **행동**: 설정 화면의 `사이트` 탭을 연다
- **결과**:
  - `ADM-SET-1.1` 탭 줄에 `사이트`, `언어`, `컬렉션`, `관리자`, `검색` 탭이 순서대로 표시된다
  - `ADM-SET-1.2` `사이트` 탭이 활성 상태(`aria-selected="true"`)다
  - `ADM-SET-1.3` 사이트 이름 입력칸에 `"Monti 블로그"`가 표시된다
  - `ADM-SET-1.4` 내부 설정 값(`"internal-secret-plugin"`)은 화면에 표시되지 않는다

</details>

<details>
<summary><strong><code>ADM-SET-2</code></strong> <code>[story]</code> 개발 서버에서 사이트 이름을 수정해 저장하면 서버 설정과 화면이 갱신된다</summary>

- **전제**: 사이트 이름이 `"Monti 블로그"`인 개발 서버(`dev: true`)의 `사이트` 탭이 열려 있다
- **행동**: 사이트 이름 입력칸을 `"  Monti 저널  "`로 바꾸고 `저장` 버튼을 클릭한다
- **결과**:
  - `ADM-SET-2.1` `config.update`가 앞뒤 공백이 정리된 `{ name: "Monti 저널" }`로 호출된다
  - `ADM-SET-2.2` 사이트 이름 입력칸 값이 `"Monti 저널"`로 유지된다
  - `ADM-SET-2.3` `저장` 버튼이 다시 비활성화된다
  - `ADM-SET-2.4` 설정 저장 완료 토스트가 표시된다

</details>

<details>
<summary><strong><code>ADM-SET-3</code></strong> <code>[story]</code> 사이트 이름을 수정한 뒤 되돌리기를 누르면 저장된 이름으로 복원된다</summary>

- **전제**: 사이트 이름이 `"Monti 블로그"`인 개발 서버(`dev: true`)의 `사이트` 탭에서 입력칸 값을 `"임시 이름"`으로 바꾼 상태다
- **행동**: `되돌리기` 버튼을 클릭한다
- **결과**:
  - `ADM-SET-3.1` `config.update`가 호출되지 않는다
  - `ADM-SET-3.2` 사이트 이름 입력칸이 `"Monti 블로그"`로 돌아간다

</details>

<details>
<summary><strong><code>ADM-SET-4</code></strong> <code>[story]</code> 운영 서버에서는 사이트 이름이 읽기 전용으로 표시되고 수정 컨트롤이 나타나지 않는다</summary>

- **전제**: 사이트 이름이 `"Monti 블로그"`인 운영 서버(`dev: false`) 클라이언트가 준비되어 있다
- **행동**: 설정 화면의 `사이트` 탭을 연다
- **결과**:
  - `ADM-SET-4.1` 사이트 이름 `"Monti 블로그"`가 화면에 표시된다
  - `ADM-SET-4.2` 사이트 이름 입력칸과 `저장` 버튼이 표시되지 않는다

</details>

<details>
<summary><strong><code>ADM-SET-5</code></strong> <code>[story]</code> 언어 탭에서 콘텐츠 언어 목록과 원문 라벨을 보여 주고 개발 서버에서 새 언어를 추가한다</summary>

- **전제**: 콘텐츠 언어가 `["ko", "en"]`이고 컬렉션 정의가 들어 있는 개발 서버(`dev: true`)의 `언어` 탭이 열려 있다
- **행동**: 새 언어 입력칸에 `" ja "`를 입력하고 `언어 추가`를 제출한다
- **결과**:
  - `ADM-SET-5.1` 첫 번째 언어(`ko`)에 `원문` 라벨이 표시된다
  - `ADM-SET-5.2` `schema.update`가 기존 `collections`를 그대로 유지한 채 `locales: ["ko", "en", "ja"]`를 담아 호출된다
  - `ADM-SET-5.3` 목록에 `ja` 언어가 추가된다
  - `ADM-SET-5.4` 설정 저장 완료 토스트가 표시된다

</details>

<details>
<summary><strong><code>ADM-SET-6</code></strong> <code>[story]</code> 개발 서버의 언어 탭에서 보조 언어 순서를 옮겨 저장하고 첫 번째 원문 언어 자리는 고정한다</summary>

- **전제**: 콘텐츠 언어가 `["ko", "en", "ja"]`인 개발 서버(`dev: true`)의 `언어` 탭이 열려 있다
- **행동**: 세 번째 언어(`ja`)의 `…` 메뉴에서 `위로`를 클릭한다
- **결과**:
  - `ADM-SET-6.1` `schema.update`가 기존 `collections`를 유지한 채 `locales: ["ko", "ja", "en"]`을 담아 호출된다
  - `ADM-SET-6.2` 목록에서 `ja`가 `en`보다 앞에 표시되고 `ko`가 첫 번째(`원문`)를 유지한다

</details>

<details>
<summary><strong><code>ADM-SET-7</code></strong> <code>[story]</code> 개발 서버의 언어 탭에서 원문으로 정하기 확인 대화창에서 승인하면 첫 번째 언어로 옮긴다</summary>

- **전제**: 콘텐츠 언어가 `["ko", "en"]`인 개발 서버(`dev: true`)의 `언어` 탭이 열려 있다
- **행동**: 두 번째 언어(`en`)의 `…` 메뉴에서 `원문으로 정하기`를 누르고 확인 대화창에서 승인한다
- **결과**:
  - `ADM-SET-7.1` 확인 대화창에 새 글 기본 언어 변경 안내가 표시되고 승인 전에는 `schema.update`가 호출되지 않는다
  - `ADM-SET-7.2` 승인하면 `schema.update`가 기존 `collections`를 유지한 채 `locales: ["en", "ko"]`를 담아 호출된다
  - `ADM-SET-7.3` `en`이 첫 번째 언어(`원문`)로 표시된다

</details>

<details>
<summary><strong><code>ADM-SET-34</code></strong> <code>[story]</code> 개발 서버의 언어 탭에서 원문으로 정하기 확인 대화창에서 취소하면 원문 언어가 그대로 남는다</summary>

- **전제**: 콘텐츠 언어가 `["ko", "en"]`인 개발 서버(`dev: true`)의 `언어` 탭이 열려 있다
- **행동**: 두 번째 언어(`en`)의 `…` 메뉴에서 `원문으로 정하기`를 누른 뒤 확인 대화창에서 `취소`를 클릭한다
- **결과**:
  - `ADM-SET-34.1` `schema.update`가 호출되지 않는다
  - `ADM-SET-34.2` `ko`가 첫 번째 언어(`원문`)로 그대로 남는다

</details>

<details>
<summary><strong><code>ADM-SET-8</code></strong> <code>[story]</code> 개발 서버의 언어 탭에서 언어 빼기 확인 대화창에서 취소하면 언어가 그대로 남는다</summary>

- **전제**: 콘텐츠 언어가 `["ko", "en"]`인 개발 서버(`dev: true`)의 `언어` 탭이 열려 있다
- **행동**: 두 번째 언어(`en`)의 `…` 메뉴에서 빼기를 누른 뒤 확인 대화창에서 `취소`를 클릭한다
- **결과**:
  - `ADM-SET-8.1` `schema.update`가 호출되지 않는다
  - `ADM-SET-8.2` 목록에 `ko`와 `en`이 그대로 남는다

</details>

<details>
<summary><strong><code>ADM-SET-9</code></strong> <code>[story]</code> 개발 서버의 언어 탭에서 언어 빼기 확인 대화창에서 승인하면 해당 언어가 제외된다</summary>

- **전제**: 콘텐츠 언어가 `["ko", "en"]`인 개발 서버(`dev: true`)의 `언어` 탭이 열려 있다
- **행동**: 두 번째 언어(`en`)의 `…` 메뉴에서 빼기를 누른 뒤 확인 대화창에서 승인한다
- **결과**:
  - `ADM-SET-9.1` `schema.update`가 기존 `collections`를 유지한 채 `locales: ["ko"]`를 담아 호출된다
  - `ADM-SET-9.2` 목록에서 `en`이 사라지고 `ko`만 남는다

</details>

<details>
<summary><strong><code>ADM-SET-10</code></strong> <code>[story]</code> 운영 서버의 언어 탭에서는 언어 목록이 읽기 전용으로 표시되고 편집 메뉴가 나타나지 않는다</summary>

- **전제**: 콘텐츠 언어가 `["ko", "en"]`인 운영 서버(`dev: false`) 클라이언트가 준비되어 있다
- **행동**: 설정 화면의 `언어` 탭을 연다
- **결과**:
  - `ADM-SET-10.1` `ko`(원문 라벨 포함)와 `en`이 목록에 표시된다
  - `ADM-SET-10.2` 언어 추가 입력칸과 행의 `…` 편집 메뉴가 표시되지 않는다

</details>

<details>
<summary><strong><code>ADM-SET-11</code></strong> <code>[story]</code> 컬렉션 탭에서 컬렉션을 전환하며 8종 필드 표와 조건부 하위 필드를 개발 서버에서도 읽기 전용으로 표시한다</summary>

- **전제**: 개발 서버(`dev: true`) 스키마에 설명과 본문이 있는 컬렉션(`posts`, `text`·`number`·`boolean`·`date`·`select`·`media`·`relation`·`conditional` 8종 필드와 조건부 분기 하위 필드·빈 분기 포함)과 본문이 없는 컬렉션(`tags`)이 정의되어 있다
- **행동**: 설정 화면의 `컬렉션` 탭을 열어 첫 번째 컬렉션(`posts`)을 확인한 뒤 컬렉션 전환에서 `tags`를 선택한다
- **결과**:
  - `ADM-SET-11.1` `posts` 선택 시 이름·키·설명·`본문` 라벨·필드 수가 표시되고, 8종 필드의 이름·키·종류·필수 표시와 세부 옵션(최대 길이·선택지·복수 허용·관계 대상 컬렉션·조건부 분기 하위 필드 및 빈 분기)이 한 표에 표시된다
  - `ADM-SET-11.2` `tags`로 전환하면 `본문` 라벨 없이 `tags`의 필드 표가 표시된다
  - `ADM-SET-11.3` 개발 서버에서도 컬렉션·필드 편집 입력칸이나 저장 버튼이 표시되지 않는다

</details>

<details>
<summary><strong><code>ADM-SET-12</code></strong> <code>[story]</code> 관리자 탭에서 화면 모드를 바꾸면 개인 설정에 저장되고 문서 테마에 즉시 적용된다</summary>

- **전제**: 화면 모드가 `"system"`인 상태에서 테마 동기화가 연결된 설정 화면의 `관리자` 탭이 열려 있다
- **행동**: 화면 모드를 `어둡게`로 바꾼다
- **결과**:
  - `ADM-SET-12.1` `localStorage`의 `monti.admin.screenMode`가 `"dark"`로 저장된다
  - `ADM-SET-12.2` 문서 루트(`document.documentElement`)의 `data-theme`이 `"dark"`가 된다

</details>

<details>
<summary><strong><code>ADM-SET-35</code></strong> <code>[story]</code> 관리자 탭에서 화면 언어를 바꾸면 개인 설정에 저장되고 화면 라벨이 즉시 전환된다</summary>

- **전제**: 화면 언어가 `"ko"`인 상태에서 설정 화면의 `관리자` 탭이 열려 있다
- **행동**: 화면 언어를 `English`로 바꾼다
- **결과**:
  - `ADM-SET-35.1` `localStorage`의 `monti.admin.language`가 `"en"`으로 저장된다
  - `ADM-SET-35.2` 설정 화면 제목과 탭 라벨이 영어로 바뀐다

</details>

<details>
<summary><strong><code>ADM-SET-13</code></strong> <code>[story]</code> 관리자 탭에서 상태 줄 도구의 순서를 옮기면 저장값과 실제 상태 줄 단추 순서가 즉시 바뀐다</summary>

- **전제**: 상태 줄 항목 `배포`(`deploy:main`)와 `SEO`(`seo:main`)를 등록한 플러그인들과 공통 상태 줄이 연결된 설정 화면의 `관리자` 탭이 열려 있다
- **행동**: 두 번째 도구(`SEO`)의 `위로` 버튼을 클릭한다
- **결과**:
  - `ADM-SET-13.1` `localStorage`의 `monti.admin.statusBarTools`의 `order`가 `["seo:main", "deploy:main"]`으로 저장된다
  - `ADM-SET-13.2` 관리자 탭 목록에서 `SEO`가 `배포`보다 앞에 표시된다
  - `ADM-SET-13.3` 하단 상태 줄에서도 `SEO` 단추가 `배포` 단추보다 앞에 표시된다

</details>

<details>
<summary><strong><code>ADM-SET-14</code></strong> <code>[story]</code> 관리자 탭에서 열린 상태 줄 도구를 숨기면 단추와 열린 팝업이 닫히고 다시 켜도 팝업은 닫혀 있다</summary>

- **전제**: 상태 줄 항목 `배포`(`deploy:main`)와 `SEO`(`seo:main`)가 등록되어 있고 하단 상태 줄에서 `SEO` 팝업이 열린 상태로 설정 화면의 `관리자` 탭이 열려 있다
- **행동**: `SEO` 도구의 보이기 토글을 끈 뒤 다시 켠다
- **결과**:
  - `ADM-SET-14.1` 토글을 끄면 `localStorage`의 `monti.admin.statusBarTools`의 `hidden`에 `"seo:main"`이 저장된다
  - `ADM-SET-14.2` 토글을 끄면 하단 상태 줄에서 `SEO` 단추와 열려 있던 `SEO` 팝업이 함께 사라진다
  - `ADM-SET-14.3` 토글을 다시 켜면 하단 상태 줄에 `SEO` 단추가 돌아오고 `SEO` 팝업은 닫힌 상태로 유지된다

</details>

<details>
<summary><strong><code>ADM-SET-15</code></strong> <code>[story]</code> 관리자 탭에서 상태 줄 도구 초기화를 누르면 저장된 순서와 숨김 설정이 기본값으로 돌아온다</summary>

- **전제**: `monti.admin.statusBarTools`에 `{ order: ["seo:main", "deploy:main"], hidden: ["seo:main"] }`가 저장된 상태로 공통 상태 줄이 연결된 설정 화면의 `관리자` 탭이 열려 있다
- **행동**: `기본값으로 되돌리기` 버튼을 클릭한다
- **결과**:
  - `ADM-SET-15.1` `localStorage`의 `monti.admin.statusBarTools`가 `{ order: [], hidden: [] }`으로 저장된다
  - `ADM-SET-15.2` 하단 상태 줄에 `배포`, `SEO` 단추가 기본 순서대로 모두 표시된다

</details>

<details>
<summary><strong><code>ADM-SET-16</code></strong> <code>[story]</code> 관리자 탭에서 로그인한 계정 이메일을 표시하고 로그아웃을 누르면 세션을 종료한다</summary>

- **전제**: `admin@example.dev` 계정으로 로그인된 상태에서 설정 화면의 `관리자` 탭이 열려 있다
- **행동**: `로그아웃` 버튼을 클릭한다
- **결과**:
  - `ADM-SET-16.1` 계정 구역에 `admin@example.dev`가 표시된다
  - `ADM-SET-16.2` `session.delete`가 1회 호출된다

</details>

<details>
<summary><strong><code>ADM-SET-17</code></strong> <code>[story]</code> 등록된 플러그인 설정 탭에서 해당 내용을 볼 수 있다</summary>

- **전제**: `api.resource("search").status({})`를 호출해 결과를 표시하는 플러그인 설정 탭(`search:index`)이 등록되어 있다
- **행동**: 설정 화면에서 `search:index` 플러그인 탭을 연다
- **결과**:
  - `ADM-SET-17.1` `search:index` 탭이 활성 상태(`aria-selected="true"`)다
  - `ADM-SET-17.2` 플러그인 설정 탭이 `AdminPluginApi`로 조회한 본문을 표시한다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ADM-SET-18</code></strong> <code>[story]</code> 사이트 이름이 비어 있거나 공백만 있으면 저장을 거절하고 입력 안내를 보여 준다</summary>

- **전제**: 개발 서버(`dev: true`)의 `사이트` 탭이 열려 있다
- **행동**: 사이트 이름 입력칸을 `"   "`으로 바꾸고 `저장` 버튼을 클릭한다
- **결과**:
  - `ADM-SET-18.1` `config.update`가 호출되지 않는다
  - `ADM-SET-18.2` 입력칸 근처에 필수 입력 안내가 표시된다

</details>

<details>
<summary><strong><code>ADM-SET-19</code></strong> <code>[story]</code> 사이트 이름 저장이 서버에서 거절되면 입력 중인 이름을 유지하고 오류 안내를 표시한다</summary>

- **전제**: `config.update`가 `FORBIDDEN`을 돌려주는 개발 서버(`dev: true`)의 `사이트` 탭이 열려 있다
- **행동**: 사이트 이름을 `"새 이름"`으로 바꾸고 `저장` 버튼을 클릭한다
- **결과**:
  - `ADM-SET-19.1` 입력칸에 `"새 이름"`이 그대로 유지된다
  - `ADM-SET-19.2` 권한 오류 안내가 표시된다

</details>

<details>
<summary><strong><code>ADM-SET-20</code></strong> <code>[story]</code> 사이트 이름 저장이 진행 중일 때 저장과 되돌리기를 막고 요청을 한 번만 보낸다</summary>

- **전제**: `config.update` 응답이 보류되는 개발 서버(`dev: true`)의 `사이트` 탭에서 사이트 이름을 `"진행 중 이름"`으로 바꾼 상태다
- **행동**: `저장` 버튼을 연속으로 두 번 클릭한다
- **결과**:
  - `ADM-SET-20.1` `config.update`가 1회만 호출된다
  - `ADM-SET-20.2` 요청이 진행 중인 동안 `저장` 버튼이 비활성화된다
  - `ADM-SET-20.3` 요청이 진행 중인 동안 `되돌리기` 버튼이 비활성화된다

</details>

<details>
<summary><strong><code>ADM-SET-36</code></strong> <code>[story]</code> 사이트 이름을 고치는 중 백그라운드 설정 재조회가 실패해도 입력 중인 초안이 유지된다</summary>

- **전제**: 개발 서버(`dev: true`)의 `사이트` 탭을 열어 사이트 이름을 `"작성 중인 이름"`으로 수정한 상태이며 이후 `config.get` 재조회가 오류를 돌려준다
- **행동**: `config` 쿼리를 다시 조회한다
- **결과**:
  - `ADM-SET-36.1` 초기 불러오기 오류 화면으로 덮이지 않고 사이트 이름 입력칸이 유지된다
  - `ADM-SET-36.2` 입력칸의 값 `"작성 중인 이름"`이 그대로 남는다

</details>

<details>
<summary><strong><code>ADM-SET-21</code></strong> <code>[story]</code> 언어 탭에서 이미 있는 언어 코드는 대소문자가 달라도 추가를 거절한다</summary>

- **전제**: 콘텐츠 언어가 `["ko", "en"]`인 개발 서버(`dev: true`)의 `언어` 탭이 열려 있다
- **행동**: 새 언어 입력칸에 `"EN"`을 입력하고 `언어 추가`를 제출한다
- **결과**:
  - `ADM-SET-21.1` `schema.update`가 호출되지 않는다
  - `ADM-SET-21.2` 중복 언어 안내 문구가 표시된다

</details>

<details>
<summary><strong><code>ADM-SET-37</code></strong> <code>[story]</code> 언어 탭에서 공백이나 슬래시가 섞인 잘못된 언어 코드는 추가를 거절한다</summary>

- **전제**: 콘텐츠 언어가 `["ko", "en"]`인 개발 서버(`dev: true`)의 `언어` 탭이 열려 있다
- **행동**: 새 언어 입력칸에 `"fr / 1"`을 입력하고 `언어 추가`를 제출한다
- **결과**:
  - `ADM-SET-37.1` `schema.update`가 호출되지 않는다
  - `ADM-SET-37.2` 올바른 언어 코드 형식이 아니라는 안내 문구가 표시된다

</details>

<details>
<summary><strong><code>ADM-SET-38</code></strong> <code>[story]</code> 언어 변경이 진행 중이거나 서버에서 거절되면 중복 요청을 막고 기존 목록과 입력값을 유지한다</summary>

- **전제**: `schema.update`가 응답을 보류했다가 `FORBIDDEN`으로 거절하는 개발 서버(`dev: true`)의 `언어` 탭이 열려 있다
- **행동**: 새 언어 입력칸에 `"ja"`를 입력하고 `언어 추가`를 제출한 뒤 응답이 보류 중인 동안 추가 버튼을 다시 누르고 실패 응답을 완료한다
- **결과**:
  - `ADM-SET-38.1` `schema.update`가 1회만 호출된다
  - `ADM-SET-38.2` 요청이 진행 중인 동안 언어 추가 버튼이 비활성화된다
  - `ADM-SET-38.3` 거절 뒤 권한 오류 안내가 표시된다
  - `ADM-SET-38.4` 기존 언어 목록과 입력칸의 `"ja"`가 그대로 유지된다

</details>

<details>
<summary><strong><code>ADM-SET-22</code></strong> <code>[story]</code> 콘텐츠 언어가 하나뿐이면 언어 빼기를 실행할 수 없다</summary>

- **전제**: 콘텐츠 언어가 `["ko"]` 하나뿐인 개발 서버(`dev: true`)의 `언어` 탭이 열려 있다
- **행동**: 유일한 언어(`ko`)의 `…` 메뉴를 연다
- **결과**:
  - `ADM-SET-22.1` `빼기` 메뉴 항목이 비활성화되어 있다

</details>

<details>
<summary><strong><code>ADM-SET-23</code></strong> <code>[story]</code> 사이트 설정을 처음 불러오지 못하면 오류 안내와 다시 시도 버튼을 보여 주고 재조회로 복구한다</summary>

- **전제**: 첫 번째 `config.get` 호출은 실패하고 두 번째 호출은 성공하는 클라이언트로 설정 화면의 `사이트` 탭을 연다
- **행동**: 오류 안내의 `다시 시도` 버튼을 클릭한다
- **결과**:
  - `ADM-SET-23.1` 재시도 전에는 불러오기 오류 안내와 `다시 시도` 버튼이 표시된다
  - `ADM-SET-23.2` 재시도 후 사이트 이름이 정상 표시된다

</details>

<details>
<summary><strong><code>ADM-SET-39</code></strong> <code>[story]</code> 스키마를 처음 불러오지 못하면 오류 안내와 다시 시도 버튼을 보여 주고 재조회로 복구한다</summary>

- **전제**: 첫 번째 `schema.get` 호출은 실패하고 두 번째 호출은 성공하는 클라이언트로 설정 화면의 `언어` 탭을 연다
- **행동**: 오류 안내의 `다시 시도` 버튼을 클릭한다
- **결과**:
  - `ADM-SET-39.1` 재시도 전에는 불러오기 오류 안내와 `다시 시도` 버튼이 표시된다
  - `ADM-SET-39.2` 재시도 후 콘텐츠 언어 목록이 정상 표시된다

</details>

<details>
<summary><strong><code>ADM-SET-24</code></strong> <code>[story]</code> 컬렉션 탭에 등록된 컬렉션이 없으면 빈 상태 안내를 표시한다</summary>

- **전제**: `collections`가 빈 객체인 스키마 클라이언트가 준비되어 있다
- **행동**: 설정 화면의 `컬렉션` 탭을 연다
- **결과**:
  - `ADM-SET-24.1` 등록된 컬렉션이 없다는 빈 상태 안내가 표시된다

</details>

<details>
<summary><strong><code>ADM-SET-25</code></strong> <code>[story]</code> 로그아웃 요청이 실패하면 오류 안내를 표시하고 현재 화면을 유지한다</summary>

- **전제**: `session.delete`가 `INTERNAL_ERROR`로 실패하는 클라이언트로 설정 화면의 `관리자` 탭이 열려 있다
- **행동**: `로그아웃` 버튼을 클릭한다
- **결과**:
  - `ADM-SET-25.1` 오류 안내 토스트가 표시된다
  - `ADM-SET-25.2` `관리자` 탭과 계정 이메일이 그대로 유지된다

</details>

<details>
<summary><strong><code>ADM-SET-26</code></strong> <code>[story]</code> 로그아웃 요청이 진행 중일 때 버튼을 다시 눌러도 요청이 한 번만 나간다</summary>

- **전제**: `session.delete` 응답이 보류되는 클라이언트로 설정 화면의 `관리자` 탭이 열려 있다
- **행동**: `로그아웃` 버튼을 연속으로 두 번 클릭한다
- **결과**:
  - `ADM-SET-26.1` `session.delete`가 1회만 호출된다
  - `ADM-SET-26.2` 요청이 진행 중인 동안 `로그아웃` 버튼이 비활성화된다

</details>

<details>
<summary><strong><code>ADM-SET-27</code></strong> <code>[story]</code> 등록되지 않은 플러그인 설정 탭에서는 탭 줄을 유지한 채 페이지를 찾을 수 없어요 안내를 표시한다</summary>

- **전제**: `search:index` 설정 탭만 등록되어 있다
- **행동**: 등록되지 않은 플러그인 설정 탭(`missing:tab`)으로 설정 화면을 연다
- **결과**:
  - `ADM-SET-27.1` 상단 탭 줄(`사이트`, `언어`, `컬렉션`, `관리자`, `검색`)이 유지된다
  - `ADM-SET-27.2` 본문에 `페이지를 찾을 수 없어요` 안내가 표시된다

</details>

<details>
<summary><strong><code>ADM-SET-28</code></strong> <code>[story]</code> 플러그인 설정 탭 본문에서 오류가 나도 다른 설정 탭은 그대로 동작하고 다시 시도로 복구할 수 있다</summary>

- **전제**: 첫 렌더에서만 오류를 던지는 플러그인 설정 탭(`broken:tab`)이 등록되어 있고 그 탭이 열려 있다
- **행동**: 오류 안내의 `다시 시도` 버튼을 클릭한다
- **결과**:
  - `ADM-SET-28.1` 재시도 전에는 본문에 오류 안내(`화면을 열지 못했어요`)와 `다시 시도` 버튼이 표시되고 상단 탭 줄은 그대로 동작한다
  - `ADM-SET-28.2` 재시도 후 플러그인 설정 탭의 정상 본문이 표시된다

</details>

---

## 2. 순수 계산 규칙 (`[unit]`)

### 핵심 요구사항

<details>
<summary><strong><code>ADM-SET-29</code></strong> <code>[unit]</code> 언어 목록에 새 언어를 추가하면 원본을 바꾸지 않고 끝에 더한 새 목록을 돌려준다</summary>

- **전제**: 원본 언어 목록 `["ko", "en"]`이 있다
- **행동**: `addLocale(locales, "ja")`를 호출한다
- **결과**:
  - `ADM-SET-29.1` 반환값이 `["ko", "en", "ja"]`이다
  - `ADM-SET-29.2` 원본 배열은 `["ko", "en"]` 그대로 유지된다

</details>

<details>
<summary><strong><code>ADM-SET-40</code></strong> <code>[unit]</code> 보조 언어의 순서를 옮기면 첫 번째 원문 언어 자리는 고정한 채 새 목록을 돌려준다</summary>

- **전제**: 원본 언어 목록 `["ko", "en", "ja"]`가 있다
- **행동**: `moveLocale(locales, "ja", -1)`을 호출한다
- **결과**:
  - `ADM-SET-40.1` 반환값이 `["ko", "ja", "en"]`이다
  - `ADM-SET-40.2` 원본 배열은 `["ko", "en", "ja"]` 그대로 유지된다

</details>

<details>
<summary><strong><code>ADM-SET-41</code></strong> <code>[unit]</code> 다른 언어를 원문으로 정하면 해당 언어를 맨 앞으로 옮긴 새 목록을 돌려준다</summary>

- **전제**: 원본 언어 목록 `["ko", "en", "ja"]`가 있다
- **행동**: `makeSourceLocale(locales, "ja")`를 호출한다
- **결과**:
  - `ADM-SET-41.1` 반환값이 `["ja", "ko", "en"]`이다
  - `ADM-SET-41.2` 원본 배열은 `["ko", "en", "ja"]` 그대로 유지된다

</details>

<details>
<summary><strong><code>ADM-SET-42</code></strong> <code>[unit]</code> 언어를 빼면 해당 언어만 제외한 새 목록을 돌려준다</summary>

- **전제**: 원본 언어 목록 `["ko", "en", "ja"]`가 있다
- **행동**: `removeLocale(locales, "en")`을 호출한다
- **결과**:
  - `ADM-SET-42.1` 반환값이 `["ko", "ja"]`이다
  - `ADM-SET-42.2` 원본 배열은 `["ko", "en", "ja"]` 그대로 유지된다

</details>

<details>
<summary><strong><code>ADM-SET-30</code></strong> <code>[unit]</code> 저장된 순서와 숨김 설정을 합쳐 관리자 탭의 상태 줄 도구 목록을 정리한다</summary>

- **전제**: 등록된 상태 줄 항목 셋(`deploy:main`, `seo:main`, `stats:main`)과 저장된 설정 `{ order: ["seo:main", "gone:old"], hidden: ["stats:main", "gone:old"] }`가 있다
- **행동**: `listAdminStatusBarTools(plugins, prefs)`를 호출한다
- **결과**:
  - `ADM-SET-30.1` 반환 순서가 `["seo:main", "deploy:main", "stats:main"]`이다
  - `ADM-SET-30.2` 각 항목의 표시 여부가 `[true, true, false]`이다

</details>

<details>
<summary><strong><code>ADM-SET-43</code></strong> <code>[unit]</code> 상태 줄 도구의 순서를 옮기고 표시를 전환하면 새 개인 설정 객체를 돌려준다</summary>

- **전제**: 도구 키 목록 `["seo:main", "deploy:main", "stats:main"]`과 저장된 설정 `{ order: ["seo:main", "deploy:main"], hidden: ["stats:main"] }`이 있다
- **행동**: `moveStatusBarTool(keys, prefs, "deploy:main", -1)`을 호출하고 그 결과에 `toggleStatusBarTool(..., "stats:main", true)`를 적용한다
- **결과**:
  - `ADM-SET-43.1` 이동 결과의 `order`가 `["deploy:main", "seo:main", "stats:main"]`이다
  - `ADM-SET-43.2` 표시 전환 결과의 `hidden`이 `[]`이다

</details>

<details>
<summary><strong><code>ADM-SET-31</code></strong> <code>[unit]</code> 8종 필드의 세부 속성과 조건부 분기 하위 필드를 읽기용 요약 정보로 정리한다</summary>

- **전제**: `text(max: 80)`, `number`, `boolean`, `date`, `select(options: ["a", "b"], many: true)`, `media(many: true)`, `relation(to: "tags", many: true)`, `conditional`(2개 분기와 각 하위 필드) 정의가 있다
- **행동**: `describeCollectionFields(fields)`를 호출한다
- **결과**:
  - `ADM-SET-31.1` 8종 최상위 필드의 키·종류·필수 여부·세부 정보(`max`, 선택지, 복수 허용, 대상 컬렉션)가 순서대로 반환된다
  - `ADM-SET-31.2` `conditional` 필드의 분기별 하위 필드들이 소속 분기 이름과 함께 반환된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ADM-SET-32</code></strong> <code>[unit]</code> 비어 있거나 공백만 있는 언어 코드는 거절하고 정상 코드는 앞뒤 공백을 정리한다</summary>

- **전제**: 기존 언어 목록 `["ko", "en-US"]`가 있다
- **행동**: `""`, `"   "`, `"  ja  "`에 대해 `validateNewLocale`을 호출한다
- **결과**:
  - `ADM-SET-32.1` `""`과 `"   "`은 `"empty"` 오류를 돌려준다
  - `ADM-SET-32.2` `"  ja  "`는 공백이 정리된 `"ja"`를 돌려준다

</details>

<details>
<summary><strong><code>ADM-SET-44</code></strong> <code>[unit]</code> 제어 문자나 공백·슬래시가 든 언어 코드와 대소문자 무시 중복 코드는 거절한다</summary>

- **전제**: 기존 언어 목록 `["ko", "en-US"]`가 있다
- **행동**: `"ko\n"`, `"fr / 1"`, `"a\\b"`, `"EN-us"`에 대해 `validateNewLocale`을 호출한다
- **결과**:
  - `ADM-SET-44.1` 제어 문자·공백·슬래시·역슬래시가 든 입력(`"ko\n"`, `"fr / 1"`, `"a\\b"`)은 공백 정리 전에 걸러져 `"invalid"` 오류를 돌려준다
  - `ADM-SET-44.2` 기존 언어와 대소문자 무시로 겹치는 `"EN-us"`는 `"duplicate"` 오류를 돌려준다

</details>

<details>
<summary><strong><code>ADM-SET-33</code></strong> <code>[unit]</code> 언어가 하나뿐이면 빼기 요청을 무시하고 첫 언어 이동이나 범위 밖 이동도 기존 목록을 유지한다</summary>

- **전제**: 단일 언어 목록 `["ko"]`와 2개 언어 목록 `["ko", "en"]`이 있다
- **행동**: `removeLocale(["ko"], "ko")`, `moveLocale(["ko", "en"], "ko", 1)`, `moveLocale(["ko", "en"], "en", -1)`, `moveLocale(["ko", "en"], "en", 1)`, `moveLocale(["ko", "en"], "missing", 1)`을 호출한다
- **결과**:
  - `ADM-SET-33.1` 단일 언어 제거는 `["ko"]`를 그대로 돌려준다
  - `ADM-SET-33.2` 첫 언어(`ko`) 아래 이동, 두 번째 언어(`en`)의 첫 자리 침범 이동, 맨 뒤 아래 이동, 없는 언어 이동은 모두 `["ko", "en"]`을 그대로 돌려준다

</details>
