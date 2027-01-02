# `pages/tools/` (도구) 인수 조건

[`docs/refactor/admin.md`](../../../refactor/admin.md) 4~5절, [`docs/acceptance/core/keys.md`](../../core/keys.md), [`docs/acceptance/core/templates.md`](../../core/templates.md), [`docs/acceptance/admin/README.md`](../README.md)를 바탕으로 정한 도구 화면(`#/tools/$tab` · `#/tools/$plugin/$tab`)의 인수 조건이다.

| 영역 | 하는 일 | 주요 경계 · 거절 |
|---|---|---|
| 탭 · 플러그인 도구 탭 | 상단 `도구` 헤더와 탭 줄(`API 키` · `템플릿` · 등록된 플러그인 `toolsTabs`)을 표시하고, 플러그인 도구 탭에 `AdminPluginApi`를 전달한다 | 등록되지 않은 플러그인 탭이면 탭 줄을 유지한 채 `페이지를 찾을 수 없어요` 표시, 플러그인 탭 본문 오류 시 다른 탭 유지 및 `다시 시도` 복구 |
| API 키 (`keys`) | 플러그인이 등록한 키 서비스(`keys.services`)를 플러그인별로 묶고, 구역마다 저장된 키(`keys.list`: 이름 · 공급자 · `••••<last4>`)만 최근 등록순으로 둔다. 구역의 `키 등록` · `+ 키 추가`로 등록 대화창(`keys.create`)을 열어 공급자를 고르고(서비스가 하나면 고정), API 주소를 받는 공급자면 `Base URL`도 적으며, 저장 전·저장된 키 연결 확인(`keys.check`), 이름·공급자·`Base URL`·선택 비밀 키 수정(`keys.update`), 확인 후 삭제(`keys.delete`)를 제공한다 | `SecretInput` 기본 마스킹 및 오류 안내에 비밀 키 원문 미노출, 필수값 누락·맞지 않는 `Base URL`·비밀 키 없이 바꾼 공급자나 `Base URL`·이름 중복(`CONFLICT`) 인라인 안내, 수정 시 빈 비밀값 생략, 쓰기 중 중복 클릭 차단, 등록된 서비스가 없는 키는 따로 모아 삭제만 제공, 필요한 플러그인도 키도 없을 때의 안내, 서비스·키 조회 실패 재시도, 연결 확인 실패(`BAD_REQUEST` · `NOT_FOUND`) 안내 및 삭제 실패 뒤 목록 재조회 |
| 템플릿 (`templates`) | `templates.list`로 템플릿 목록(`이름` · `컬렉션` · `수정일`)을 보여 주고 컬렉션 필터·이름 검색·정렬을 제공하며, 새 템플릿 만들기·편집 이동과 확인 후 즉시 삭제(`templates.delete`)를 제공한다 | 관리자 생성 규칙으로 본문 있는 컬렉션(`body: true`)이 없으면 `새 템플릿` 비활성, 휴지통 없이 즉시 삭제 안내·취소 유지·확인 삭제(`templates` · `media` 캐시 무효화), 빈 목록·검색 결과 없음 구분, 조회 실패 재시도 및 삭제 실패 뒤 목록 재조회 |

