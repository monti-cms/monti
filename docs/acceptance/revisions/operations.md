# `operations` 인수 조건 (2단계)

[`docs/refactor/revisions.md`](../../refactor/revisions.md) 2절(`revisionsOf`), 5.1~5.3절(`revisions.list`·`revisions.get`·`revisions.delete`)의 인수 조건이다. (`revisions.restore`는 3단계 `restore.md`에서 다룬다.)

| 기능 | 하는 일 | 주요 거절 |
|---|---|---|
| `revisions.list` (`read`) | 글(`entry_id`)과 선택 언어(`locale`)의 발행 이력 요약 목록과 전체 개수를 일관된 스냅샷으로 페이지네이션·정렬 조회한다(이력이 없는 글 ID는 빈 목록 반환) | 잘못된 UUID·범위 밖 `limit`/`offset`·허용 외 `order` `BAD_REQUEST` |
| `revisions.get` (`read`) | 이력 `id`로 발행 당시 전체 필드와 본문 스냅샷을 조회한다(`body`가 `null`이면 키 생략) | 잘못된 UUID `BAD_REQUEST`, 없는 이력 `NOT_FOUND` |
| `revisions.delete` (`write`) | 이력 `id` 한 건을 삭제한다(`dryRun` 롤백 지원, 동시 삭제 시 1건만 성공) | 잘못된 UUID `BAD_REQUEST`, 없는 이력 `NOT_FOUND` |
| `revisionsOf` · `spec` | 엔진·`transaction`·`dryRun`에서 허용된 작업만 꺼내 쓰고, `specOf`·`monti.spec()`에 JSON Schema로 노출한다 | 플러그인 미등록 엔진에서 `revisionsOf` 호출 시 `BAD_REQUEST` |

---

## 1. 이력 목록 조회 (`revisions.list`)

### 핵심 요구사항

<details>
<summary><strong><code>REV-LST-1</code></strong> 특정 글과 언어의 발행 이력 요약 목록과 전체 개수를 최신순으로 조회한다</summary>

- **전제**: `revisions()` 플러그인이 등록된 엔진에 대상 글의 한국어 이력 셋(`version = 1, 2, 3`), 대상 글의 영어 이력 하나, 그리고 다른 글의 한국어 이력 하나가 있다
- **행동**: 대상 글의 `entry_id`와 `locale: "ko"`로 `revisions.list`를 호출한다
- **결과**:
  - `REV-LST-1.1` `total`이 `3`이다
  - `REV-LST-1.2` `items`의 `(entry_id, locale, version)`이 대상 글 한국어의 `[3, 2, 1]`이다
  - `REV-LST-1.3` 각 항목에 `id`, `entry_id`, `collection`, `locale`, `version`, `slug`, `published_at`, `created_at`이 있고 `fields`와 `body` 키는 없다

</details>

<details>
<summary><strong><code>REV-LST-2</code></strong> 언어를 지정하지 않으면 그 글의 모든 언어 이력을 최신 기록순으로 함께 조회한다</summary>

- **전제**: 한 글에 `created_at`이 서로 다른 한국어 1·한국어 2·영어 1 이력이 이 순서로 있다
- **행동**: `locale` 없이 `entry_id`만으로 `revisions.list`를 호출한다
- **결과**:
  - `REV-LST-2.1` `total`이 `3`이다
  - `REV-LST-2.2` `items`가 영어 1, 한국어 2, 한국어 1 순서이다

</details>

<details>
<summary><strong><code>REV-LST-3</code></strong> 정렬 방향과 페이지 범위를 지정해 일부 이력만 끊어 조회할 수 있다</summary>

- **전제**: 한 글의 한국어에 `version = 1, 2, 3, 4` 이력이 있다
- **행동**: `order: "asc"`, `limit: 2`, `offset: 1`로 `revisions.list`를 호출한다
- **결과**:
  - `REV-LST-3.1` `total`이 `4`이다
  - `REV-LST-3.2` `items`의 `version`이 `[2, 3]`이다

</details>

<details>
<summary><strong><code>REV-LST-4</code></strong> 이력이 없는 글 ID로 조회하면 빈 목록을 돌려준다</summary>

- **전제**: `revisions()` 플러그인이 등록된 엔진이 있다
- **행동**: 이력이 없는 유효한 UUID를 `entry_id`로 넣어 `revisions.list`를 호출한다
- **결과**:
  - `REV-LST-4.1` `{ items: [], total: 0 }`을 반환한다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>REV-LST-5</code></strong> 잘못된 글 ID나 허용 범위 밖의 페이지·정렬 조건은 거절한다</summary>

