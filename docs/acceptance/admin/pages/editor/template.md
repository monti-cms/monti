# `pages/editor/` — 템플릿 편집기 인수 조건

[`docs/refactor/admin.md`](../../../../refactor/admin.md) 5절, [`docs/acceptance/core/templates.md`](../../../core/templates.md), [`docs/acceptance/admin/pages/tools.md`](../tools.md), [`docs/acceptance/admin/README.md`](../../README.md)를 바탕으로 정한 전체 화면 템플릿 편집기(`#/tools/templates/new` · `#/tools/templates/$id`)의 인수 조건이다.

| 영역 | 하는 일 | 주요 경계 · 거절 |
|---|---|---|
| 생성 · 수정 · 삭제 | `EditorShell` + `BodyEditor`로 새 템플릿(`id: "new"`)을 만들어 저장(`templates.create`, 저장 후 해당 `id` 주소로 교체)하거나 기존 템플릿(`templates.get`)의 이름·본문을 고쳐 저장(`templates.update`, `expected_updated_at` 포함, `⌘S`/`Ctrl+S` 지원)하고, 메뉴에서 확인 후 즉시 삭제(`templates.delete`)한다 | 기존 템플릿은 컬렉션 변경 불가, 본문 있는 컬렉션이 없을 때 생성 불가 안내, 빈 이름 저장 거절, 생성·수정 이름 중복(`CONFLICT`, 재조회 `updated_at` 동일) 인라인 안내, 저장·삭제 중 중복 클릭 및 상호 경합 차단, 삭제 실패 시 편집기 유지, 저장·삭제 성공 뒤 `templates` · `media` 캐시 무효화 |
| 이탈 보호 · 동시 수정 충돌 | 저장하지 않은 변경이 있을 때 뒤로 가기(`← 템플릿`)나 라우터 이동을 확인 대화창으로 막고, 다른 곳에서 먼저 수정된 충돌(`CONFLICT`, 재조회 `updated_at` 불일치) 시 비교 화면에서 최신본 불러오기 또는 비교한 버전 기준 덮어쓰기를 선택하게 한다 | 없는 템플릿(`NOT_FOUND`)·잘못된 ID(`BAD_REQUEST`) 안내와 조회 오류(`다시 시도`), 충돌 재조회 실패 시 초안 보존, 덮어쓰기 도중 다시 수정되면 재충돌 감지 |

> **공통 계약**:
> - **수동 저장 원칙**: 템플릿은 여러 글의 출발점이므로 자동 저장하지 않고 명시적인 `저장` 버튼과 `⌘S`/`Ctrl+S` 단축키로 저장한다. 저장하지 않은 변경이 남아 있는 동안 `leaveGuard`로 이탈 확인 대화창을 띄운다.
> - **컬렉션 규칙**: 코어 `templates.create`는 컬렉션 존재만 확인하지만, 관리자 화면에서는 본문이 있는(`body: true`) 컬렉션만 선택지로 보여 준다(기본값은 첫 번째 `body: true` 컬렉션). `body: true` 컬렉션이 하나도 없을 때 새 템플릿 주소로 진입하면 생성 불가 안내와 목록 이동 버튼을 표시한다. 이미 저장된 템플릿은 core `templates.update` 계약에 따라 컬렉션을 바꿀 수 없고 읽기 전용으로 표시한다.
> - **캐시 무효화와 삭제**: `templates.create` · `templates.update` · `templates.delete`가 성공하면 `templates`와 `media` 쿼리를 무효화한다(본문의 미디어 사용처 변경 반영). 삭제 확인 대화창에는 휴지통을 거치지 않고 즉시 삭제된다는 안내를 표시하며, `templates.delete`가 성공한 뒤에만 `onBack`으로 목록에 돌아간다. 저장과 삭제는 같은 쓰기 잠금을 공유해 진행 중 서로 겹치거나 중복 요청되지 않는다.
> - **`CONFLICT` 원인 판별과 동시 수정 비교**: `templates.create`의 `CONFLICT`는 이름 중복이다. `templates.update`에 처음 읽은 `updated_at`을 `expected_updated_at`으로 보내 `CONFLICT`가 돌아오면 `templates.get({ id })`로 최신 템플릿을 다시 읽어 비교한다.
>   - 재조회가 실패하면(예: 다른 곳에서 이미 삭제됨) 사용자의 초안을 유지한 채 오류를 안내한다.
>   - 최신 템플릿의 `updated_at`이 `expected_updated_at`과 같으면 같은 컬렉션 안 이름 중복으로 보고 이름 오류를 표시한다.
>   - 다르면 내 초안과 최신본을 나란히 비교하는 충돌 대화창을 열어 `최신본 불러오기`(초안과 기준 스냅샷을 최신본으로 교체) 또는 `내 내용으로 덮어쓰기`(비교에 사용한 최신본의 `updated_at`을 `expected_updated_at`으로 넣어 재저장, 그사이 또 바뀌면 다시 충돌 처리)를 선택하게 한다.
> - **시각 · 촉감 검증**: 여백·크기·색·모션 감각은 이 문서에 적지 않고 [`docs/refactor/admin.md`](../../../../refactor/admin.md) 6절의 브라우저 3단계 검수와 오너 `agentation` 리뷰에서 확인한다.

