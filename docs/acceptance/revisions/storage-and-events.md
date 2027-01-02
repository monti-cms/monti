# `storage-and-events` 인수 조건 (1단계)

[`docs/refactor/revisions.md`](../../refactor/revisions.md) 2절(플러그인 옵션 검증), 3절(데이터베이스 구조 `revisions` 스키마), 4절(이벤트 기록과 정리)의 인수 조건이다.

| 기능 | 하는 일 | 주요 거절 |
|---|---|---|
| 플러그인 옵션 (`revisions`) | 언어별 최대 보관 개수(`maxPerLocale`)와 오류 콜백(`onError`)을 받아 플러그인을 생성한다 | `maxPerLocale`가 `1..2_147_483_647` 정수가 아니면 `BAD_REQUEST` |
| 초기 스키마 (`0001-initial`) | `search_path`를 바꾸지 않고 전용 `revisions` 스키마에 `revisions.revisions` 테이블과 고유 제약·색인을 만든다 | 같은 글·언어에 중복 버전(`23505`), 1 미만 버전(`23514`) 저장 금지 |
| 발행 이력 기록 (`entries.publish`) | 글을 발행하면 언어별 독립 버전 번호로 스냅샷(본문 없음 포함)을 기록하고, 최대 보관 개수를 넘으면 오래된 이력부터 지운다. 초안 수정·발행 취소·참조 교체는 이력을 만들지 않으며, 동시 발행과 뒤늦은 삭제 경합에서도 안전하게 기록한다 | 기록 중 오류는 글 발행을 막지 않고 `onError`로 전달하며 다음 기록을 계속 처리 |
| 삭제 · 스키마 정리 (`removeLocale` · `trash.delete` · `schema.update`) | 언어 제거·글/폴더 영구 삭제·컬렉션 제거에 맞춰 사라진 대상의 이력만 정리한다(`trash.move`·`locales` 제거는 유지, `public` 외 `search_path` 지원) | 없음 |

---

## 1. 플러그인 옵션 (`revisions`)

### 경계 · 방어 검증

<details>
<summary><strong><code>REV-OPT-1</code></strong> 최대 보관 개수가 1 이상의 올바른 정수가 아니면 플러그인을 만들 수 없다</summary>

- **전제**: `maxPerLocale`에 허용 범위(`1..2_147_483_647`) 경계값(`1`, `2_147_483_647`)과 범위 밖·비정수 값(`0`, `-1`, `1.5`, `Number.NaN`, `2_147_483_648`)이 주어진다
- **행동**: 각 값으로 `revisions({ maxPerLocale })`를 호출한다
- **결과**:
  - `REV-OPT-1.1` 범위 밖·비정수 값 호출은 모두 `code`가 `"BAD_REQUEST"`인 `MontiError`를 던진다
  - `REV-OPT-1.2` 허용 경계값(`1`, `2_147_483_647`) 호출은 오류 없이 플러그인을 반환한다

</details>

---

## 2. 초기 스키마 (`0001-initial`)

### 핵심 요구사항

<details>
<summary><strong><code>REV-SCH-1</code></strong> 첫 마이그레이션이 <code>revisions</code> 스키마에 이력 테이블과 제약·색인을 만든다</summary>

- **전제**: 코어 마이그레이션(`@monti-cms/core`)이 적용된 데이터베이스가 있다
- **행동**: `migrateMonti({ db, schema, config: { name, plugins: [revisions()] } })`를 실행한다
- **결과**:
  - `REV-SCH-1.1` `revisions` 스키마의 테이블 목록이 `revisions` 하나이다
  - `REV-SCH-1.2` `revisions.revisions` 테이블에 `id`(`uuid`), `entry_id`(`uuid`), `collection`(`text`), `locale`(`text`), `version`(`integer`), `slug`(`text`), `fields`(`jsonb`), `body`(`jsonb`), `published_at`(`timestamp(3) with time zone`), `created_at`(`timestamp(3) with time zone`) 열이 있다
  - `REV-SCH-1.3` `revisions.revisions`에 `(entry_id, locale, version)` 고유 제약(`revisions_entry_locale_version_key`)이 있다
  - `REV-SCH-1.4` `revisions.revisions`에 `(collection, entry_id)` 색인(`revisions_collection_entry_idx`)이 있다
  - `REV-SCH-1.5` 실행 전후 DB의 `search_path`가 그대로 유지된다
  - `REV-SCH-1.6` `migrations` 테이블에 `("@monti-cms/revisions", "0001-initial")`이 기록된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>REV-SCH-2</code></strong> 같은 글의 같은 언어에는 같은 버전 번호를 두 번 저장할 수 없다</summary>