- **전제**: `revisions()` 플러그인이 등록된 엔진과 유효한 글 ID가 있다
- **행동**: 잘못된 `entry_id`(`"not-a-uuid"`), `limit: 0`, `limit: 201`, `limit: 1.5`, `offset: -1`, `offset: 2_147_483_648`, `order: "sideways"`를 각각 넣어 `revisions.list`를 호출한다
- **결과**:
  - `REV-LST-5.1` 모든 호출이 `code`가 `"BAD_REQUEST"`인 `MontiError`를 던진다

</details>

<details>
<summary><strong><code>REV-LST-6</code></strong> 목록과 개수를 읽는 도중 새 이력이 추가되어도 같은 시점의 일관된 결과를 돌려준다</summary>

- **전제**: 한 글의 한국어에 `version = 1` 이력이 있다
- **행동**: `revisions.list`가 첫 조회를 마친 뒤 끝나기 전에, 별도 연결에서 같은 글·언어의 `version = 2` 이력이 커밋되도록 실행한다
- **결과**:
  - `REV-LST-6.1` 반환된 `items.length`와 `total`이 모두 `1`로 일치한다

</details>

---

## 2. 이력 단건 조회 (`revisions.get`)

### 핵심 요구사항

<details>
<summary><strong><code>REV-GET-1</code></strong> 이력 ID로 발행 당시의 전체 필드와 본문 스냅샷을 조회한다</summary>

- **전제**: 본문(`body: true`)이 있는 컬렉션의 글이 발행되어 이력이 기록된 뒤, 작업본의 슬러그·필드·본문을 다른 값으로 수정해 저장했다
- **행동**: 그 이력의 `id`로 `revisions.get`을 호출한다
- **결과**:
  - `REV-GET-1.1` `id`, `entry_id`, `collection`, `locale`, `version`, `slug`, `published_at`, `fields`, `body`가 수정된 작업본이 아닌 발행 당시 스냅샷과 일치한다
  - `REV-GET-1.2` `created_at`이 `revisions.revisions`에 저장된 값과 일치한다

</details>

<details>
<summary><strong><code>REV-GET-2</code></strong> 본문이 없는 이력을 조회하면 반환 결과에 본문 속성을 두지 않는다</summary>

- **전제**: 본문이 꺼진(`body: false`) 컬렉션의 글이 발행되어 `body` 열이 `null`인 이력이 기록되어 있다
- **행동**: 그 이력의 `id`로 `revisions.get`을 호출한다
- **결과**:
  - `REV-GET-2.1` 반환 객체에 `"body"` 키가 없다(`"body" in result === false`)

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>REV-GET-3</code></strong> 존재하지 않는 이력 ID는 조회할 수 없다</summary>

- **전제**: `revisions()` 플러그인이 등록된 엔진이 있다
- **행동**: DB에 없는 유효한 UUID로 `revisions.get`을 호출한다
- **결과**:
  - `REV-GET-3.1` `code`가 `"NOT_FOUND"`인 `MontiError`를 던진다

</details>

<details>
<summary><strong><code>REV-GET-4</code></strong> UUID 형식이 아닌 ID로는 이력을 조회할 수 없다</summary>

- **전제**: `revisions()` 플러그인이 등록된 엔진이 있다
- **행동**: `"not-a-uuid"`를 `id`로 넣어 `revisions.get`을 호출한다
- **결과**:
  - `REV-GET-4.1` `code`가 `"BAD_REQUEST"`인 `MontiError`를 던진다

</details>

---

## 3. 이력 단건 삭제 (`revisions.delete`)

### 핵심 요구사항

<details>
<summary><strong><code>REV-DEL-1</code></strong> 이력 ID로 해당 이력 한 건만 삭제한다</summary>

- **전제**: 한 글에 `version = 1`, `version = 2` 이력 두 건이 있다
- **행동**: `version = 1` 이력의 `id`로 `revisions.delete`를 호출한다
- **결과**:
  - `REV-DEL-1.1` 반환값이 `undefined`이다
  - `REV-DEL-1.2` `revisions.revisions`에 `version = 2` 행만 남고 `version = 1` 행은 없다

</details>

<details>
<summary><strong><code>REV-DEL-2</code></strong> 시험 실행에서 이력을 삭제하면 DB 변경과 이벤트 없이 되돌려진다</summary>

- **전제**: 발행 이력 한 건이 있고 `onEvent` 구독자가 등록되어 있다
- **행동**: `monti.dryRun((tx, trx) => ...)` 안에서 `revisionsOf(tx).delete({ id })`를 실행한 뒤 `trx`로 해당 행 존재 여부를 확인해 반환한다
- **결과**:
  - `REV-DEL-2.1` 콜백 안의 `trx` 조회에서는 해당 이력 행이 사라져 있다
  - `REV-DEL-2.2` `dryRun`이 끝난 뒤 `revisions.revisions`에 해당 이력 행이 그대로 남아 있다
  - `REV-DEL-2.3` `onEvent` 구독자가 `revisions.delete` 이벤트로 호출되지 않는다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>REV-DEL-3</code></strong> 존재하지 않는 이력 ID는 삭제할 수 없다</summary>