> **공통 계약**:
> - **탭과 주소**: 기본 내장 탭은 `keys`(`API 키`)와 `templates`(`템플릿`) 둘이다. 데이터 내보내기·가져오기 등은 플러그인(`toolsTabs`, `#/tools/$plugin/$tab`)으로 꽂힌다. 탭 식별과 오류 경계 키에는 인코딩된 경로 쌍(`routeKey`)을 써서 콜론(`:`)이 포함된 이름끼리도 충돌하지 않는다.
> - **표 · 메뉴 일관성**: `템플릿` 표는 `useResizableColumns` + `<Table layout="fixed" bleed>` + `<TableHead interactive>`를 쓴다(열 너비는 `localStorage`의 `monti.admin.toolsView`에 저장). `API 키`는 표가 아니라 설정 화면과 같은 `PageSection layout="split"` 구역이다. 두 탭 모두 줄 우클릭(`ContextMenu`)과 우측 `…`(`Menu`)이 같은 메뉴 항목 컴포넌트를 공유한다. 상단 주 버튼(`새 템플릿`)은 `brand` 변형을, 대화창 확인은 `primary` 또는 `danger` 변형을 쓴다.
> - **키 서비스 출처**: 서비스 이름과 목록은 관리자 코드에 두지 않고 `keys.services`에서만 읽는다. 플러그인 구역의 제목은 같은 이름(`@monti-cms/` 범위는 빼고 견준다)의 관리자 플러그인이 떠 있으면 그 탭 라벨이고, 없으면 패키지 이름이다. 키 줄의 공급자는 서비스 이름이고, `base_url`이 있는 키는 그 호스트다.
> - **API 키 보안 · 입력 규칙**: 저장된 키는 코어가 돌려주는 끝 4자리(`last4`)만 `••••<last4>` 형식으로 표시한다(코어 계약상 4자 이하로 저장된 키는 코어가 돌려준 `last4`가 그대로 보인다). 입력 칸은 `SecretInput`으로 기본 마스킹해 사용자가 직접 보기 버튼을 누를 때만 방금 입력한 값을 확인한다. `이름`·`비밀 키`는 앞뒤 공백을 정리해 검증·전송하며(`keys.create`·`keys.update`·저장 전 `keys.check`에 같은 정리 규칙 적용), 서비스는 등록할 때도 수정할 때도 그 플러그인의 서비스 중에서만 고르고(다른 서비스로 바꾸면 이름만 남기고 `비밀 키`와 `Base URL`을 비운다), `Base URL`은 앞뒤 공백과 끝의 `/`를 떼어 코어와 같은 규칙으로 검증하며, 수정 시 `비밀 키`가 비어 있으면 `secret`·`service`·`base_url`을 생략해 기존 키와 공급자, 주소를 유지한다. 새 `비밀 키`를 적으면 공급자나 주소를 바꾸지 않았어도 `service`를(주소를 받는 공급자면 `base_url`도) 함께 보내, 창을 연 사이 다른 세션이 바꾼 공급자나 주소에 새 비밀 키가 저장되지 않게 한다. 저장된 비밀 키는 저장된 공급자와 주소로만 보내므로 `공급자`나 `Base URL`을 바꾸려면 `비밀 키`도 다시 입력해야 한다. 어떤 오류 안내에도 입력한 비밀 키 원문을 포함하지 않는다.
> - **연결 확인 오류 안내**: 코어에서 `BAD_REQUEST`는 공급자 거절·복호화 실패 등, `NOT_FOUND`는 미등록 서비스·이미 삭제된 키 등에 쓰이므로 코드만으로 원인을 단정하지 않는 안내를 표시한다. 저장된 키 확인에서 `NOT_FOUND`가 오면 다른 탭에서 삭제됐을 수 있으므로 `keys` 목록을 무효화한다.
> - **템플릿 생성 · 삭제 규칙**: 코어 `templates.create`는 스키마 존재만 확인하지만, 관리자 화면은 본문이 없는 컬렉션에 템플릿을 만들지 않도록 `body: true` 컬렉션이 있을 때만 생성을 연다. `templates.delete`는 휴지통을 거치지 않고 즉시 영구 삭제하며 연결된 `media_uses`를 지우므로 확인 대화창에 즉시 삭제 안내를 표시하고, 삭제 성공 뒤 `templates`와 `media` 쿼리를 무효화한다. 키·템플릿 삭제가 실패한 뒤에도 해당 목록 쿼리를 무효화해 이미 사라진 항목을 정리한다.
> - **시각 · 촉감 검증**: 여백·크기·색·모션 감각은 이 문서에 적지 않고 [`docs/refactor/admin.md`](../../../refactor/admin.md) 6절의 브라우저 3단계 검수와 오너 `agentation` 리뷰에서 확인한다.

---

## 화면 구성

- **메인 영역 (`PageShell`, `width="full"`, `flushBottom`)**:
  - **상단 헤더 (`PageHeader`)**: 왼쪽 `도구` 제목(현재 탭에 따라 목록 개수 보조 표시), 오른쪽 현재 탭의 주 도구(`API 키`: 비움, `템플릿`: 검색 입력 + `새 템플릿` 버튼, 플러그인 탭: 비움).
  - **탭 줄 (`Tabs` · `TabList`)**: `API 키` · `템플릿` 뒤에 등록된 플러그인 `toolsTabs`를 등록 순서대로 배치한다.
  - **본문**: `API 키`의 플러그인 구역들과 `사용하지 않는 키` 구역, `템플릿`의 표(활성 필터 시 `DataTableActiveFilters` 포함), 또는 `PluginErrorBoundary`로 감싼 플러그인 탭 본문.
  - **상태 줄 (`StatusBarScope`)**: 앱 공통 하단 상태 줄에 연결된다(`{ screen: "other" }`).