---

## 1. 화면 흐름 (`[story]`)

### 핵심 요구사항

<details>
<summary><strong><code>ADM-TPL-1</code></strong> <code>[story]</code> 새 템플릿 편집 화면에서 컬렉션과 이름과 본문을 입력해 저장한다</summary>

- **전제**: 스키마에 본문이 있는 `posts`와 `notes` 컬렉션이 있고 미디어 쿼리가 캐시에 채워진 상태에서 새 템플릿 편집 화면(`id: "new"`)이 열려 있다
- **행동**: 컬렉션을 `notes`로 고르고 이름(`회의록 틀`)과 본문 단락(`안건 정리`)을 입력한 뒤 `저장` 버튼을 클릭한다
- **결과**:
  - `ADM-TPL-1.1` `templates.create`가 `collection: "notes"`, `name: "회의록 틀"`, `content` 블록에 `"안건 정리"`를 담아 호출된다
  - `ADM-TPL-1.2` `onOpenTemplate` 콜백이 저장된 `id`와 `replace: true`로 호출된다
  - `ADM-TPL-1.3` 저장 완료 토스트가 표시된다
  - `ADM-TPL-1.4` `templates`와 `media` 쿼리가 무효화된다

</details>

<details>
<summary><strong><code>ADM-TPL-2</code></strong> <code>[story]</code> 기존 템플릿 편집 화면에서 이름과 본문을 수정해 저장한다</summary>

- **전제**: `posts` 컬렉션의 기존 템플릿(`공지 틀`) 편집 화면이 열려 있다
- **행동**: 이름을 `월간 공지 틀`로 고치고 본문에 문장을 더한 뒤 `Ctrl+S`를 누른다
- **결과**:
  - `ADM-TPL-2.1` 기존 템플릿의 컬렉션은 수정 불가 상태로 표시된다
  - `ADM-TPL-2.2` `templates.update`가 `{ id, name: "월간 공지 틀", content, expected_updated_at }`로 호출된다
  - `ADM-TPL-2.3` 저장 완료 토스트가 표시된다
  - `ADM-TPL-2.4` 저장 상태가 최신으로 돌아온다

</details>

<details>
<summary><strong><code>ADM-TPL-3</code></strong> <code>[story]</code> 저장하지 않은 변경이 있을 때 나가기 확인에서 취소하면 편집을 이어 간다</summary>

- **전제**: 기존 템플릿(`공지 틀`) 편집 화면에서 이름을 `수정 중`으로 고쳐 저장하지 않은 상태다
- **행동**: 상단 뒤로 가기 버튼을 누른 뒤 나가기 확인 대화창에서 `취소`를 클릭한다
- **결과**:
  - `ADM-TPL-3.1` `onBack`이 호출되지 않는다
  - `ADM-TPL-3.2` 수정한 이름(`수정 중`)이 입력칸에 그대로 유지된다

</details>

<details>
<summary><strong><code>ADM-TPL-4</code></strong> <code>[story]</code> 저장하지 않은 변경이 있을 때 나가기 확인에서 승인하면 목록으로 돌아간다</summary>

- **전제**: 기존 템플릿(`공지 틀`) 편집 화면에서 이름을 고쳐 저장하지 않은 상태다
- **행동**: 상단 뒤로 가기 버튼을 누른 뒤 나가기 확인 대화창에서 `나가기`를 클릭한다
- **결과**:
  - `ADM-TPL-4.1` `onBack`이 1회 호출된다

</details>

<details>
<summary><strong><code>ADM-TPL-5</code></strong> <code>[story]</code> 기존 템플릿 편집 화면 메뉴에서 확인 후 삭제하면 목록으로 돌아간다</summary>

