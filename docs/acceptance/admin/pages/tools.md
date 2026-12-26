# `pages/tools/` (도구) 인수 조건

[`docs/refactor/admin.md`](../../../refactor/admin.md) 4~5절, [`docs/acceptance/core/keys.md`](../../core/keys.md), [`docs/acceptance/core/templates.md`](../../core/templates.md), [`docs/acceptance/admin/README.md`](../README.md)를 바탕으로 정한 도구 화면(`#/tools/$tab` · `#/tools/$plugin/$tab`)의 인수 조건이다.

| 영역 | 하는 일 | 주요 경계 · 거절 |
|---|---|---|
| 탭 · 플러그인 도구 탭 | 상단 `도구` 헤더와 탭 줄(`API 키` · `템플릿` · 등록된 플러그인 `toolsTabs`)을 표시하고, 플러그인 도구 탭에 `AdminPluginApi`를 전달한다 | 등록되지 않은 플러그인 탭이면 탭 줄을 유지한 채 `페이지를 찾을 수 없어요` 표시, 플러그인 탭 본문 오류 시 다른 탭 유지 및 `다시 시도` 복구 |
| API 키 (`keys`) | `keys.list`로 저장된 키 목록(`이름` · `서비스` · `••••<last4>` · `등록일`)을 정렬해 보여 주고, `새 키` 대화창 등록(`keys.create`), 저장 전·저장된 키 연결 확인(`keys.check`), 이름·선택 비밀 키 수정(`keys.update`), 확인 후 삭제(`keys.delete`)를 제공한다 | `SecretInput` 기본 마스킹 및 오류 안내에 비밀 키 원문 미노출, 필수값 누락·이름 중복(`CONFLICT`) 인라인 안내, 수정 시 서비스 읽기 전용·빈 비밀값 생략, 쓰기 중 중복 클릭 차단, 빈 목록·조회 실패 재시도, 연결 확인 실패(`BAD_REQUEST` · `NOT_FOUND`) 안내 및 삭제 실패 뒤 목록 재조회 |
| 템플릿 (`templates`) | `templates.list`로 템플릿 목록(`이름` · `컬렉션` · `수정일`)을 보여 주고 컬렉션 필터·이름 검색·정렬을 제공하며, 새 템플릿 만들기·편집 이동과 확인 후 즉시 삭제(`templates.delete`)를 제공한다 | 관리자 생성 규칙으로 본문 있는 컬렉션(`body: true`)이 없으면 `새 템플릿` 비활성, 휴지통 없이 즉시 삭제 안내·취소 유지·확인 삭제(`templates` · `media` 캐시 무효화), 빈 목록·검색 결과 없음 구분, 조회 실패 재시도 및 삭제 실패 뒤 목록 재조회 |