- **전제**: `0001-initial`이 적용된 DB의 `revisions.revisions`에 한 글·언어의 `version = 1` 행이 있다
- **행동**: 같은 `(entry_id, locale)`에 `version = 1`인 두 번째 행을 직접 삽입한다
- **결과**:
  - `REV-SCH-2.1` DB 고유 제약 오류(`23505`)로 실패한다

</details>

<details>
<summary><strong><code>REV-SCH-3</code></strong> 1보다 작은 버전 번호는 저장할 수 없다</summary>

- **전제**: `0001-initial`이 적용된 DB가 있다
- **행동**: `revisions.revisions`에 `version = 0`인 행을 직접 삽입한다
- **결과**:
  - `REV-SCH-3.1` DB 체크 제약 오류(`23514`)로 실패한다

</details>

---

## 3. 발행 이력 기록 (`entries.publish`)

> 모든 실제 발행·취소 호출은 각 실행에서 확인한 해당 글·언어의 현재 작업본·발행본 버전과 명시 언어를 함께 전달한다. 이 절의 이력 경합은 코어 발행이 이미 성공한 뒤 비동기로 기록하는 이력 작업의 경합이다.

### 핵심 요구사항

<details>
<summary><strong><code>REV-PUB-1</code></strong> 글을 발행하면 발행 시점의 스냅샷이 1번 버전부터 차례로 기록된다</summary>

- **전제**: `revisions()` 플러그인이 등록되고 마이그레이션이 적용된 엔진에 본문(`body: true`)과 필드가 있는 컬렉션의 초안 글 하나가 있다
- **행동**: 글을 처음 발행(`entries.publish`)한 뒤 슬러그·필드·본문을 수정해 다시 발행하고 `monti.flushEvents()`를 실행한다
- **결과**:
  - `REV-PUB-1.1` `revisions.revisions`에 해당 글의 행이 `version = 1`, `version = 2` 두 개 기록된다
  - `REV-PUB-1.2` 각 행의 `collection`, `locale`, `slug`, `fields`, `body`, `published_at`이 해당 발행 시점의 발행본과 일치한다
  - `REV-PUB-1.3` 각 행의 `created_at`이 `null`이 아니다

</details>

<details>
<summary><strong><code>REV-PUB-2</code></strong> 본문이 꺼진 컬렉션의 글을 발행하면 본문 없이 기록된다</summary>

- **전제**: `revisions()` 플러그인이 등록된 엔진에 본문이 꺼진(`body: false`) 컬렉션의 초안 글 하나가 있다
- **행동**: 그 글을 `entries.publish`로 발행하고 `monti.flushEvents()`를 실행한다
- **결과**:
  - `REV-PUB-2.1` `revisions.revisions`에 기록된 행의 `body` 열이 `null`이다

</details>

<details>
<summary><strong><code>REV-PUB-3</code></strong> 같은 글의 다른 언어는 각자 독립된 버전 번호로 이력이 쌓인다</summary>

- **전제**: `revisions()` 플러그인이 등록된 엔진에 한국어와 영어가 모두 있는 초안 글 하나가 있다
- **행동**: 한국어를 두 번, 영어를 한 번 `entries.publish`로 발행하고 `monti.flushEvents()`를 실행한다
- **결과**:
  - `REV-PUB-3.1` `revisions.revisions`에서 한국어 행의 `version`이 `[1, 2]`이고 영어 행의 `version`이 `[1]`이다

</details>

<details>
<summary><strong><code>REV-PUB-4</code></strong> 언어별 최대 보관 개수를 넘겨 발행하면 그 언어의 가장 오래된 이력부터 지워지고 버전 번호는 계속 올라간다</summary>

- **전제**: `revisions({ maxPerLocale: 2 })` 플러그인이 등록된 엔진에 한국어 초안과 영어 발행본(`version = 1` 이력 보유)이 모두 있는 글 하나가 있다
- **행동**: 한국어 내용을 바꿔 가며 세 번 연속 `entries.publish`로 발행하고 `monti.flushEvents()`를 실행한다
- **결과**:
  - `REV-PUB-4.1` `revisions.revisions`에 한국어 행이 `version = 2`, `version = 3` 두 개만 남고 `version = 1` 행은 없다
  - `REV-PUB-4.2` `revisions.revisions`에 영어 `version = 1` 행이 그대로 남아 있다