---

## 1. 화면 흐름 (`[story]`)

### 핵심 요구사항

<details>
<summary><strong><code>ADM-TLS-1</code></strong> <code>[story]</code> 기본 도구 화면에서 저장된 API 키를 플러그인별로 묶어 마스킹해 보여 주고 등록된 도구 탭을 표시한다</summary>

- **전제**: `anthropic` 키 둘과 `openai` 키 하나가 서로 다른 시각에 등록되어 있고 플러그인 도구 탭 `데이터`(`transfer:data`)가 있다
- **행동**: 도구 화면의 `API 키` 탭을 연다
- **결과**:
  - `ADM-TLS-1.1` 탭 줄에 `API 키`, `템플릿`, `데이터` 탭이 순서대로 표시된다
  - `ADM-TLS-1.2` `API 키` 탭이 활성 상태(`aria-selected="true"`)다
  - `ADM-TLS-1.3` `AI` 구역에 키 셋이 서비스와 관계없이 최근 등록순으로 이름, 공급자(`Anthropic`·`OpenAI`), `••••<last4>` 형식의 마스킹된 키와 함께 나타나고 등록일은 보이지 않는다
  - `ADM-TLS-1.4` 헤더에 키 개수(`키 3개`)만 표시되고 `새 키` 버튼은 없다

</details>

<details>
<summary><strong><code>ADM-TLS-2</code></strong> <code>[story]</code> 플러그인의 키 추가 버튼으로 공급자를 고르고 이름과 비밀 키를 입력해 API 키를 등록한다</summary>

- **전제**: API 키가 1개 있는 도구 화면의 `API 키` 탭이 열려 있다
- **행동**: `AI 키 추가` 버튼을 눌러 `공급자`에서 `Google`을 고르고 이름(`번역용 Gemini`), 비밀 키(`gk-test-9876`)를 입력하고 `등록`을 누른다
- **결과**:
  - `ADM-TLS-2.1` `keys.create`가 `{ service: "google", name: "번역용 Gemini", secret: "gk-test-9876" }`로 호출된다
  - `ADM-TLS-2.2` 대화창이 닫힌다
  - `ADM-TLS-2.3` `AI` 구역의 맨 위에 새 키(`번역용 Gemini`, `Google`, `••••9876`)가 표시된다
  - `ADM-TLS-2.4` 키 등록 완료 토스트가 표시된다

</details>

<details>
<summary><strong><code>ADM-TLS-3</code></strong> <code>[story]</code> 키 등록 대화창에서 저장하기 전에 입력한 키의 연결을 미리 확인한다</summary>

- **전제**: `keys.check`가 `{ ok: true }`를 돌려주는 클라이언트로 연 도구 화면에서 `AI 키 등록` 대화창이 첫 공급자(`OpenAI`)가 골라진 채 열려 있다
- **행동**: 비밀 키(` sk-check-1234 `)를 입력하고 `연결 확인` 버튼을 클릭한다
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
  - `ADM-TLS-5.1` 수정 대화창 제목은 `API 키 수정`이고 `공급자`에 저장된 공급자(`OpenAI`)가 골라져 있다
  - `ADM-TLS-5.2` `keys.update`가 `{ id, name: "운영용 OpenAI" }`로 호출되고 `secret`은 전달되지 않는다
  - `ADM-TLS-5.3` 목록에 이름이 `운영용 OpenAI`로 바뀐다
  - `ADM-TLS-5.4` 끝 4자리(`••••a1F9`)가 그대로 유지된다

</details>

<details>
<summary><strong><code>ADM-TLS-6</code></strong> <code>[story]</code> API 키 수정 대화창에서 새 비밀 키를 함께 입력하면 끝 4자리도 함께 바뀐다</summary>

- **전제**: `openai` 서비스의 키(`작업용 OpenAI`, 끝 4자리 `a1F9`)가 있는 `API 키` 탭이 열려 있다
- **행동**: 해당 키 행의 `…` 메뉴에서 `수정`을 열어 이름(`교체한 OpenAI`)과 새 비밀 키(`sk-new-7777`)를 입력하고 저장한다
- **결과**:
  - `ADM-TLS-6.1` `keys.update`가 `{ id, service: "openai", name: "교체한 OpenAI", secret: "sk-new-7777" }`로 호출된다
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

