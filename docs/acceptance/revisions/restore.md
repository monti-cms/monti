# `restore` 인수 조건 (3단계)

[`docs/refactor/revisions.md`](../../refactor/revisions.md) 2절(`revisionsOf`의 `restore`), 5.4절(`revisions.restore`)의 인수 조건이다.

| 기능 | 하는 일 | 주요 거절 |
|---|---|---|
| 기본 복원 (`revisions.restore`, `write`) | 선택한 이력의 슬러그·필드·본문을 현재 활성 글의 **작업본(draft)** 에만 복원한다(발행본 유지, `dryRun` 롤백 지원, `expected_version` 동시 수정 보호 지원) | 잘못된 UUID·버전 형식 또는 이전 날짜 기반 비교 키 `BAD_REQUEST`, 없는 이력·휴지통 글·사라진 원글/언어/컬렉션 `NOT_FOUND`, `expected_version` 불일치 `CONFLICT`, 유지할 현재 작업본 본문 자체가 유효하지 않으면 `BAD_REQUEST` |
| 스키마 · 참조 · 본문 · 슬러그 보정 | 스키마 변경이나 참조 삭제, 슬러그 충돌로 그대로 쓸 수 없는 항목은 보정·유지하고 `warnings`로 알려 준다(`dropped_field`, `incompatible_field`, `dropped_reference`, `dropped_body`, `incompatible_body`, `body_unchanged`, `slug_conflict`). `storage` 미설정 사이트에서도 미디어 참조를 정상 확인한다 | 없음 |
| 명세 (`spec`) | `revisions.restore`를 쓰기 작업으로 `specOf`·`monti.spec()`에 노출한다 | 없음 |

---

## 1. 기본 복원 (`revisions.restore`)

### 핵심 요구사항

<details>
<summary><strong><code>REV-RST-1</code></strong> 선택한 이력의 슬러그·필드·본문을 현재 글의 작업본에만 복원하고 발행본은 유지한다</summary>

- **전제**: `revisions()` 플러그인이 등록된 엔진에 글 하나가 1차 발행(`version = 1`)된 뒤 슬러그·필드·본문을 바꿔 2차 발행(`version = 2`)되었고, 작업본도 다시 다른 값으로 수정되어 있다
- **행동**: 1차 발행 이력의 `id`로 `revisions.restore`를 호출한다
- **결과**:
  - `REV-RST-1.1` 반환된 `entry`의 `slug`, `fields`, `body`가 1차 발행 스냅샷과 일치한다
  - `REV-RST-1.2` 반환된 `revision`이 1차 발행 이력의 요약 정보와 일치한다
  - `REV-RST-1.3` 반환된 `warnings`가 빈 배열이다
  - `REV-RST-1.4` `entries.get({ id, locale, draft: true })`가 1차 발행 값으로 바뀌어 있다
  - `REV-RST-1.5` `entries.get({ id, locale, draft: false })`는 2차 발행본 그대로이다

</details>

<details>
<summary><strong><code>REV-RST-2</code></strong> 시험 실행에서 복원하면 보정 결과와 경고를 돌려주되 작업본은 바꾸지 않고 이벤트도 통지하지 않는다</summary>

- **전제**: 1차 발행 후 작업본의 슬러그·필드가 수정된 글과 `onEvent` 구독자가 있다
- **행동**: `monti.dryRun((tx) => revisionsOf(tx).restore({ id }))`를 실행한다
- **결과**:
  - `REV-RST-2.1` 반환된 `entry`에 1차 발행 스냅샷이 반영되어 있다
  - `REV-RST-2.2` 반환된 `revision`이 1차 발행 이력 요약과 일치하고 `warnings`가 빈 배열이다
  - `REV-RST-2.3` `dryRun`이 끝난 뒤 `entries.get({ id, locale, draft: true })`는 원래 수정된 값 그대로이다
  - `REV-RST-2.4` `onEvent` 구독자가 `revisions.restore`나 `entries.update` 이벤트로 호출되지 않는다