- **전제**: 기존 템플릿(`공지 틀`) 편집 화면이 열려 있고 미디어 쿼리가 캐시에 채워져 있다
- **행동**: 상단 `…` 메뉴에서 `삭제`를 누른 뒤 확인 대화창에서 삭제를 승인한다
- **결과**:
  - `ADM-TPL-5.1` 확인 대화창에 휴지통을 거치지 않고 즉시 삭제된다는 안내가 표시된다
  - `ADM-TPL-5.2` `templates.delete({ id })`가 호출된다
  - `ADM-TPL-5.3` `templates`와 `media` 쿼리가 무효화된다
  - `ADM-TPL-5.4` 삭제 성공 뒤 `onBack`이 1회 호출된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ADM-TPL-6</code></strong> <code>[story]</code> 템플릿을 불러오다 오류가 나면 다시 시도로 복구한다</summary>

- **전제**: 첫 `templates.get` 호출은 `failOn`으로 실패하고 두 번째 호출부터 템플릿을 돌려주는 편집 화면이 열려 있다
- **행동**: 오류 안내의 `다시 시도` 버튼을 클릭한다
- **결과**:
  - `ADM-TPL-6.1` 처음에 조회 오류 안내와 `다시 시도` 버튼이 표시된다
  - `ADM-TPL-6.2` `다시 시도` 클릭 후 템플릿 편집 화면이 정상 표시된다

</details>

<details>
<summary><strong><code>ADM-TPL-7</code></strong> <code>[story]</code> 없는 템플릿이나 잘못된 주소로 들어오면 찾을 수 없음 안내를 보여 주고 목록으로 돌아간다</summary>

- **전제**: `templates.get`이 `NOT_FOUND`를 돌려주는 클라이언트로 편집 화면이 열려 있다
- **행동**: 찾을 수 없음 안내의 `목록으로` 버튼을 클릭한다
- **결과**:
  - `ADM-TPL-7.1` 찾을 수 없다는 안내 문구가 표시된다
  - `ADM-TPL-7.2` `목록으로` 클릭 시 `onBack`이 1회 호출된다

</details>

<details>
<summary><strong><code>ADM-TPL-8</code></strong> <code>[story]</code> 본문이 있는 컬렉션이 없으면 새 템플릿을 만들 수 없다는 안내를 보여 준다</summary>

- **전제**: 스키마에 `body: false` 컬렉션만 있고 새 템플릿 편집 화면(`id: "new"`)으로 진입한다
- **행동**: 화면의 안내와 `목록으로` 버튼을 확인하고 클릭한다
- **결과**:
  - `ADM-TPL-8.1` 본문이 있는 컬렉션이 없어 템플릿을 만들 수 없다는 안내가 표시된다
  - `ADM-TPL-8.2` `목록으로` 클릭 시 `onBack`이 1회 호출된다

</details>

<details>
<summary><strong><code>ADM-TPL-9</code></strong> <code>[story]</code> 이름이 비어 있으면 템플릿을 저장하지 않고 필수 입력 오류를 안내한다</summary>

- **전제**: 새 템플릿 편집 화면(`id: "new"`)이 열려 있다
- **행동**: 이름이 빈 채로 `저장` 버튼을 클릭한다
- **결과**:
  - `ADM-TPL-9.1` `templates.create`가 호출되지 않는다
  - `ADM-TPL-9.2` 이름 필수 오류가 표시된다

</details>

<details>
<summary><strong><code>ADM-TPL-10</code></strong> <code>[story]</code> 기존 템플릿을 이미 있는 이름으로 바꾸려 하면 이름 중복 오류를 안내하고 편집 내용을 유지한다</summary>

- **전제**: 기존 템플릿(`공지 틀`) 편집 화면이 열려 있고 `templates.update`가 `CONFLICT`를 돌려주며 뒤따른 `templates.get`의 `updated_at`이 원래 값과 같다
- **행동**: 이름을 `리뷰 틀`로 바꾸고 `저장` 버튼을 클릭한다
- **결과**:
  - `ADM-TPL-10.1` 충돌 비교 대화창 대신 이름 중복 오류가 표시된다
  - `ADM-TPL-10.2` 입력한 이름(`리뷰 틀`)과 본문 초안이 유지된다

</details>

<details>
<summary><strong><code>ADM-TPL-11</code></strong> <code>[story]</code> 다른 곳에서 먼저 수정된 템플릿을 저장하면 비교 대화창에서 최신본을 불러올 수 있다</summary>