<details>
<summary><strong><code>ADM-TLS-33</code></strong> <code>[story]</code> 한 서비스에 API 키를 여러 개 등록할 수 있다</summary>

- **전제**: `OpenAI`에 키가 하나 있고 `Google`에는 키가 없는 `API 키` 탭이 열려 있다
- **행동**: `AI 키 추가`로 `OpenAI` 키의 이름과 비밀 키를 입력해 등록한다
- **결과**:
  - `ADM-TLS-33.1` 키가 없는 `Google`은 목록에 표시되지 않는다
  - `ADM-TLS-33.2` `AI` 구역에 `OpenAI`의 새 키와 기존 키가 최근 등록순으로 함께 표시된다
  - `ADM-TLS-33.3` 등록한 뒤에도 `AI 키 추가` 버튼이 남아 있다

</details>

<details>
<summary><strong><code>ADM-TLS-34</code></strong> <code>[story]</code> API 키가 필요한 서비스를 요구한 플러그인마다 묶어 보여 준다</summary>

- **전제**: 설정 탭 라벨이 `AI`인 관리자 플러그인 `ai`가 떠 있고, `keys.services`가 `@monti-cms/ai`의 서비스 둘과 관리자 화면이 없는 플러그인 `newsletter`의 서비스 하나(설명 있음)를 섞어 돌려준다
- **행동**: `API 키` 탭에서 `AI 키 등록` 대화창의 `공급자` 목록을 열어 보고, 이어서 `Resend 키 등록` 대화창을 연다
- **결과**:
  - `ADM-TLS-34.1` 구역 제목이 등록 순서대로 `AI`(코드 `@monti-cms/ai`), `newsletter`로 표시된다
  - `ADM-TLS-34.2` `공급자` 목록에 그 플러그인의 서비스만 등록 순서대로 표시된다
  - `ADM-TLS-34.3` 서비스에 설명(`description`)이 있으면 등록 대화창에 표시된다

</details>

<details>
<summary><strong><code>ADM-TLS-35</code></strong> <code>[story]</code> 요구하는 플러그인이 없는 저장된 키는 맨 아래에 따로 모여 삭제만 할 수 있다</summary>

- **전제**: 등록된 서비스의 키 하나와 등록되지 않은 서비스(`resend`)의 키 하나가 저장되어 있다
- **행동**: `사용하지 않는 키` 구역에서 그 키의 `…` 메뉴를 열어 `삭제`를 누르고 확인 대화창에서 승인한다
- **결과**:
  - `ADM-TLS-35.1` 구역에 등록되지 않은 서비스의 키만 이름, 서비스 코드(`resend`), `••••<last4>`와 함께 표시된다
  - `ADM-TLS-35.2` 메뉴에 `삭제`만 있다
  - `ADM-TLS-35.3` 하나뿐이던 키를 삭제하면 `사용하지 않는 키` 구역이 사라진다

</details>

<details>
<summary><strong><code>ADM-TLS-37</code></strong> <code>[story]</code> API 주소를 받는 공급자를 고르면 Base URL을 함께 적어 연결을 확인하고 등록한다</summary>

- **전제**: API 주소를 받는 서비스(`openai-compatible`, 이름 `OpenAI 호환`)가 있는 `AI` 구역에서 `AI 키 등록` 대화창이 열려 있다
- **행동**: `공급자`에서 `OpenAI 호환`을 골라 이름, 앞뒤 공백과 끝의 `/`가 붙은 `Base URL`, 비밀 키를 입력하고 `연결 확인`과 `등록`을 차례로 누른다
- **결과**:
  - `ADM-TLS-37.1` 공급자를 고르기 전에는 없던 `Base URL` 칸이 예시 주소(`https://api.moonshot.ai/v1`)와 함께 나타난다
  - `ADM-TLS-37.2` `keys.check`가 정리된 `{ service, secret, base_url }`로 호출된다
  - `ADM-TLS-37.3` `keys.create`가 정리된 `{ service, name, secret, base_url }`로 호출된다
  - `ADM-TLS-37.4` 목록의 새 키에 공급자로 주소의 호스트(`api.moonshot.ai`)가 표시된다

</details>

<details>
<summary><strong><code>ADM-TLS-39</code></strong> <code>[story]</code> API 주소가 있는 키를 수정할 때 Base URL과 비밀 키를 함께 바꿔 연결을 확인하고 저장한다</summary>