</details>

---

## 2. 스키마 · 참조 · 본문 · 슬러그 보정

### 핵심 요구사항

<details>
<summary><strong><code>REV-RST-3</code></strong> 현재 스키마에서 사라진 필드와 조건부 선택지·하위 필드는 제외하고 경고를 남긴다</summary>

- **전제**: 개발 서버(`dev: true`)에서 유지될 `title`, 사라질 `legacy`, 선택지 `promo`가 사라질 조건부 필드 `banner`, 선택지 `quote`의 하위 필드 `note`가 사라질 조건부 필드 `hero`(하위 필드 `text`는 유지)에 값을 넣어 발행한 뒤 `schema.update`로 세 항목을 제거했다
- **행동**: 그 이력의 `id`로 `revisions.restore`를 호출한다
- **결과**:
  - `REV-RST-3.1` 복원된 작업본의 `fields`에 `title`과 `hero`의 `quote.text`만 들어 있고 `legacy`·`banner`·`hero.quote.note`는 없다
  - `REV-RST-3.2` `warnings`에 `path`가 `"legacy"`, `"banner.promo"`, `"hero.quote.note"`인 `{ kind: "dropped_field", path }` 세 건이 포함된다

</details>

<details>
<summary><strong><code>REV-RST-4</code></strong> 현재 스키마의 타입이나 제약에 맞지 않는 필드 값은 비우고 경고를 남긴다</summary>

- **전제**: 개발 서버(`dev: true`)에서 `title`, 긴 텍스트 `summary`, 선택값 `category`, 문자 `code`, 단건 선택값 `tags`를 넣어 발행한 뒤 `schema.update`로 `summary.max` 축소, `category` 선택지 제거, `code`를 `number`로 변경, `tags`를 `many: true`로 변경하고 새 필드 `extra`를 추가해 작업본에 유효한 값들을 저장해 두었다
- **행동**: 그 이력의 `id`로 `revisions.restore`를 호출한다
- **결과**:
  - `REV-RST-4.1` 복원된 작업본의 `fields`에 `title`만 이력 값으로 반영되고 호환되지 않는 네 필드와 새로 추가된 `extra` 필드는 비어 있다
  - `REV-RST-4.2` `warnings`에 `path`가 `"summary"`, `"category"`, `"code"`, `"tags"`인 `{ kind: "incompatible_field", path, reason }` 네 건이 포함된다

</details>

<details>
<summary><strong><code>REV-RST-5</code></strong> 휴지통에 있거나 삭제된 미디어·관계 참조 필드는 제외하고 경고를 남긴다</summary>

- **전제**: 저장소가 설정된 엔진에서 활성 미디어 둘(유지 미디어, 버릴 미디어)과 활성 관계 대상 글 둘(유지 글, 지울 글)을 단건 필드(`cover`, `author`)와 다건 필드(`gallery`, `reviewers`) 및 모두 비워질 다건 필드(`old_gallery`)에 넣어 발행한 뒤, 버릴 미디어는 휴지통으로 옮기고 지울 글은 휴지통에서 영구 삭제했다
- **행동**: 그 이력의 `id`로 `revisions.restore`를 호출한다
- **결과**:
  - `REV-RST-5.1` 복원된 작업본의 `fields`에서 `gallery`·`reviewers`에는 활성 ID만 남고, 비활성 대상을 가리키던 단건 필드와 모두 빠진 `old_gallery` 키는 없다
  - `REV-RST-5.2` `warnings`에 제외된 각 참조의 `{ kind: "dropped_reference", path, refId }`가 정확한 필드 경로와 대상 ID로 포함된다

</details>

<details>
<summary><strong><code>REV-RST-6</code></strong> 관계 필드의 대상 컬렉션이 바뀌었으면 이전 컬렉션을 가리키던 참조를 제외하고 경고를 남긴다</summary>