> **공통 계약**:
> - **탭과 주소**: 기본 내장 탭은 `keys`(`API 키`)와 `templates`(`템플릿`) 둘이다. 데이터 내보내기·가져오기 등은 플러그인(`toolsTabs`, `#/tools/$plugin/$tab`)으로 꽂힌다. 탭 식별과 오류 경계 키에는 인코딩된 경로 쌍(`routeKey`)을 써서 콜론(`:`)이 포함된 이름끼리도 충돌하지 않는다.
> - **표 · 메뉴 일관성**: `API 키`와 `템플릿` 표 모두 `useResizableColumns` + `<Table layout="fixed" bleed>` + `<TableHead interactive>`를 쓰며(열 너비는 `localStorage`의 `monti.admin.toolsView`에 저장), 행 우클릭(`ContextMenu`)과 우측 `…`(`Menu`)은 같은 메뉴 항목 컴포넌트를 공유한다. 상단 주 버튼(`새 키` · `새 템플릿`)은 `brand` 변형을, 대화창 확인은 `primary` 또는 `danger` 변형을 쓴다.
> - **API 키 보안 · 입력 규칙**: 저장된 키는 코어가 돌려주는 끝 4자리(`last4`)만 `••••<last4>` 형식으로 표시한다(코어 계약상 4자 이하로 저장된 키는 코어가 돌려준 `last4`가 그대로 보인다). 입력 칸은 `SecretInput`으로 기본 마스킹해 사용자가 직접 보기 버튼을 누를 때만 방금 입력한 값을 확인한다. `서비스`·`이름`·`비밀 키`는 앞뒤 공백을 정리해 검증·전송하며(`keys.create`·`keys.update`·저장 전 `keys.check`에 같은 정리 규칙 적용), 수정 시 `서비스`는 읽기 전용이고 `비밀 키`가 비어 있으면 `secret`을 생략해 기존 키를 유지한다. 어떤 오류 안내에도 입력한 비밀 키 원문을 포함하지 않는다.
> - **연결 확인 오류 안내**: 코어에서 `BAD_REQUEST`는 공급자 거절·복호화 실패 등, `NOT_FOUND`는 미등록 서비스·이미 삭제된 키 등에 쓰이므로 코드만으로 원인을 단정하지 않는 안내를 표시한다. 저장된 키 확인에서 `NOT_FOUND`가 오면 다른 탭에서 삭제됐을 수 있으므로 `keys` 목록을 무효화한다.
> - **템플릿 생성 · 삭제 규칙**: 코어 `templates.create`는 스키마 존재만 확인하지만, 관리자 화면은 본문이 없는 컬렉션에 템플릿을 만들지 않도록 `body: true` 컬렉션이 있을 때만 생성을 연다. `templates.delete`는 휴지통을 거치지 않고 즉시 영구 삭제하며 연결된 `media_uses`를 지우므로 확인 대화창에 즉시 삭제 안내를 표시하고, 삭제 성공 뒤 `templates`와 `media` 쿼리를 무효화한다. 키·템플릿 삭제가 실패한 뒤에도 해당 목록 쿼리를 무효화해 이미 사라진 항목을 정리한다.
> - **시각 · 촉감 검증**: 여백·크기·색·모션 감각은 이 문서에 적지 않고 [`docs/refactor/admin.md`](../../../refactor/admin.md) 6절의 브라우저 3단계 검수와 오너 `agentation` 리뷰에서 확인한다.

---

## 화면 구성

- **메인 영역 (`PageShell`, `width="full"`, `flushBottom`)**:
  - **상단 헤더 (`PageHeader`)**: 왼쪽 `도구` 제목(현재 탭에 따라 목록 개수 보조 표시), 오른쪽 현재 탭의 주 도구(`API 키`: `새 키` 버튼, `템플릿`: 검색 입력 + `새 템플릿` 버튼, 플러그인 탭: 비움).
  - **탭 줄 (`Tabs` · `TabList`)**: `API 키` · `템플릿` 뒤에 등록된 플러그인 `toolsTabs`를 등록 순서대로 배치한다.
  - **본문**: 선택된 탭의 표(활성 필터 시 `DataTableActiveFilters` 포함) 또는 `PluginErrorBoundary`로 감싼 플러그인 탭 본문.
  - **상태 줄 (`StatusBarScope`)**: 앱 공통 하단 상태 줄에 연결된다(`{ screen: "other" }`).

---

## 1. 화면 흐름 (`[story]`)

### 핵심 요구사항

<details>
<summary><strong><code>ADM-TLS-1</code></strong> <code>[story]</code> 기본 도구 화면에서 저장된 API 키 목록을 마스킹해 보여 주고 등록된 도구 탭을 표시한다</summary>

- **전제**: 서로 다른 시각에 등록된 API 키 둘(`openai` · `anthropic`)과 플러그인 도구 탭 `데이터`(`transfer:data`)가 등록되어 있다
- **행동**: 도구 화면의 `API 키` 탭을 연다
- **결과**:
  - `ADM-TLS-1.1` 탭 줄에 `API 키`, `템플릿`, `데이터` 탭이 순서대로 표시된다
  - `ADM-TLS-1.2` `API 키` 탭이 활성 상태(`aria-selected="true"`)다
  - `ADM-TLS-1.3` 두 키가 최근 등록순으로 표시되며 각 행에 이름, 서비스, `••••<last4>` 형식의 마스킹된 키, 등록일이 나타난다
  - `ADM-TLS-1.4` 헤더에 키 개수(`2개`)와 `새 키` 버튼이 표시된다