- **전제**: `base_url`이 `https://api.moonshot.ai/v1`인 `openai-compatible` 키의 수정 대화창이 열려 있다
- **행동**: `연결 확인`을 누르고, `Base URL`을 고치고 비밀 키를 입력해 다시 누른 뒤 `저장`을 누른다
- **결과**:
  - `ADM-TLS-39.1` `Base URL` 칸에 저장된 주소가 들어 있고, 제목은 `API 키 수정`이며 `공급자`에 `OpenAI 호환`이 골라져 있다
  - `ADM-TLS-39.2` `keys.check`가 고치기 전에는 `{ id }`로, 고친 뒤에는 `{ service, secret, base_url }`로 호출된다
  - `ADM-TLS-39.3` `keys.update`가 `{ id, service, name, secret, base_url }`로 호출된다
  - `ADM-TLS-39.4` 목록의 공급자가 새 주소의 호스트로 바뀐다

</details>

<details>
<summary><strong><code>ADM-TLS-43</code></strong> <code>[story]</code> API 주소가 있는 키도 Base URL을 그대로 두면 비밀 키 없이 이름을 바꾼다</summary>

- **전제**: `base_url`이 있는 `openai-compatible` 키의 수정 대화창이 열려 있다
- **행동**: 이름만 바꾸고 `저장`을 누른다
- **결과**:
  - `ADM-TLS-43.1` `keys.update`가 `{ id, name }`으로 호출된다

</details>

<details>
<summary><strong><code>ADM-TLS-40</code></strong> <code>[story]</code> 키가 없는 플러그인은 안내와 키 등록 버튼 한 줄만 보이고 서비스가 하나면 공급자를 고르지 않는다</summary>

- **전제**: 서비스가 둘인 `AI`와 `Resend` 하나인 `newsletter`가 있고 저장된 키가 없다
- **행동**: `API 키` 탭에서 `Resend 키 등록` 버튼을 누른다
- **결과**:
  - `ADM-TLS-40.1` `AI` 구역에 `등록된 키가 없어요`와 `키 등록` 버튼만 표시된다
  - `ADM-TLS-40.2` `newsletter` 구역에 `Resend · 등록된 키 없음`과 `키 등록` 버튼만 표시된다
  - `ADM-TLS-40.3` 대화창 제목이 `Resend 키 등록`(코드 `resend`)이고 `공급자` 칸이 없다

</details>

<details>
<summary><strong><code>ADM-TLS-41</code></strong> <code>[story]</code> API 주소가 있는 키의 삭제 확인 창에 Base URL이 끝까지 보인다</summary>

- **전제**: `base_url`이 있는 `openai-compatible` 키가 하나 저장되어 있다
- **행동**: 해당 키 행의 `…` 메뉴에서 `삭제`를 누른다
- **결과**:
  - `ADM-TLS-41.1` 확인 창에 저장된 `base_url` 전체가 잘리지 않고 표시된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ADM-TLS-14</code></strong> <code>[story]</code> API 키가 필요한 플러그인도 저장된 키도 없으면 등록 버튼 없이 안내만 보여 준다</summary>

- **전제**: `keys.services`와 `keys.list`가 모두 빈 배열을 돌려주는 도구 화면이 있다
- **행동**: `API 키` 탭을 연다
- **결과**:
  - `ADM-TLS-14.1` `API 키가 필요한 플러그인이 없어요` 안내가 표시된다
  - `ADM-TLS-14.2` 화면에 키를 등록하는 버튼이 없다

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
<summary><strong><code>ADM-TLS-36</code></strong> <code>[story]</code> API 키가 필요한 서비스를 불러오지 못하면 오류 안내를 보여 주고 다시 시도로 키와 함께 복구한다</summary>

- **전제**: `keys.services` 첫 조회만 `INTERNAL_ERROR`로 실패하고 `openai` 키가 하나 저장된 도구 화면이 열려 있다
- **행동**: `다시 시도` 버튼을 클릭한다
- **결과**:
  - `ADM-TLS-36.1` 클릭하기 전 조회 오류 안내가 표시된다
  - `ADM-TLS-36.2` 클릭한 뒤 `AI` 구역에 저장된 키가 표시된다
  - `ADM-TLS-36.3` `keys.list`도 다시 조회된다

</details>