- **전제**: 개발 서버(`dev: true`)에서 `author` 관계 필드가 `authors` 컬렉션을 가리키는 상태로 활성 저자 글을 연결해 발행한 뒤, `schema.update`로 `author`의 `to`를 `members` 컬렉션으로 바꿨다
- **행동**: 그 이력의 `id`로 `revisions.restore`를 호출한다
- **결과**:
  - `REV-RST-6.1` 복원된 작업본의 `fields`에 `author` 키가 없다
  - `REV-RST-6.2` `warnings`에 `{ kind: "dropped_reference", path: "author", refId: 옛 저자 ID }`가 포함된다

</details>

<details>
<summary><strong><code>REV-RST-7</code></strong> 본문 안에 휴지통이나 삭제된 미디어 참조가 있으면 블록은 유지한 채 해당 미디어 ID만 제거하고 경고를 남긴다</summary>

- **전제**: 저장소가 설정된 엔진에서 활성 미디어와 삭제할 미디어를 본문의 단건 미디어 `image` 블록(`attrs.mediaId`와 `attrs.alt` 포함)과 다건 `attrs.mediaIds` 블록에 넣어 발행한 뒤, 삭제할 미디어를 휴지통으로 옮기고 작업본 본문과 필드를 다른 값으로 수정했다
- **행동**: 그 이력의 `id`로 `revisions.restore`를 호출한다
- **결과**:
  - `REV-RST-7.1` 복원된 작업본의 본문에서 `image` 블록과 `attrs.alt`는 유지된 채 `attrs.mediaId`만 제거되고, 다건 블록의 `attrs.mediaIds`에는 활성 미디어 ID만 남는다
  - `REV-RST-7.2` `warnings`에 제외된 각 참조의 `{ kind: "dropped_reference", path: "body", refId }`가 포함된다

</details>

<details>
<summary><strong><code>REV-RST-8</code></strong> 저장소가 설정되지 않은 사이트에서도 미디어 참조가 있는 이력을 복원할 수 있다</summary>

- **전제**: 저장소를 설정한 엔진에서 본문이 꺼진 컬렉션의 글에 활성 미디어를 연결해 발행한 뒤 작업본 필드를 바꾸고, 같은 DB에 `config.storage` 없이 엔진을 다시 시작했다
- **행동**: 그 이력의 `id`로 `revisions.restore`를 호출한다
- **결과**:
  - `REV-RST-8.1` 복원이 성공해 작업본의 미디어 필드에 해당 미디어 ID가 복원된다
  - `REV-RST-8.2` `warnings`가 빈 배열이다

</details>

<details>
<summary><strong><code>REV-RST-9</code></strong> 컬렉션에서 본문이 꺼졌으면 이력의 본문을 버리고 경고를 남긴다</summary>

- **전제**: 개발 서버(`dev: true`)에서 `body: true`인 컬렉션의 글을 본문과 함께 발행한 뒤 `schema.update`로 `body: false`로 바꾸고 작업본 필드를 다른 값으로 수정했다
- **행동**: 그 이력의 `id`로 `revisions.restore`를 호출한다
- **결과**:
  - `REV-RST-9.1` 복원된 작업본에 `body`가 없고 발행 당시 `fields`가 반영된다
  - `REV-RST-9.2` `warnings`에 `{ kind: "dropped_body" }`가 포함된다

</details>

<details>
<summary><strong><code>REV-RST-10</code></strong> 이력의 본문이 현재 블록·마크 규칙에 맞지 않으면 현재 작업본의 본문을 유지하고 경고를 남긴다</summary>