- **전제**: 기존 템플릿 편집 화면에서 이름을 `내 수정본`으로 고쳤고, `templates.update`가 `CONFLICT`를 돌려주며 재조회한 `templates.get`이 더 최신의 `updated_at`과 이름 `다른 탭 수정본`을 돌려준다. 내 초안과 서버 최신본에는 값이 다른 표 칸과 이미지 설명이 있다
- **행동**: `저장`을 눌러 충돌 비교 대화창을 연 뒤 `최신본 불러오기`를 클릭한다
- **결과**:
  - `ADM-TPL-11.1` 충돌 비교 대화창에 내 수정본과 최신본(`다른 탭 수정본`)이 함께 표시된다
  - `ADM-TPL-11.2` `최신본 불러오기` 선택 시 편집 화면의 이름이 `다른 탭 수정본`으로 교체되고 저장 상태가 최신으로 돌아온다
  - `ADM-TPL-11.3` 본문 비교의 양쪽 칸에는 각 템플릿의 표 칸 값과 이미지 설명 글자가 표시된다

</details>

<details>
<summary><strong><code>ADM-TPL-12</code></strong> <code>[story]</code> 다른 곳에서 먼저 수정된 템플릿을 내 내용으로 덮어쓰면 비교한 최신 시각으로 다시 저장한다</summary>

- **전제**: 기존 템플릿 편집 화면에서 이름을 `내 수정본`으로 고쳤고, 첫 `templates.update`는 `CONFLICT`를 돌려주며 재조회한 `templates.get`이 새 `updated_at`을 돌려주고, 그 새 `updated_at`으로 보낸 두 번째 `templates.update`는 성공한다
- **행동**: `저장`을 눌러 충돌 비교 대화창을 연 뒤 `내 내용으로 덮어쓰기`를 클릭한다
- **결과**:
  - `ADM-TPL-12.1` 두 번째 `templates.update`가 비교에 사용한 최신본의 `updated_at`을 `expected_updated_at`으로 담아 호출된다
  - `ADM-TPL-12.2` 충돌 대화창이 닫히고 저장 완료 토스트가 표시된다

</details>

<details>
<summary><strong><code>ADM-TPL-13</code></strong> <code>[story]</code> 템플릿을 저장하는 동안 중복 저장과 삭제가 차단된다</summary>

- **전제**: `templates.update` 응답이 보류되는 기존 템플릿 편집 화면에서 이름을 수정했다
- **행동**: `저장` 버튼을 연속으로 두 번 클릭한 뒤 보류된 요청을 완료한다
- **결과**:
  - `ADM-TPL-13.1` 저장 중에는 저장 버튼과 삭제 메뉴가 비활성화된다
  - `ADM-TPL-13.2` `templates.update`가 정확히 1회만 호출된다

</details>

<details>
<summary><strong><code>ADM-TPL-16</code></strong> <code>[story]</code> 템플릿 삭제가 실패하면 오류를 안내하고 편집 화면을 유지한다</summary>

- **전제**: `templates.delete`가 `NOT_FOUND`로 실패하는 기존 템플릿(`공지 틀`) 편집 화면이 열려 있다
- **행동**: 상단 `…` 메뉴에서 `삭제`를 누른 뒤 확인 대화창에서 삭제를 승인한다
- **결과**:
  - `ADM-TPL-16.1` 오류 토스트가 표시된다
  - `ADM-TPL-16.2` `onBack`은 호출되지 않고 편집 화면이 그대로 남는다

</details>

---

## 2. 순수 계산 규칙 (`[unit]`)

### 핵심 요구사항

<details>
<summary><strong><code>ADM-TPL-14</code></strong> <code>[unit]</code> 템플릿 이름이나 본문이 원래와 달라졌는지 판정한다</summary>

- **전제**: 원본 템플릿 스냅샷과, 이름·본문이 같은 초안, 이름만 다른 초안, 본문만 다른 초안이 있다
- **행동**: 각 초안에 `isTemplateDirty`를 호출한다
- **결과**:
  - `ADM-TPL-14.1` 이름과 본문이 모두 같으면 `false`를 돌려준다
  - `ADM-TPL-14.2` 이름이나 본문 중 하나라도 다르면 `true`를 돌려준다

</details>

<details>
<summary><strong><code>ADM-TPL-15</code></strong> <code>[unit]</code> 수정 시각 비교로 이름 중복 충돌과 다른 곳의 먼저 저장 충돌을 가른다</summary>

- **전제**: 보낸 `expected_updated_at`과 같은 `updated_at`을 가진 템플릿과 다른 `updated_at`을 가진 템플릿이 있다
- **행동**: 각각에 `templateConflictKind`를 호출한다
- **결과**:
  - `ADM-TPL-15.1` `updated_at`이 같으면 `"duplicate"`를 돌려준다
  - `ADM-TPL-15.2` `updated_at`이 다르면 `"stale"`을 돌려준다

</details>