</details>

<details>
<summary><strong><code>ADM-TLS-2</code></strong> <code>[story]</code> 새 키 대화창에서 서비스와 이름과 비밀 키를 입력해 API 키를 등록한다</summary>

- **전제**: API 키가 1개 있는 도구 화면의 `API 키` 탭이 열려 있다
- **행동**: `새 키` 버튼을 눌러 서비스(`google`), 이름(`번역용 Gemini`), 비밀 키(`gk-test-9876`)를 입력하고 저장한다
- **결과**:
  - `ADM-TLS-2.1` `keys.create`가 `{ service: "google", name: "번역용 Gemini", secret: "gk-test-9876" }`로 호출된다
  - `ADM-TLS-2.2` 새 키 대화창이 닫힌다
  - `ADM-TLS-2.3` 새 키(`번역용 Gemini`, `••••9876`)가 목록에 표시된다
  - `ADM-TLS-2.4` 키 추가 완료 토스트가 표시된다

</details>

<details>
<summary><strong><code>ADM-TLS-3</code></strong> <code>[story]</code> 새 키 대화창에서 저장하기 전에 입력한 키의 연결을 미리 확인한다</summary>

- **전제**: `keys.check`가 `{ ok: true }`를 돌려주는 클라이언트로 연 도구 화면에서 `새 키` 대화창이 열려 있다
- **행동**: 서비스(` openai `), 비밀 키(` sk-check-1234 `)를 입력하고 `연결 확인` 버튼을 클릭한다
- **결과**:
  - `ADM-TLS-3.1` `keys.check`가 앞뒤 공백이 정리된 `{ service: "openai", secret: "sk-check-1234" }`로 호출된다
  - `ADM-TLS-3.2` 대화창 안에 연결 확인 성공 안내가 표시된다
  - `ADM-TLS-3.3` `keys.create`는 호출되지 않는다

</details>

<details>
<summary><strong><code>ADM-TLS-4</code></strong> <code>[story]</code> 저장된 API 키의 메뉴에서 연결을 확인한다</summary>

- **전제**: API 키 1개가 있고 `keys.check`가 `{ ok: true }`를 돌려주는 `API 키` 탭이 열려 있다
- **행동**: 해당 키 행의 `…` 메뉴에서 `연결 확인`을 클릭한다
- **결과**:
  - `ADM-TLS-4.1` `keys.check`가 `{ id }`로 호출된다
  - `ADM-TLS-4.2` 연결 확인 성공 토스트가 표시된다

</details>

<details>
<summary><strong><code>ADM-TLS-5</code></strong> <code>[story]</code> API 키 수정 대화창에서 이름만 바꾸면 기존 키를 유지한다</summary>

- **전제**: `openai` 서비스의 키(`작업용 OpenAI`, 끝 4자리 `a1F9`)가 있는 `API 키` 탭이 열려 있다
- **행동**: 해당 키 행의 `…` 메뉴에서 `수정`을 열어 이름을 `운영용 OpenAI`로 바꾸고 비밀 키는 비운 채 저장한다
- **결과**:
  - `ADM-TLS-5.1` 수정 대화창에서 서비스 입력칸이 수정 불가 상태로 표시된다
  - `ADM-TLS-5.2` `keys.update`가 `{ id, name: "운영용 OpenAI" }`로 호출되고 `secret`은 전달되지 않는다
  - `ADM-TLS-5.3` 목록에 이름이 `운영용 OpenAI`로 바뀐다
  - `ADM-TLS-5.4` 끝 4자리(`••••a1F9`)가 그대로 유지된다

</details>