</details>

<details>
<summary><strong><code>REV-PUB-5</code></strong> 초안을 수정하거나 발행을 취소해도 새 이력이 생기지 않는다</summary>

- **전제**: `revisions()` 플러그인이 등록된 엔진에 한 번 발행되어 `version = 1` 이력이 있는 글이 있다
- **행동**: 그 글에 `entries.update`와 `entries.unpublish`를 실행하고 `monti.flushEvents()`를 실행한다
- **결과**:
  - `REV-PUB-5.1` `revisions.revisions`에 처음 발행 때 기록된 `version = 1` 행 하나만 그대로 남는다

</details>

<details>
<summary><strong><code>REV-PUB-6</code></strong> 참조를 다른 글로 교체해도 기존 발행 이력은 그대로 유지되고 새 이력이 생기지 않는다</summary>

- **전제**: `revisions()` 플러그인이 등록된 엔진에 관계 필드로 옛 글을 가리킨 채 발행되어 `version = 1` 이력이 있는 글과, 같은 대상 컬렉션의 활성 새 글이 있다
- **행동**: `from_id`를 옛 글, `into_id`를 새 글로 넣어 `entries.replaceReferences`를 실행하고 `monti.flushEvents()`를 실행한다
- **결과**:
  - `REV-PUB-6.1` `revisions.revisions`에 해당 글의 행이 `version = 1` 하나뿐이다
  - `REV-PUB-6.2` 그 행의 `fields`에 여전히 옛 글의 `id`가 들어 있다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>REV-PUB-7</code></strong> 이력 기록이 실패해도 글 발행은 성공하고 오류를 알려 준다</summary>

- **전제**: 코어 마이그레이션만 적용되어 `revisions.revisions` 테이블이 아직 없는 DB에 `revisions({ onError })` 플러그인으로 엔진을 시작했고 초안 글 하나가 있다
- **행동**: 그 글을 `entries.publish`로 발행하고 `monti.flushEvents()`를 실행한다
- **결과**:
  - `REV-PUB-7.1` `entries.publish`가 예외 없이 발행본을 반환한다
  - `REV-PUB-7.2` `onError`가 오류 객체와 해당 `entries.publish` 이벤트로 한 번 호출된다

</details>

<details>
<summary><strong><code>REV-PUB-8</code></strong> 앞선 이력 기록과 오류 콜백이 실패한 뒤에도 다음 발행 이력은 정상 기록된다</summary>

- **전제**: `revisions.revisions` 테이블이 없는 상태에서 스스로 예외를 던지는 `onError` 콜백으로 첫 글 발행을 한 차례 실패시킨 뒤 `migrateMonti`로 `revisions` 마이그레이션을 적용했고, 같은 엔진에 둘째 초안 글이 있다
- **행동**: 둘째 글을 `entries.publish`로 발행하고 `monti.flushEvents()`를 실행한다
- **결과**:
  - `REV-PUB-8.1` `revisions.revisions`에 둘째 글의 `version = 1` 행이 기록된다

</details>

<details>
<summary><strong><code>REV-PUB-9</code></strong> 같은 글·언어의 발행 이력 기록이 동시에 겹쳐도 버전 충돌 없이 차례로 기록된다</summary>

- **전제**: 같은 DB를 바라보는 두 `monti` 인스턴스에 각각 `onError` 콜백을 넘긴 `revisions({ onError })` 플러그인이 등록되어 있고 초안 글 하나가 있다
- **행동**: 첫 인스턴스가 검토한 버전으로 `entries.publish`를 실행해 코어 발행 커밋까지 성공시키고, 첫 이력 기록이 아직 커밋되지 않게 보류한다. 둘째 인스턴스는 그 시점의 같은 글·언어의 실제 작업본과 발행본을 조회해 얻은 검토 버전으로 다시 발행한 뒤 두 인스턴스의 `flushEvents()`를 실행한다
- **결과**:
  - `REV-PUB-9.1` 두 플러그인의 `onError`가 호출되지 않는다
  - `REV-PUB-9.2` `revisions.revisions`에 해당 글·언어의 행이 `version = 1`, `version = 2` 두 개 기록된다

</details>

<details>
<summary><strong><code>REV-PUB-10</code></strong> 이미 지워진 언어나 글의 발행 기록이 뒤늦게 처리되어도 이력이 남지 않는다</summary>