- **전제**: 사용자 정의 블록(`callout`)을 포함한 본문으로 글을 발행한 뒤, 그 블록 정의를 뺀 설정으로 엔진을 다시 시작하고 작업본의 필드와 본문을 유효한 값으로 수정해 두었다
- **행동**: 그 이력의 `id`로 `revisions.restore`를 호출한다
- **결과**:
  - `REV-RST-10.1` 복원된 작업본의 `fields`는 이력 값으로 바뀌고 `body`는 현재 작업본의 유효한 본문이 그대로 유지된다
  - `REV-RST-10.2` `warnings`에 비어 있지 않은 `issues`를 가진 `{ kind: "incompatible_body", issues }`가 포함된다

</details>

<details>
<summary><strong><code>REV-RST-11</code></strong> 본문이 없던 이력을 본문이 있는 현재 작업본에 복원하면 현재 작업본 본문을 유지하고 경고를 남긴다</summary>

- **전제**: `body: true` 컬렉션의 글을 본문 없이 발행해 `body`가 `null`인 이력을 남긴 뒤, 작업본의 필드를 수정하고 본문을 작성해 저장해 두었다
- **행동**: 그 이력의 `id`로 `revisions.restore`를 호출한다
- **결과**:
  - `REV-RST-11.1` 복원된 작업본의 `fields`는 이력 값으로 바뀌고 `body`는 현재 작업본의 본문이 그대로 유지된다
  - `REV-RST-11.2` `warnings`에 `{ kind: "body_unchanged" }`가 포함된다

</details>

<details>
<summary><strong><code>REV-RST-12</code></strong> 이력의 슬러그를 다른 활성 글이 이미 쓰고 있으면 현재 작업본 슬러그를 유지하고 경고를 남긴다</summary>

- **전제**: 대상 글이 `"shared-slug"`로 1차 발행된 뒤 작업본의 슬러그를 `"moved-slug"`로, 필드와 본문도 다른 값으로 수정했고, 같은 컬렉션·언어의 다른 활성 글이 작업본 슬러그로 `"shared-slug"`를 차지했다
- **행동**: 대상 글의 1차 발행 이력 `id`로 `revisions.restore`를 호출한다
- **결과**:
  - `REV-RST-12.1` 복원된 작업본의 `slug`가 `"moved-slug"` 그대로 유지되고 `fields`·`body`는 1차 발행 값으로 바뀐다
  - `REV-RST-12.2` `warnings`에 `{ kind: "slug_conflict", requested: "shared-slug", kept: "moved-slug" }`가 포함된다

</details>

---

## 3. 경계 · 방어 검증 · 명세

### 경계 · 방어 검증

<details>
<summary><strong><code>REV-RST-13</code></strong> 유지하려는 현재 작업본 본문 자체가 현재 규칙에 어긋나면 복원을 거절하고 작업본을 바꾸지 않는다</summary>

- **전제**: 사용자 정의 블록(`callout`)을 포함한 본문으로 글을 발행한 뒤 작업본 본문을 그대로 둔 채 그 블록 정의를 뺀 설정으로 엔진을 다시 시작했다
- **행동**: 그 이력의 `id`로 `revisions.restore`를 호출한다
- **결과**:
  - `REV-RST-13.1` `code`가 `"BAD_REQUEST"`인 `MontiError`를 던진다
  - `REV-RST-13.2` 작업본의 `slug`, `fields`, `body`가 바뀌지 않고 그대로이다

</details>

<details>
<summary><strong><code>REV-RST-14</code></strong> 작업본이 그사이 수정되어 기대한 작업본 버전과 다르면 복원을 거절한다</summary>

- **전제**: 발행 이력이 있는 글의 작업본이 수정되어 현재 `version`을 가지고 있다
- **행동**: 현재 `version`과 다른 유효한 비교 버전 문자열을 `expected_version`으로 넣어 `revisions.restore`를 호출한다
- **결과**:
  - `REV-RST-14.1` `code`가 `"CONFLICT"`인 `MontiError`를 던진다
  - `REV-RST-14.2` 작업본의 `slug`, `fields`, `body`가 바뀌지 않고 그대로이다

</details>