<details>
<summary><strong><code>ADM-TLS-6</code></strong> <code>[story]</code> API 키 수정 대화창에서 새 비밀 키를 함께 입력하면 끝 4자리도 함께 바뀐다</summary>

- **전제**: `openai` 서비스의 키(`작업용 OpenAI`, 끝 4자리 `a1F9`)가 있는 `API 키` 탭이 열려 있다
- **행동**: 해당 키 행의 `…` 메뉴에서 `수정`을 열어 이름(`교체한 OpenAI`)과 새 비밀 키(`sk-new-7777`)를 입력하고 저장한다
- **결과**:
  - `ADM-TLS-6.1` `keys.update`가 `{ id, name: "교체한 OpenAI", secret: "sk-new-7777" }`로 호출된다
  - `ADM-TLS-6.2` 목록에 바뀐 이름(`교체한 OpenAI`)과 새 끝 4자리(`••••7777`)가 표시된다

</details>

<details>
<summary><strong><code>ADM-TLS-7</code></strong> <code>[story]</code> API 키 삭제 확인 대화창에서 취소하면 키가 그대로 남는다</summary>

- **전제**: API 키 2개가 있는 `API 키` 탭이 열려 있다
- **행동**: 첫째 키 행을 우클릭해 `삭제`를 누른 뒤 확인 대화창에서 `취소`를 클릭한다
- **결과**:
  - `ADM-TLS-7.1` `keys.delete`가 호출되지 않는다
  - `ADM-TLS-7.2` 두 키가 목록에 그대로 남는다

</details>

<details>
<summary><strong><code>ADM-TLS-8</code></strong> <code>[story]</code> API 키 삭제 확인 대화창에서 승인하면 키가 삭제된다</summary>

- **전제**: API 키 2개가 있는 `API 키` 탭이 열려 있다
- **행동**: 첫째 키 행의 `…` 메뉴에서 `삭제`를 누른 뒤 확인 대화창에서 삭제를 승인한다
- **결과**:
  - `ADM-TLS-8.1` `keys.delete({ id })`가 해당 키 `id`로 호출된다
  - `ADM-TLS-8.2` 해당 키가 목록에서 사라진다
  - `ADM-TLS-8.3` 삭제 완료 토스트가 표시된다

</details>

<details>
<summary><strong><code>ADM-TLS-9</code></strong> <code>[story]</code> 템플릿 탭에서 컬렉션 필터로 특정 컬렉션의 템플릿만 걸러 본다</summary>

- **전제**: `posts` 컬렉션 템플릿 둘(`공지 틀`, `리뷰 틀`)과 `notes` 컬렉션 템플릿 하나(`회의록`)가 있는 `템플릿` 탭이 열려 있다
- **행동**: `컬렉션` 열 헤더 필터에서 `글`을 선택한다
- **결과**:
  - `ADM-TLS-9.1` `posts` 템플릿 2개(`공지 틀`, `리뷰 틀`)만 표시된다
  - `ADM-TLS-9.2` 표 위에 활성 필터 칩(`컬렉션 · 글`)이 표시된다
  - `ADM-TLS-9.3` 헤더 개수가 `2개`로 바뀐다

</details>

<details>
<summary><strong><code>ADM-TLS-10</code></strong> <code>[story]</code> 템플릿 탭에서 이름으로 템플릿을 검색한다</summary>

- **전제**: 템플릿 셋(`공지 틀`, `리뷰 틀`, `회의록`)이 있는 `템플릿` 탭이 열려 있다
- **행동**: 상단 검색 칸에 `리뷰`를 입력하고 `Enter`를 누른다
- **결과**:
  - `ADM-TLS-10.1` `리뷰 틀` 1개만 표에 남는다
  - `ADM-TLS-10.2` 헤더 개수가 `1개`로 바뀐다

</details>

<details>
<summary><strong><code>ADM-TLS-11</code></strong> <code>[story]</code> 템플릿 행을 클릭하면 그 템플릿 편집 화면을 여는 콜백이 호출된다</summary>