<details>
<summary><strong><code>ADM-TLS-16</code></strong> <code>[story]</code> 키 등록 대화창에 필수 값이 비어 있으면 저장하지 않고 오류를 안내한다</summary>

- **전제**: `API 키` 탭에서 `AI 키 등록` 대화창이 열려 있다
- **행동**: 이름과 비밀 키가 빈 상태로 `등록` 버튼을 클릭한다
- **결과**:
  - `ADM-TLS-16.1` `keys.create`가 호출되지 않는다
  - `ADM-TLS-16.2` 이름과 비밀 키 칸에 필수 입력 오류가 하나씩 표시되고 대화창이 열려 있다

</details>

<details>
<summary><strong><code>ADM-TLS-38</code></strong> <code>[story]</code> Base URL이 비었거나 공개 https 주소가 아니면 확인도 등록도 하지 않고 칸 아래에 안내한다</summary>

- **전제**: `AI 키 등록` 대화창에서 `OpenAI 호환`을 고르고 이름과 비밀 키를 입력했다
- **행동**: `Base URL`을 비운 채 `등록`을, `http://` 주소와 `https://localhost` 주소를 적고 `연결 확인`과 `등록`을 누른다
- **결과**:
  - `ADM-TLS-38.1` 비어 있으면 칸 아래에 필수 입력 오류가 표시된다
  - `ADM-TLS-38.2` 맞지 않는 주소면 칸 아래에 `계정 정보·쿼리·해시 없이 https://로 시작하는 공개 주소를 적어 주세요.`가 표시된다
  - `ADM-TLS-38.3` `Base URL` 칸에 초점이 놓인다
  - `ADM-TLS-38.4` `keys.check`와 `keys.create`가 호출되지 않는다

</details>

<details>
<summary><strong><code>ADM-TLS-42</code></strong> <code>[story]</code> 저장된 키의 Base URL만 바꾸고 비밀 키를 비워 두면 확인도 저장도 하지 않고 비밀 키 칸에 안내한다</summary>

- **전제**: `base_url`이 있는 `openai-compatible` 키의 수정 대화창이 열려 있다
- **행동**: `Base URL`을 다른 공개 주소로 바꾸고 비밀 키를 비운 채 `연결 확인`과 `저장`을 각각 누른 뒤, `Base URL`을 저장된 주소로 되돌린다
- **결과**:
  - `ADM-TLS-42.1` `비밀 키` 칸 아래에 `공급자나 Base URL을 바꾸려면 비밀 키도 함께 입력해 주세요.`가 표시된다
  - `ADM-TLS-42.2` `비밀 키` 칸에 초점이 놓인다
  - `ADM-TLS-42.3` `keys.check`와 `keys.update`가 호출되지 않는다
  - `ADM-TLS-42.4` 주소를 되돌리면 오류가 사라진다

</details>

<details>
<summary><strong><code>ADM-TLS-45</code></strong> <code>[story]</code> 백그라운드 API 키 재조회에 실패해도 기존 목록을 유지한다</summary>

- **전제**: `keys.list` · `keys.services`의 정상 응답으로 API 키 목록이 표시되어 있다
- **행동**: 화면을 다시 조회하면서 `keys.list`, `keys.services`를 각각 단독으로 실패시킨 뒤 오류 안내의 `다시 시도`를 눌러 변경된 정상 응답을 받는다
- **결과**:
  - `ADM-TLS-45.1` 각 재조회 실패 후에도 기존 키 목록과 서비스 구역이 표시되며 초기 조회 오류 화면으로 덮이지 않고, 최신 목록을 불러오지 못했다는 안내와 `다시 시도`가 표시된다
  - `ADM-TLS-45.2` `다시 시도`는 실패한 조회만 다시 부르고 성공하면 다시 조회한 키 목록 또는 서비스 이름의 변경된 정상 응답이 표시되며 안내와 `다시 시도`가 사라진다

</details>

<details>
<summary><strong><code>ADM-TLS-48</code></strong> <code>[story]</code> API 키 삭제가 성공하고 목록 재조회만 실패하면 새로 불러오는 방법을 안내한다</summary>