<details>
<summary><strong><code>REV-RST-15</code></strong> 같은 작업본 버전을 기대하며 복원을 동시에 두 번 실행하면 하나만 성공하고 나머지는 충돌로 거절된다</summary>

- **전제**: 발행 이력 둘(`version = 1`, `version = 2`)이 있는 글의 작업본이 현재 `version`을 가지고 있다
- **행동**: 같은 현재 `version`을 `expected_version`으로 넣어 두 이력의 `revisions.restore`를, 첫 번째 복원이 커밋되기 전에 두 번째 복원이 진입하도록 동시에 실행한다
- **결과**:
  - `REV-RST-15.1` 두 호출 중 정확히 하나는 성공하고 다른 하나는 `code`가 `"CONFLICT"`인 `MontiError`로 실패한다

</details>

<details>
<summary><strong><code>REV-RST-16</code></strong> 존재하지 않는 이력 ID는 복원할 수 없다</summary>

- **전제**: `revisions()` 플러그인이 등록된 엔진이 있다
- **행동**: DB에 없는 유효한 UUID로 `revisions.restore`를 호출한다
- **결과**:
  - `REV-RST-16.1` `code`가 `"NOT_FOUND"`인 `MontiError`를 던진다

</details>

<details>
<summary><strong><code>REV-RST-17</code></strong> 휴지통에 있는 글의 이력은 복원할 수 없다</summary>

- **전제**: 발행 이력이 있는 글을 `trash.move`로 휴지통에 옮겨 두었다
- **행동**: 그 이력의 `id`로 `revisions.restore`를 호출한다
- **결과**:
  - `REV-RST-17.1` `code`가 `"NOT_FOUND"`인 `MontiError`를 던진다

</details>

<details>
<summary><strong><code>REV-RST-18</code></strong> 원글·언어·컬렉션이 이미 사라진 고아 이력은 복원할 수 없다</summary>

- **전제**: 원글이 삭제된 이력, 해당 언어가 삭제된 이력, 스키마에 없는 컬렉션을 가리키는 이력 세 행이 `revisions.revisions`에 남아 있다
- **행동**: 세 이력 ID 각각으로 `revisions.restore`를 호출한다
- **결과**:
  - `REV-RST-18.1` 세 호출 모두 `code`가 `"NOT_FOUND"`인 `MontiError`를 던진다

</details>

<details>
<summary><strong><code>REV-RST-19</code></strong> 잘못된 이력 ID·버전 형식이나 이전 비교 키로는 복원할 수 없다</summary>

- **전제**: 발행 이력 한 건이 있다
- **행동**: `{ id: "not-a-uuid" }`과 `{ id: 유효한 ID, expected_version: "not-a-version" }`, 그리고 이전 `expected_updated_at`을 명시한 입력(새 `expected_version`을 함께 지정한 경우와 아닌 경우)으로 `revisions.restore`를 호출한다
- **결과**:
  - `REV-RST-19.1` 모든 호출은 `code`가 `"BAD_REQUEST"`인 `MontiError`를 던진다
  - `REV-RST-19.2` 각 호출 전후 실제 작업본과 발행본이 그대로이다

</details>

<details>
<summary><strong><code>REV-RST-20</code></strong> 복원 작업이 명세에 쓰기 작업과 입력 JSON Schema로 노출된다</summary>

- **전제**: `revisions()` 플러그인과 이를 등록한 엔진이 있다
- **행동**: `specOf([revisions()])`와 `monti.spec()`을 호출한다
- **결과**:
  - `REV-RST-20.1` 두 명세 모두 `kind`가 `"write"`인 `revisions.restore`를 포함한다
  - `REV-RST-20.2` 두 명세의 `revisions.restore` 모두 `sensitive` 속성이 없다
  - `REV-RST-20.3` 두 명세의 `revisions.restore` `input`이 모두 `type: "object"`인 JSON Schema이다

</details>