- **전제**: 템플릿 `공지 틀`이 있는 `템플릿` 탭이 열려 있다
- **행동**: `공지 틀` 행을 클릭한다
- **결과**:
  - `ADM-TLS-11.1` `onEditTemplate` 콜백이 `공지 틀`의 `id`로 1회 호출된다

</details>

<details>
<summary><strong><code>ADM-TLS-12</code></strong> <code>[story]</code> 템플릿 삭제는 즉시 삭제 안내 확인창에서 승인할 때만 실행되고 목록과 미디어 목록을 새로 고친다</summary>

- **전제**: 템플릿 2개가 있고 미디어 쿼리가 캐시에 채워진 `템플릿` 탭이 열려 있다
- **행동**: 첫째 템플릿 행의 `…` 메뉴에서 `삭제`를 눌러 확인 대화창에서 승인한다
- **결과**:
  - `ADM-TLS-12.1` 확인 대화창에 휴지통을 거치지 않고 즉시 삭제된다는 안내가 표시된다
  - `ADM-TLS-12.2` `templates.delete({ id })`가 해당 `id`로 호출된다
  - `ADM-TLS-12.3` 해당 템플릿이 목록에서 사라진다
  - `ADM-TLS-12.4` 삭제 완료 토스트가 표시된다
  - `ADM-TLS-12.5` `templates` 쿼리가 무효화된다
  - `ADM-TLS-12.6` `media` 쿼리가 무효화된다

</details>

<details>
<summary><strong><code>ADM-TLS-13</code></strong> <code>[story]</code> 열린 플러그인 도구 탭이 전달받은 API로 서버 데이터를 불러온다</summary>

- **전제**: `data.export` 핸들러가 등록된 메모리 클라이언트와 `transfer:data` 도구 탭 플러그인이 연결된 도구 화면이 `transfer:data` 탭으로 열려 있다
- **행동**: 플러그인 도구 탭 안의 `내보내기` 버튼을 클릭한다
- **결과**:
  - `ADM-TLS-13.1` 플러그인 탭이 `AdminPluginApi`로 `data.export`를 호출한다
  - `ADM-TLS-13.2` 응답 결과가 플러그인 탭 본문에 표시된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ADM-TLS-14</code></strong> <code>[story]</code> 저장된 API 키가 없으면 빈 상태 안내와 새 키 버튼을 보여 준다</summary>

- **전제**: 저장된 API 키가 0개인 클라이언트로 도구 화면을 준비한다
- **행동**: 도구 화면의 `API 키` 탭을 연다
- **결과**:
  - `ADM-TLS-14.1` 빈 상태 안내 문구가 표시된다
  - `ADM-TLS-14.2` 헤더와 빈 상태에서 `새 키` 버튼을 눌러 등록 대화창을 열 수 있다

</details>

<details>
<summary><strong><code>ADM-TLS-15</code></strong> <code>[story]</code> API 키 목록 조회에 실패하면 오류 안내를 보여 주고 다시 시도로 복구한다</summary>

- **전제**: 첫 `keys.list` 호출은 `failOn`으로 실패하고 두 번째 호출부터 키 목록을 돌려주는 도구 화면의 `API 키` 탭이 열려 있다
- **행동**: 오류 안내의 `다시 시도` 버튼을 클릭한다
- **결과**:
  - `ADM-TLS-15.1` 처음에 조회 오류 안내와 `다시 시도` 버튼이 표시된다
  - `ADM-TLS-15.2` `다시 시도` 클릭 후 키 목록이 정상 표시된다

</details>

<details>
<summary><strong><code>ADM-TLS-16</code></strong> <code>[story]</code> 새 키 대화창에 필수 값이 비어 있으면 저장하지 않고 오류를 안내한다</summary>

- **전제**: `API 키` 탭에서 `새 키` 대화창이 열려 있다
- **행동**: 서비스·이름·비밀 키가 빈 상태로 저장 버튼을 클릭한다
- **결과**:
  - `ADM-TLS-16.1` `keys.create`가 호출되지 않는다
  - `ADM-TLS-16.2` 필수 입력 오류가 표시되고 대화창이 열려 있다