- **전제**: 키 목록이 표시되어 있고 `keys.delete`는 성공하지만 뒤따르는 `keys.list` 재조회는 오류를 돌려준다
- **행동**: 해당 키의 삭제를 승인하고 목록의 재조회 오류 안내에서 `다시 시도`를 눌러 정상 목록을 받는다
- **결과**:
  - `ADM-TLS-48.1` 삭제는 한 번만 실행되고 성공 안내와 최신 목록을 불러오지 못했다는 안내·`다시 시도`가 함께 표시된다
  - `ADM-TLS-48.2` `다시 시도`로 목록만 다시 조회하여 삭제된 키와 재조회 오류 안내가 사라지고 삭제 요청은 반복하지 않는다

</details>

<details>
<summary><strong><code>ADM-TLS-44</code></strong> <code>[story]</code> 저장된 키의 공급자를 바꾸면 새 비밀 키를 받아 연결을 확인하고 저장한다</summary>

- **전제**: `openai` 키(`작업용 OpenAI`)의 수정 대화창이 열려 있고 `비밀 키`에 값을 적어 두었다
- **행동**: `공급자`에서 `OpenAI 호환`을 고른다. `Base URL`만 적고 `연결 확인`과 `저장`을 각각 누른 뒤, 비밀 키를 적고 다시 차례로 누른다
- **결과**:
  - `ADM-TLS-44.1` 공급자를 바꾸면 적어 둔 비밀 키가 비워지고 빈 `Base URL` 칸이 나타난다
  - `ADM-TLS-44.2` 비밀 키가 비어 있으면 `비밀 키` 칸 아래에 `공급자나 Base URL을 바꾸려면 비밀 키도 함께 입력해 주세요.`가 표시되고 그 칸에 초점이 놓인다
  - `ADM-TLS-44.3` `keys.check`는 비밀 키를 적은 뒤에만 `{ service, secret, base_url }`로 호출된다
  - `ADM-TLS-44.4` `keys.update`는 비밀 키를 적은 뒤에만 `{ id, service, name, secret, base_url }`로 호출된다
  - `ADM-TLS-44.5` 목록의 공급자가 새 주소의 호스트로 바뀐다

</details>

<details>
<summary><strong><code>ADM-TLS-17</code></strong> <code>[story]</code> 이미 있는 이름으로 API 키를 등록하면 이름 중복 오류를 안내하고 비밀 키 원문은 노출하지 않는다</summary>

- **전제**: `openai` 키가 하나 있고 `keys.create`가 `CONFLICT`를 돌려주는 클라이언트로 연 `API 키` 탭에서 `AI 키 추가`로 대화창을 열었다
- **행동**: 중복 이름(`작업용 OpenAI`), 비밀 키(`sk-secret-do-not-leak`)를 입력하고 `등록` 버튼을 클릭한다
- **결과**:
  - `ADM-TLS-17.1` 이름 중복 오류가 표시되고 대화창이 닫히지 않는다
  - `ADM-TLS-17.2` 오류 문구에 입력한 비밀 키 원문(`sk-secret-do-not-leak`)이 포함되지 않는다

</details>

<details>
<summary><strong><code>ADM-TLS-18</code></strong> <code>[story]</code> API 키를 저장하는 동안 버튼을 다시 눌러도 중복 요청이 보내지지 않는다</summary>

- **전제**: `keys.create` 응답이 보류되는 클라이언트로 연 `API 키` 탭에서 `AI 키 등록` 대화창에 유효한 값이 입력되어 있다
- **행동**: `등록` 버튼을 연속으로 두 번 클릭한 뒤 보류된 요청을 완료한다
- **결과**:
  - `ADM-TLS-18.1` 진행 중에는 저장 버튼이 비활성화된다
  - `ADM-TLS-18.2` `keys.create`가 정확히 1회만 호출된다

</details>

<details>
<summary><strong><code>ADM-TLS-19</code></strong> <code>[story]</code> API 키 연결 확인이 실패하면 원인 범위에 맞는 오류를 안내하고 비밀 키 원문은 노출하지 않는다</summary>

- **전제**: `keys.check`가 `BAD_REQUEST`를 돌려주는 클라이언트로 연 `API 키` 탭에서 `AI 키 등록` 대화창이 열려 있다
- **행동**: 비밀 키(`sk-bad-secret-9999`)를 입력하고 `연결 확인` 버튼을 클릭한다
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
<summary><strong><code>ADM-TLS-47</code></strong> <code>[story]</code> 템플릿 화면에서 스키마를 처음 불러오지 못하면 조회 오류를 안내하고 다시 시도로 복구한다</summary>