- **전제**: `revisions()` 없이 시작한 엔진에서 한 글의 영어와 별도 글을 발행해 받은 `entries.publish` 이벤트 둘이 있고, 그 뒤 영어는 `entries.removeLocale`로, 별도 글은 `trash.move`·`trash.delete`로 영구 삭제되었다
- **행동**: 두 이벤트를 각각 `revisions({ onError })`의 `onEvent(event, { monti })`에 넘기고 반환된 Promise를 기다린다
- **결과**:
  - `REV-PUB-10.1` `revisions.revisions`에 삭제된 영어 행이 없다
  - `REV-PUB-10.2` `revisions.revisions`에 영구 삭제된 별도 글의 행이 없다
  - `REV-PUB-10.3` `onError`가 호출되지 않는다

</details>

---

## 4. 삭제 · 스키마 변경 시 이력 정리 (`entries.removeLocale` · `trash.delete` · `schema.update`)

### 핵심 요구사항

<details>
<summary><strong><code>REV-CLN-1</code></strong> 글에서 특정 언어를 제거하면 그 글의 그 언어 이력만 지워지고 다른 언어와 다른 글의 이력은 남는다</summary>

- **전제**: `revisions()` 플러그인이 등록된 엔진에 한국어(원문)와 영어가 모두 발행되어 이력이 있는 대상 글과, 영어가 발행되어 이력이 있는 다른 글이 있다
- **행동**: 대상 글의 영어에 대해 `entries.removeLocale`을 실행하고 `monti.flushEvents()`를 실행한다
- **결과**:
  - `REV-CLN-1.1` `revisions.revisions`에 대상 글의 영어 행이 없다
  - `REV-CLN-1.2` `revisions.revisions`에 대상 글의 한국어 행이 그대로 남아 있다
  - `REV-CLN-1.3` `revisions.revisions`에 다른 글의 영어 행이 그대로 남아 있다

</details>

<details>
<summary><strong><code>REV-CLN-2</code></strong> 글을 휴지통으로 옮겨도 발행 이력은 유지된다</summary>

- **전제**: `revisions()` 플러그인이 등록된 엔진에 발행 이력이 있는 글 하나가 있다
- **행동**: 그 글을 `trash.move`로 휴지통에 옮기고 `monti.flushEvents()`를 실행한다
- **결과**:
  - `REV-CLN-2.1` `revisions.revisions`에 해당 글의 이력 행이 그대로 남아 있다

</details>

<details>
<summary><strong><code>REV-CLN-3</code></strong> 휴지통에서 글을 영구 삭제하면 그 글의 이력이 지워지고 다른 글의 이력은 남는다</summary>

- **전제**: `revisions()` 플러그인이 등록된 엔진에 발행 이력이 있는 글 둘(지울 글, 남길 글)이 있고 지울 글은 휴지통에 있다
- **행동**: 지울 글을 `trash.delete`로 영구 삭제하고 `monti.flushEvents()`를 실행한다
- **결과**:
  - `REV-CLN-3.1` `revisions.revisions`에 지울 글의 행이 없다
  - `REV-CLN-3.2` `revisions.revisions`에 남길 글의 행이 그대로 남아 있다

</details>

<details>
<summary><strong><code>REV-CLN-4</code></strong> 휴지통에서 폴더를 영구 삭제하면 그 폴더와 함께 버려진 하위 폴더·글들의 이력도 함께 지워진다</summary>

- **전제**: `revisions()` 플러그인이 등록된 엔진에 상위 폴더와 하위 폴더 안에 각각 발행 이력이 있는 글이 하나씩 있고 폴더 밖에도 발행 이력이 있는 글 하나가 있으며, 상위 폴더를 `trash.move`로 휴지통에 옮겨 하위 폴더와 그 안의 글들이 함께 휴지통에 있다
- **행동**: 상위 폴더를 `trash.delete`로 영구 삭제하고 `monti.flushEvents()`를 실행한다
- **결과**:
  - `REV-CLN-4.1` `revisions.revisions`에 상위 폴더와 하위 폴더 안 글들의 행이 모두 없다
  - `REV-CLN-4.2` `revisions.revisions`에 폴더 밖 글의 행이 그대로 남아 있다

</details>

<details>
<summary><strong><code>REV-CLN-5</code></strong> 스키마에서 컬렉션을 제거하면 그 컬렉션의 이력이 모두 지워지고 다른 컬렉션의 이력은 남는다</summary>