</details>

<details>
<summary><strong><code>ADM-TLS-17</code></strong> <code>[story]</code> 이미 있는 이름으로 API 키를 등록하면 이름 중복 오류를 안내하고 비밀 키 원문은 노출하지 않는다</summary>

- **전제**: `keys.create`가 `CONFLICT`를 돌려주는 클라이언트로 연 `API 키` 탭에서 `새 키` 대화창이 열려 있다
- **행동**: 서비스(`openai`), 중복 이름(`작업용 OpenAI`), 비밀 키(`sk-secret-do-not-leak`)를 입력하고 저장 버튼을 클릭한다
- **결과**:
  - `ADM-TLS-17.1` 이름 중복 오류가 표시되고 대화창이 닫히지 않는다
  - `ADM-TLS-17.2` 오류 문구에 입력한 비밀 키 원문(`sk-secret-do-not-leak`)이 포함되지 않는다

</details>

<details>
<summary><strong><code>ADM-TLS-18</code></strong> <code>[story]</code> API 키를 저장하는 동안 버튼을 다시 눌러도 중복 요청이 보내지지 않는다</summary>

- **전제**: `keys.create` 응답이 보류되는 클라이언트로 연 `API 키` 탭에서 `새 키` 대화창에 유효한 값이 입력되어 있다
- **행동**: 저장 버튼을 연속으로 두 번 클릭한 뒤 보류된 요청을 완료한다
- **결과**:
  - `ADM-TLS-18.1` 진행 중에는 저장 버튼이 비활성화된다
  - `ADM-TLS-18.2` `keys.create`가 정확히 1회만 호출된다

</details>

<details>
<summary><strong><code>ADM-TLS-19</code></strong> <code>[story]</code> API 키 연결 확인이 실패하면 원인 범위에 맞는 오류를 안내하고 비밀 키 원문은 노출하지 않는다</summary>

- **전제**: `keys.check`가 `BAD_REQUEST`를 돌려주는 클라이언트로 연 `API 키` 탭에서 `새 키` 대화창이 열려 있다
- **행동**: 서비스(`openai`), 비밀 키(`sk-bad-secret-9999`)를 입력하고 `연결 확인` 버튼을 클릭한다
- **결과**:
  - `ADM-TLS-19.1` 대화창 안에 키 확인 실패 안내가 표시된다
  - `ADM-TLS-19.2` 오류 안내에 입력한 비밀 키 원문(`sk-bad-secret-9999`)이 포함되지 않는다

</details>

<details>
<summary><strong><code>ADM-TLS-20</code></strong> <code>[story]</code> 저장된 API 키의 연결 확인이 대상을 찾지 못하면 안내를 표시하고 키 목록을 새로 고친다</summary>

- **전제**: `keys.check`가 `NOT_FOUND`를 돌려주는 클라이언트로 연 `API 키` 탭에 키 1개가 표시되어 있다
- **행동**: 해당 키 행의 `…` 메뉴에서 `연결 확인`을 클릭한다
- **결과**:
  - `ADM-TLS-20.1` 키를 찾을 수 없거나 연결을 확인할 수 없다는 오류 토스트가 표시된다
  - `ADM-TLS-20.2` `keys` 목록 쿼리가 다시 조회된다

</details>

<details>
<summary><strong><code>ADM-TLS-21</code></strong> <code>[story]</code> API 키 삭제가 실패하면 오류를 안내하고 키 목록을 새로 고친다</summary>

- **전제**: `keys.delete`가 `NOT_FOUND`로 실패하는 클라이언트로 연 `API 키` 탭에 키 1개가 표시되어 있다
- **행동**: 해당 키 행의 `…` 메뉴에서 `삭제`를 눌러 확인 대화창에서 승인한다
- **결과**:
  - `ADM-TLS-21.1` 오류 토스트가 표시된다
  - `ADM-TLS-21.2` `keys` 목록 쿼리가 다시 조회된다