- **전제**: `templates.list`는 템플릿 목록을 돌려주고 첫 `schema.get`은 실패하지만 다음 조회는 정상 스키마를 돌려준다
- **행동**: 템플릿 화면을 열어 오류 안내의 `다시 시도`를 누른다
- **결과**:
  - `ADM-TLS-47.1` 컬렉션이 없는 것처럼 표시하지 않고 초기 조회 오류 안내와 `다시 시도`가 표시된다
  - `ADM-TLS-47.2` 실패한 스키마만 다시 조회하여 템플릿 목록과 실제 컬렉션 이름이 표시된다

</details>

<details>
<summary><strong><code>ADM-TLS-46</code></strong> <code>[story]</code> 백그라운드 템플릿 재조회에 실패해도 기존 목록을 유지한다</summary>

- **전제**: `templates.list` · `schema.get`의 정상 응답으로 템플릿 목록이 표시되어 있다
- **행동**: 화면을 다시 조회하면서 `templates.list`, `schema.get`를 각각 단독으로 실패시킨 뒤 오류 안내의 `다시 시도`를 눌러 변경된 정상 응답을 받는다
- **결과**:
  - `ADM-TLS-46.1` 각 재조회 실패 후에도 기존 템플릿 목록과 컬렉션 이름이 표시되며 초기 조회 오류 화면으로 덮이지 않고, 최신 목록을 불러오지 못했다는 안내와 `다시 시도`가 표시된다
  - `ADM-TLS-46.2` `다시 시도`는 실패한 조회만 다시 부르고 성공하면 다시 조회한 템플릿 목록 또는 컬렉션 이름의 변경된 정상 응답이 표시되며 안내와 `다시 시도`가 사라진다

</details>

<details>
<summary><strong><code>ADM-TLS-49</code></strong> <code>[story]</code> 템플릿 삭제가 성공하고 목록 재조회만 실패하면 새로 불러오는 방법을 안내한다</summary>

- **전제**: 템플릿 목록이 표시되어 있고 `templates.delete`는 성공하지만 뒤따르는 `templates.list` 재조회는 오류를 돌려준다
- **행동**: 해당 템플릿의 삭제를 승인하고 목록의 재조회 오류 안내에서 `다시 시도`를 눌러 정상 목록을 받는다
- **결과**:
  - `ADM-TLS-49.1` 삭제는 한 번만 실행되고 성공 안내와 최신 목록을 불러오지 못했다는 안내·`다시 시도`가 함께 표시된다
  - `ADM-TLS-49.2` `다시 시도`로 목록만 다시 조회하여 삭제된 템플릿과 재조회 오류 안내가 사라지고 삭제 요청은 반복하지 않는다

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
<summary><strong><code>ADM-TLS-27</code></strong> <code>[unit]</code> 저장된 API 키를 플러그인별로 묶고 서비스와 관계없이 최근 등록순으로 정렬한다</summary>

- **전제**: 두 플러그인이 등록한 서비스 셋과, 첫 플러그인의 두 서비스에 걸친 키 셋·등록되지 않은 서비스의 키 둘이 있다
- **행동**: `groupKeys(services, keys)`를 호출한다
- **결과**:
  - `ADM-TLS-27.1` 플러그인(키가 없는 플러그인 포함)과 그 서비스가 등록 순서대로 묶이고, 각 플러그인의 키는 서비스와 관계없이 최근 등록된 것이 앞에 온다
  - `ADM-TLS-27.2` 등록되지 않은 서비스의 키는 따로 모이고 최근 등록된 것이 앞에 온다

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

- **전제**: 등록 모드와 수정 모드의 공백 포함 정상 입력과 빈 문자열·공백만 있는 입력들이 있다
- **행동**: `validateKeyForm`으로 등록·수정 입력을 검증한다
- **결과**:
  - `ADM-TLS-31.1` 등록 모드에서 `name`·`secret` 중 하나라도 비거나 공백뿐이면 필드 오류를 돌려준다
  - `ADM-TLS-31.2` 등록 모드 정상 입력은 `name`·`secret`의 앞뒤 공백을 정리한 요청 객체를 돌려준다
  - `ADM-TLS-31.3` 수정 모드에서 `secret`이 비어 있으면 `secret` 속성이 없는 `{ name }` 요청 객체를 돌려준다
  - `ADM-TLS-31.4` 수정 모드에서 `secret`에 공백 외 문자가 있으면 `service`를 함께 담아 정리한 `{ service, name, secret }` 요청 객체를 돌려준다

</details>