- **전제**: 개발 서버(`dev: true`)에 `revisions()` 플러그인이 등록되어 있고 두 컬렉션에 각각 발행 이력이 있는 글이 하나씩 있다
- **행동**: 한 컬렉션을 뺀 스키마로 `schema.update`를 실행하고 `monti.flushEvents()`를 실행한다
- **결과**:
  - `REV-CLN-5.1` `revisions.revisions`에 제거된 컬렉션의 행이 없다
  - `REV-CLN-5.2` `revisions.revisions`에 남은 컬렉션의 행이 그대로 남아 있다

</details>

<details>
<summary><strong><code>REV-CLN-6</code></strong> 스키마의 언어 목록에서 언어를 빼더라도 이미 기록된 이력은 지워지지 않는다</summary>

- **전제**: 개발 서버(`dev: true`)에 `revisions()` 플러그인이 등록되어 있고 한국어와 영어 이력이 모두 있는 글 하나가 있다
- **행동**: `locales`에서 영어를 뺀 스키마로 `schema.update`를 실행하고 `monti.flushEvents()`를 실행한다
- **결과**:
  - `REV-CLN-6.1` `revisions.revisions`에 한국어와 영어 이력이 모두 그대로 남아 있다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>REV-CLN-7</code></strong> 기본 DB 스키마가 <code>public</code>이 아니어도 영구 삭제한 글의 이력만 지워진다</summary>

- **전제**: `search_path`가 `app` 스키마로 설정된 DB 연결에 코어와 `revisions()` 마이그레이션이 적용되어 있고, 발행 이력이 있는 글 둘(지울 글, 남길 글) 중 지울 글이 휴지통에 있다
- **행동**: 지울 글을 `trash.delete`로 영구 삭제하고 `monti.flushEvents()`를 실행한다
- **결과**:
  - `REV-CLN-7.1` `revisions.revisions`에 지울 글의 행이 없다
  - `REV-CLN-7.2` `revisions.revisions`에 남길 글의 행이 그대로 남아 있다

</details>

<details>
<summary><strong><code>REV-CLN-8</code></strong> 구버전 실행기와 지연된 정리도 실제 남아 있는 컬렉션 이력을 유지한다</summary>

- **전제**: 서로 다른 연결의 이전 엔진과 새 엔진, 삭제 대상과 남길 기존 글의 발행 이력이 있다. 이전 엔진에서 글 영구 삭제 또는 컬렉션 제거를 실제 커밋하고 각각 그 정리 이벤트를 지연시킨 상태에서 실제 운영 SQL로 새 컬렉션을 등록하고 새 글을 발행한다. 기본 DB 스키마와 <code>app</code> 스키마에서 각각 준비한다
- **행동**: 지연된 글 영구 삭제와 <code>schema.update</code> 정리를 각각 완료한다
- **결과**:
  - `REV-CLN-8.1` 영구 삭제 뒤 지연된 정리는 실제 영구 삭제한 글 이력만 지우고 기존 생존 글과 새 컬렉션 이력을 그대로 둔다
  - `REV-CLN-8.2` 지연된 정리는 실제 제거한 컬렉션 이력만 지우고 현재 남은 컬렉션 및 새 컬렉션 이력을 그대로 둔다

</details>

<details>
<summary><strong><code>REV-CLN-9</code></strong> 이력 정리와 스키마 적용 경합에서 확인되지 않은 컬렉션을 지워진 것으로 판단하지 않는다</summary>

- **전제**: 실제 영구 삭제를 커밋하고 정리 이벤트를 지연시킨 DB가 있다. 불확실성 검증에서는 같은 상태에서 기존 표식 컬렉션 미등록 또는 실제 저장 구조 확인 불가 상태를 각각 만든다
- **행동**: 실제 커밋된 영구 삭제의 정리 이벤트와 스키마 적용을 각각 먼저 시작하여 실제 DB 잠금 경합을 관찰하고 완료한다. 불확실한 DB에서도 지연된 정리를 완료한다
- **결과**:
  - `REV-CLN-9.1` 현재 사라진 글·컬렉션 이력만 제거되며 스키마 적용 뒤 새로 기록한 생존 글 이력은 그대로이다
  - `REV-CLN-9.2` 등록·물리 존재 확인이 불가능하거나 기존 표식 컬렉션이 아직 등록되지 않았으면 해당 이력을 제거하지 않는다

</details>