</details>

<details>
<summary><strong><code>ADM-TLS-22</code></strong> <code>[story]</code> 본문이 있는 컬렉션이 없으면 새 템플릿 버튼을 비활성화하고 안내를 보여 준다</summary>

- **전제**: 스키마에 `body: false` 컬렉션만 있고 템플릿이 비어 있다
- **행동**: 도구 화면의 `템플릿` 탭을 연다
- **결과**:
  - `ADM-TLS-22.1` 헤더의 `새 템플릿` 버튼이 비활성화된다
  - `ADM-TLS-22.2` 본문 있는 컬렉션이 없어 템플릿을 만들 수 없다는 빈 상태 안내가 표시된다

</details>

<details>
<summary><strong><code>ADM-TLS-32</code></strong> <code>[story]</code> 템플릿 검색 결과가 없으면 결과 없음 안내와 필터 초기화 버튼을 보여 준다</summary>

- **전제**: 템플릿이 1개 이상 있는 `템플릿` 탭이 열려 있다
- **행동**: 상단 검색 칸에 일치하는 항목이 없는 검색어(`없는틀`)를 입력하고 `Enter`를 누른다
- **결과**:
  - `ADM-TLS-32.1` 검색 결과 없음 안내 문구가 표시된다
  - `ADM-TLS-32.2` 필터 초기화 버튼이 표시된다

</details>

<details>
<summary><strong><code>ADM-TLS-23</code></strong> <code>[story]</code> 템플릿 목록 조회에 실패하면 오류 안내를 보여 주고 다시 시도로 복구한다</summary>

- **전제**: 첫 `templates.list` 호출은 `failOn`으로 실패하고 두 번째 호출부터 템플릿 목록을 돌려주는 `템플릿` 탭이 열려 있다
- **행동**: 오류 안내의 `다시 시도` 버튼을 클릭한다
- **결과**:
  - `ADM-TLS-23.1` 처음에 조회 오류 안내와 `다시 시도` 버튼이 표시된다
  - `ADM-TLS-23.2` `다시 시도` 클릭 후 템플릿 목록이 정상 표시된다

</details>

<details>
<summary><strong><code>ADM-TLS-24</code></strong> <code>[story]</code> 템플릿 삭제가 실패하면 오류를 안내하고 템플릿 목록을 새로 고친다</summary>

- **전제**: `templates.delete`가 `NOT_FOUND`로 실패하는 클라이언트로 연 `템플릿` 탭에 템플릿 1개가 표시되어 있다
- **행동**: 해당 템플릿 행의 `…` 메뉴에서 `삭제`를 눌러 확인 대화창에서 승인한다
- **결과**:
  - `ADM-TLS-24.1` 오류 토스트가 표시된다
  - `ADM-TLS-24.2` `templates` 목록 쿼리가 다시 조회된다

</details>

<details>
<summary><strong><code>ADM-TLS-25</code></strong> <code>[story]</code> 등록되지 않은 플러그인 도구 탭을 열면 탭 줄을 유지한 채 안내 문구를 보여 준다</summary>

- **전제**: 도구 화면에 등록되지 않은 플러그인 탭(`missing:none`)이 선택되어 있다
- **행동**: 도구 화면을 연다
- **결과**:
  - `ADM-TLS-25.1` 상단 `API 키` · `템플릿` 탭 줄이 그대로 유지된다
  - `ADM-TLS-25.2` 본문에 `페이지를 찾을 수 없어요` 안내 문구가 표시된다

</details>

<details>
<summary><strong><code>ADM-TLS-26</code></strong> <code>[story]</code> 오류가 난 플러그인 도구 탭에서도 다른 탭은 유지되고 다시 시도로 복구된다</summary>