- **전제**: `revisions()` 플러그인이 등록된 엔진이 있다
- **행동**: DB에 없는 유효한 UUID로 `revisions.delete`를 호출한다
- **결과**:
  - `REV-DEL-3.1` `code`가 `"NOT_FOUND"`인 `MontiError`를 던진다

</details>

<details>
<summary><strong><code>REV-DEL-4</code></strong> UUID 형식이 아닌 ID로는 이력을 삭제할 수 없다</summary>

- **전제**: `revisions()` 플러그인이 등록된 엔진이 있다
- **행동**: `"not-a-uuid"`를 `id`로 넣어 `revisions.delete`를 호출한다
- **결과**:
  - `REV-DEL-4.1` `code`가 `"BAD_REQUEST"`인 `MontiError`를 던진다

</details>

<details>
<summary><strong><code>REV-DEL-5</code></strong> 같은 이력을 동시에 두 번 삭제하면 한 번만 성공하고 나머지는 거절된다</summary>

- **전제**: 발행 이력 한 건이 있다
- **행동**: 같은 `id`로 `revisions.delete` 두 건을, 첫 번째 삭제가 커밋되기 전에 두 번째 삭제가 진입하도록 동시에 실행한다
- **결과**:
  - `REV-DEL-5.1` 두 호출 중 정확히 하나는 `undefined`로 성공하고 다른 하나는 `code`가 `"NOT_FOUND"`인 `MontiError`로 실패한다
  - `REV-DEL-5.2` `revisions.revisions`에 해당 행이 없다

</details>

---

## 4. 클라이언트 헬퍼와 명세 (`revisionsOf` · `spec`)

### 핵심 요구사항

<details>
<summary><strong><code>REV-API-1</code></strong> 엔진에서 <code>revisionsOf</code>로 꺼낸 작업으로 이력을 조회할 수 있다</summary>

- **전제**: `revisions()` 플러그인이 등록된 엔진에 발행 이력 한 건이 있다
- **행동**: `revisionsOf(monti).get({ id })`를 호출한다
- **결과**:
  - `REV-API-1.1` 해당 이력 스냅샷을 반환한다

</details>

<details>
<summary><strong><code>REV-API-2</code></strong> 트랜잭션 안에서 <code>revisionsOf</code>로 꺼낸 목록 조회는 같은 트랜잭션의 삭제를 반영한다</summary>

- **전제**: `revisions()` 플러그인이 등록된 엔진에 발행 이력 한 건이 있다
- **행동**: `monti.transaction` 콜백 안에서 `revisionsOf(tx).delete({ id })`를 실행한 뒤 같은 `tx`로 `revisionsOf(tx).list({ entry_id })`를 호출한다
- **결과**:
  - `REV-API-2.1` 같은 트랜잭션의 `list` 호출이 `{ items: [], total: 0 }`을 반환한다

</details>

<details>
<summary><strong><code>REV-API-3</code></strong> 시험 실행에서 <code>revisionsOf</code>로 꺼낸 클라이언트에는 조회 작업이 없다</summary>

- **전제**: `revisions()` 플러그인이 등록된 엔진이 있다
- **행동**: `monti.dryRun((tx) => ...)` 안에서 `revisionsOf(tx)`의 키를 확인한다
- **결과**:
  - `REV-API-3.1` `revisionsOf(tx)`에 `delete`는 있고 `list`·`get`은 없다

</details>

<details>
<summary><strong><code>REV-API-4</code></strong> 플러그인 작업의 종류와 입력 형식을 명세에서 확인할 수 있다</summary>

- **전제**: `revisions()` 플러그인과 이를 등록한 엔진이 있다
- **행동**: `specOf([revisions()])`와 `monti.spec()`을 호출한다
- **결과**:
  - `REV-API-4.1` 두 명세 모두 `revisions.list`(`read`), `revisions.get`(`read`), `revisions.delete`(`write`)를 포함한다
  - `REV-API-4.2` 세 작업 모두 명세에 `sensitive` 속성이 없다
  - `REV-API-4.3` 세 작업의 `input`이 모두 `type: "object"`인 JSON Schema이다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>REV-API-5</code></strong> 플러그인이 등록되지 않은 엔진에서는 <code>revisionsOf</code>를 쓸 수 없다</summary>

- **전제**: `revisions()` 플러그인 없이 시작한 엔진이 있다
- **행동**: 그 엔진으로 `revisionsOf(monti)`를 호출한다
- **결과**:
  - `REV-API-5.1` `code`가 `"BAD_REQUEST"`인 `MontiError`를 던진다

</details>