- **전제**: 첫 렌더에서 오류를 던지고 복구 플래그가 켜지면 정상 내용을 그리는 플러그인 도구 탭 `broken:panel`이 열려 있다
- **행동**: 오류 안내를 확인한 뒤 복구 플래그를 켜고 `다시 시도` 버튼을 클릭한다
- **결과**:
  - `ADM-TLS-26.1` 오류 상태에서 상단 `API 키` · `템플릿` 탭 줄이 유지된다
  - `ADM-TLS-26.2` 본문에 오류 안내(`화면을 열지 못했어요`)가 표시된다
  - `ADM-TLS-26.3` `다시 시도` 클릭 후 `broken:panel`의 정상 내용이 표시된다

</details>

---

## 2. 순수 계산 규칙 (`[unit]`)

### 핵심 요구사항

<details>
<summary><strong><code>ADM-TLS-27</code></strong> <code>[unit]</code> API 키 목록을 이름·서비스·등록일 기준으로 정렬한다</summary>

- **전제**: 이름·서비스·등록일이 서로 다른 API 키 셋이 있다
- **행동**: `sortApiKeys`를 `created_at` 내림차순과 `name`·`service` 오름차순으로 호출한다
- **결과**:
  - `ADM-TLS-27.1` `created_at` 내림차순은 최근 등록된 키가 앞에 온다
  - `ADM-TLS-27.2` `name` 오름차순과 `service` 오름차순은 해당 문자열 순으로 정렬된다

</details>

<details>
<summary><strong><code>ADM-TLS-28</code></strong> <code>[unit]</code> 저장된 API 키의 끝 네 자리를 가림 기호 뒤에 붙인다</summary>

- **전제**: 끝 4자리 문자열 `"a1F9"`가 있다
- **행동**: `maskKeyLast4("a1F9")`를 호출한다
- **결과**:
  - `ADM-TLS-28.1` `"••••a1F9"`를 돌려준다

</details>

<details>
<summary><strong><code>ADM-TLS-29</code></strong> <code>[unit]</code> 스키마에서 본문이 있는 컬렉션만 순서대로 추린다</summary>

- **전제**: `body: true`인 `posts`·`notes`와 `body: false`인 `tags`가 들어 있는 스키마가 있다
- **행동**: `bodyCollectionsOf(schema)`를 호출한다
- **결과**:
  - `ADM-TLS-29.1` `posts`와 `notes`만 돌려준다

</details>

<details>
<summary><strong><code>ADM-TLS-30</code></strong> <code>[unit]</code> 템플릿 목록을 컬렉션과 이름 검색어로 거르고 정렬한다</summary>

- **전제**: 서로 다른 컬렉션과 이름·수정일을 가진 템플릿 셋이 있다
- **행동**: `filterAndSortTemplates`를 컬렉션 필터·대소문자 무시 검색어·정렬 옵션과 함께 호출한다
- **결과**:
  - `ADM-TLS-30.1` 컬렉션과 검색어 조건을 모두 만족하는 템플릿만 지정한 정렬 순으로 돌려준다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ADM-TLS-31</code></strong> <code>[unit]</code> API 키 입력값을 검증하고 수정 시 빈 비밀 키는 요청에서 생략한다</summary>

- **전제**: 추가 모드와 수정 모드의 공백 포함 정상 입력과 빈 문자열·공백만 있는 입력들이 있다
- **행동**: `validateKeyForm`으로 추가·수정 입력을 검증한다
- **결과**:
  - `ADM-TLS-31.1` 추가 모드에서 `service`·`name`·`secret` 중 하나라도 비거나 공백뿐이면 필드 오류를 돌려준다
  - `ADM-TLS-31.2` 추가 모드 정상 입력은 `service`·`name`·`secret`의 앞뒤 공백을 정리한 요청 객체를 돌려준다
  - `ADM-TLS-31.3` 수정 모드에서 `secret`이 비어 있으면 `secret` 속성이 없는 `{ name }` 요청 객체를 돌려준다
  - `ADM-TLS-31.4` 수정 모드에서 `secret`에 공백 외 문자가 있으면 정리한 `{ name, secret }` 요청 객체를 돌려준다

</details>
