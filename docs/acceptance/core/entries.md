# `resources/entries/` · `resources/media/uses.ts` (엔트리 확장) 인수 조건

[`docs/refactor/core.md`](../../refactor/core.md) 6.1~6.5절(`<collection>`, `<collection>_data`, `<collection>_rels`, `media_uses`), 7절(`entries` 리소스)의 인수 조건이다.

| 액션 | 하는 일 | 주요 거절 |
|---|---|---|
| `entries.create` | 원문 언어 초안(`status: "draft"`) 생성(`slug`·`required` 빈칸 허용) 및 `media_uses` 기록 | 스키마·필드·본문·휴지통 참조 오류 `BAD_REQUEST`, 슬러그 중복(동시 생성 포함) `CONFLICT` |
| `entries.get` · `list` | `draft`(기본 `false` 발행본 / `true` 작업본) 조회. 발행본은 휴지통 참조를 `fields`에서 제외하고 초안은 원래 ID를 유지한다. 실제 반환 언어의 사본 버전 `version`, 발행본 버전 `published_version`과 수정 시각 `published_updated_at`(미발행이면 뒤 두 값은 `null`)도 반환한다. `list`는 `{ items, total }` 반환과 `fallback`·`publication`·`search`·`search_in`·`where`·`sort`·`order`·`limit`·`offset`을 지원한다 | 없는 컬렉션·잘못된 `fallback`/검색/필터/정렬/페이지·컬렉션 없는 필드 지정 `BAD_REQUEST`, 미발행·휴지통·없는 언어 `NOT_FOUND` |
| `entries.update` | 단건은 전달된 `slug`·`fields`·`body`·`folder_id`만 갱신(`slug`·`fields`·`body` 변경 시 작업본 `updated_at` 갱신, `expected_version` 충돌 확인, 기존 경로의 휴지통 참조 유지 허용, 독립 필드·다언어 동시 수정 보존, 휴지통 이동과 겹쳐도 사용처 보존), 다건은 폴더 일괄 이동(폴더의 휴지통 이동이 먼저 적용되면 글은 폴더와 함께 휴지통에 들어감) | 형식·새 휴지통 참조·폴더 범위 오류 `BAD_REQUEST`, 휴지통·없는 언어 `NOT_FOUND`, 슬러그 중복·검토 버전 불일치 `CONFLICT` |
| `entries.publish` | 명시한 해당 언어의 검토한 작업본 및 발행본 버전이 모두 현재와 일치할 때 초안을 발행본(`status: "published"`)으로 저장(`slug`·필수값·모든 참조 필드와 본문의 활성 상태 검사) | 필수 버전·언어 입력 누락/형식 오류·빈 슬러그·필수값·휴지통 참조·사라진 분기 `BAD_REQUEST`, 휴지통·없는 언어 `NOT_FOUND`, 검토본 불일치·발행 슬러그 중복 `CONFLICT` |
| `entries.unpublish` | 명시한 해당 언어의 검토한 작업본 및 발행본 버전이 모두 현재와 일치할 때 발행본만 삭제하고 초안과 `media_uses` 유지(현재 미발행임을 명시한 경우에도 성공) | 필수 버전·언어 입력 누락/형식 오류 `BAD_REQUEST`, 휴지통·없는 언어 `NOT_FOUND`, 검토본 불일치 `CONFLICT` |
| `entries.duplicate` | 원문 언어 초안만 미발행 새 글로 복제(`slug` 생략 시 `-copy` 자동 부여, 동시 복제 시 서로 다른 번호 슬러그 배정, `null` 유지) | 형식 오류·휴지통 참조 `BAD_REQUEST`, 휴지통 `NOT_FOUND`, 슬러그 중복 `CONFLICT` |
| `entries.replaceReferences` | `from_id`를 가리키는 모든 언어·상태·휴지통 글의 `relation`을 `into_id`로 일괄 교체(그사이 새로 생긴 `from_id` 참조도 교체) | 자기 자신·다른 컬렉션 `BAD_REQUEST`, 없는 ID·휴지통 `into_id` `NOT_FOUND` |
| `entries.addLocale` | 비원문 언어 초안 추가(`slug` 생략 시 원문 슬러그 복사) 및 `media_uses` 갱신 | 없는 언어·형식·휴지통 참조 `BAD_REQUEST`, 휴지통 `NOT_FOUND`, 중복 언어(동시 추가 포함)·슬러그 `CONFLICT` |
| `entries.removeLocale` | 비원문 언어의 초안·발행본 즉시 삭제 및 남은 언어 기준 `media_uses` 갱신(원문 언어 변경·수정·발행과 겹쳐도 원문 작업본 보존 및 삭제 언어 잔존 방지) | 원문 언어 삭제 `BAD_REQUEST`, 휴지통·없는 언어 `NOT_FOUND` |
| `entries.setSourceLocale` | 기준 언어 변경 및 모든 언어의 `translation_seen` 초기화(원문 언어 삭제와 겹쳐도 원문 작업본 보존) | 휴지통·없는 언어 `NOT_FOUND` |

> **공통 계약**: 반환 모양은 `{ id, collection, locale, source_locale, folder_id, slug, fields, body?, published_at, published_updated_at, created_at, updated_at, version, published_version, locales }`이며, `entries.list`는 `{ items, total }`를 돌려준다. `published_updated_at`은 실제 반환 언어의 발행본 수정 시각이며 미발행이면 `null`이다. 공개 발행본 조회에서는 같은 언어의 발행본 자체의 시각이며 작업본의 버전·내용은 드러내지 않는다. `version`은 반환 사본, `published_version`은 해당 언어의 현재 발행본 버전(없으면 `null`)이다. 버전은 날짜와 별개인 불투명한 문자열이며 외부 호출자는 읽은 값을 그대로 비교·전달한다. 내부 구현은 컬렉션 세대와 사본 revision의 정수 순서를 비교한다. 실제 반환 데이터·버전·언어별 상태는 같은 DB 스냅샷에서 얻는다. `locales`는 해당 글의 언어별 발행 상태(`"draft"` \| `"published"` \| `"changed"`)이다. 날짜(`created_at`·`updated_at`·`published_at`·`published_updated_at`)는 기존 수정·발행 시각 및 정렬·필터 계약 그대로다. 단건 수정의 `expected_version` 생략은 기존대로 허용하되, `entries.update/publish/unpublish` 최상위 입력의 옛 `expected_updated_at` 또는 `expected_published`는 새 키를 함께 보내도 `BAD_REQUEST`로 거절한다. `media_uses.field_path`는 최상위 `"<필드키>"`, 조건부 하위 `"<조건필드키>.<분기>.<하위필드키>"`, 본문 `"body"`를 사용한다.

---

## 1. 생성 (`create`)

### 핵심 요구사항

<details>
<summary><strong><code>ENT-CRT-1</code></strong> 필수 정보만으로 빈 초안 작업본을 만들면 슬러그와 필수 필드를 비워 둔 채 기본값을 채운다</summary>

- **전제**: 스키마에 `body`가 없고 `required: true` 필드가 있는 컬렉션과 `locale`이 있고 컬렉션 테이블들이 비어 있다
- **행동**: 해당 `collection`과 `locale`만으로 `entries.create`를 실행한다
- **결과**:
  - `ENT-CRT-1.1` 반환값의 `id`가 UUID 형식이고 `collection`과 `locale`이 입력과 같으며 `source_locale`이 입력 `locale`, `slug`는 `null`, `fields`는 `{}`, `folder_id`와 `published_at`·`published_updated_at`은 `null`이며 `body` 키는 없다
  - `ENT-CRT-1.2` `<collection>` 테이블에 `id`, `source_locale`이 반환값과 같고 `folder_id`와 `trashed_at`이 `null`인 행이 하나 생긴다
  - `ENT-CRT-1.3` `<collection>_data` 테이블에 `entry_id`, `locale`, `status: "draft"`, `slug: null`, `translation_seen: {}`인 행이 하나 생기고 `status: "published"` 행은 없다
  - `ENT-CRT-1.4` 반환값의 `created_at`과 `updated_at`이 실행 전후 시각 사이이고 `locales`가 `{ [locale]: "draft" }`이다
  - `ENT-CRT-1.5` 반환값의 `version`은 새 유효한 버전이다.
  - `ENT-CRT-1.6` `published_version`은 `null`이다.

</details>

<details>
<summary><strong><code>ENT-CRT-2</code></strong> 지정한 슬러그로 작업본을 만든다</summary>

- **전제**: 스키마에 컬렉션과 `locale`이 있고 컬렉션 테이블들이 비어 있다
- **행동**: 해당 `collection`, `locale`, 유효한 `slug`로 `entries.create`를 실행한다
- **결과**:
  - `ENT-CRT-2.1` 반환값의 `id`가 UUID 형식이고 `slug`가 입력한 `slug`이다
  - `ENT-CRT-2.2` `<collection>` 테이블에 해당 `id`의 행이 하나 생긴다
  - `ENT-CRT-2.3` `<collection>_data` 테이블에 해당 `entry_id`, `status: "draft"`, 입력한 `slug`의 행이 하나 생긴다

</details>

<details>
<summary><strong><code>ENT-CRT-3</code></strong> 단일 값 필드와 본문, 폴더를 담아 작업본을 저장한다</summary>

- **전제**: 스키마에 `body: true`이고 단일 값 필드들을 가진 컬렉션과 해당 컬렉션 `scope`의 활성 폴더가 있다
- **행동**: 해당 `folder_id`, 유효한 `slug`, 각 필드 값을 담은 `fields`와 유효한 `body`로 `entries.create`를 실행한다
- **결과**:
  - `ENT-CRT-3.1` 반환값의 `folder_id`, `slug`, `fields`, `body`가 입력과 같다
  - `ENT-CRT-3.2` `<collection>` 테이블에 해당 `id`와 `folder_id`를 가진 행이 생긴다
  - `ENT-CRT-3.3` `<collection>_data` 테이블의 해당 작업본 행에 `slug`, `body`와 각 필드 열 값이 저장된다

</details>

<details>
<summary><strong><code>ENT-CRT-4</code></strong> 단건·다건 미디어와 관계 및 조건부 필드를 데이터 테이블과 연결 테이블에 저장한다</summary>

- **전제**: 스키마에 단건·다건 `media`, 단건·다건 `relation`, 하위 필드를 가진 `conditional` 필드가 있는 컬렉션과 활성 미디어, 대상 컬렉션의 활성 글이 있다
- **행동**: 단건·다건 참조 값과 조건부 분기 값을 `fields`에 담아 `entries.create`를 실행한다
- **결과**:
  - `ENT-CRT-4.1` 반환값의 `fields`가 입력과 같다
  - `ENT-CRT-4.2` `<collection>_data` 테이블에 단건 참조 열과 `<field>`, `<field>__<option>__<subfield>` 열 값이 저장된다
  - `ENT-CRT-4.3` `<collection>_rels` 테이블에 다건 미디어와 다건 관계가 입력 순서(`position`)와 `path`대로 저장된다

</details>

<details>
<summary><strong><code>ENT-CRT-5</code></strong> 본문·최상위 미디어·조건부 하위 미디어의 참조를 경로별로 한 번씩 사용처에 기록한다</summary>

- **전제**: 스키마에 `body: true`이고 최상위 `media` 필드와 `conditional` 하위 `media` 필드를 가진 컬렉션이 있고, 활성 미디어 여럿이 있으며 `media_uses`가 비어 있다
- **행동**: 최상위 미디어 필드, 조건부 하위 미디어 필드, `body`에서 미디어를 참조하고 같은 경로에서 같은 미디어를 대소문자만 달리해 다시 참조하는 입력으로 `entries.create`를 실행한다
- **결과**:
  - `ENT-CRT-5.1` `media_uses`에 `source_kind`가 `"entry"`, `source_id`가 반환된 `id`인 행이 경로(`"<미디어필드>"`, `"<조건필드>.<분기>.<하위미디어필드>"`, `"body"`)와 미디어의 쌍마다 정확히 하나씩 생긴다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ENT-CRT-6</code></strong> 스키마에 없는 컬렉션에는 글을 만들 수 없다</summary>

- **전제**: 스키마에 컬렉션과 `locale`이 있고 컬렉션 테이블들이 비어 있다
- **행동**: 스키마의 `collections`에 없는 `collection`과 유효한 `locale`로 `entries.create`를 실행한다
- **결과**:
  - `ENT-CRT-6.1` `BAD_REQUEST` 오류를 던진다

</details>

<details>
<summary><strong><code>ENT-CRT-7</code></strong> 스키마에 없는 언어 코드로는 글을 만들 수 없다</summary>

- **전제**: 스키마에 컬렉션과 `locales`가 있고 컬렉션 테이블들이 비어 있다
- **행동**: 해당 `collection`과 `locales`에 없는 `locale`로 `entries.create`를 실행한다
- **결과**:
  - `ENT-CRT-7.1` `BAD_REQUEST` 오류를 던진다
  - `ENT-CRT-7.2` `<collection>` 테이블이 비어 있다

</details>

<details>
<summary><strong><code>ENT-CRT-8</code></strong> 다른 범위의 폴더에는 글을 넣을 수 없다</summary>

- **전제**: 스키마에 컬렉션이 있고 `"media"` `scope`의 폴더가 하나 있으며 컬렉션 테이블들이 비어 있다
- **행동**: `"media"` 폴더의 `id`를 `folder_id`로 주어 `entries.create`를 실행한다
- **결과**:
  - `ENT-CRT-8.1` `BAD_REQUEST` 오류를 던진다
  - `ENT-CRT-8.2` `<collection>` 테이블이 비어 있다

</details>

<details>
<summary><strong><code>ENT-CRT-9</code></strong> 스키마에 정의되지 않은 필드가 들어 있으면 글을 만들 수 없다</summary>

- **전제**: 스키마에 컬렉션이 있고 `<collection>` 테이블이 비어 있다
- **행동**: 컬렉션의 `fields`에 없는 키가 포함된 `fields`로 `entries.create`를 실행한다
- **결과**:
  - `ENT-CRT-9.1` `BAD_REQUEST` 오류를 던진다
  - `ENT-CRT-9.2` `<collection>` 테이블이 비어 있다

</details>

<details>
<summary><strong><code>ENT-CRT-10</code></strong> 필드의 타입이나 길이 제한에 어긋난 값이면 글을 만들 수 없다</summary>

- **전제**: 스키마에 타입과 길이 제한이 있는 필드를 가진 컬렉션이 있고 `<collection>` 테이블이 비어 있다
- **행동**: 필드 타입이나 길이 제한에 어긋난 값을 담은 입력으로 `entries.create`를 실행한다
- **결과**:
  - `ENT-CRT-10.1` `BAD_REQUEST` 오류를 던진다
  - `ENT-CRT-10.2` `<collection>` 테이블이 비어 있다

</details>

<details>
<summary><strong><code>ENT-CRT-11</code></strong> 조건부 필드에서 선택한 분기에 없는 하위 필드가 들어 있으면 글을 만들 수 없다</summary>

- **전제**: 스키마에 서로 다른 하위 필드를 가진 두 분기의 `conditional` 필드가 있는 컬렉션이 있고 `<collection>` 테이블이 비어 있다
- **행동**: 첫 번째 분기를 `option`으로 선택하면서 두 번째 분기의 하위 필드를 `fields`에 담아 `entries.create`를 실행한다
- **결과**:
  - `ENT-CRT-11.1` `BAD_REQUEST` 오류를 던진다
  - `ENT-CRT-11.2` `<collection>` 테이블이 비어 있다

</details>

<details>
<summary><strong><code>ENT-CRT-12</code></strong> 본문을 쓰지 않는 컬렉션에는 본문을 넣을 수 없다</summary>

- **전제**: 스키마에 `body`가 설정되지 않은 컬렉션이 있고 `<collection>` 테이블이 비어 있다
- **행동**: 유효한 `body`를 넣어 `entries.create`를 실행한다
- **결과**:
  - `ENT-CRT-12.1` `BAD_REQUEST` 오류를 던진다
  - `ENT-CRT-12.2` `<collection>` 테이블이 비어 있다

</details>

<details>
<summary><strong><code>ENT-CRT-13</code></strong> 본문 형식이 맞지 않으면 문제 목록을 담아 글 생성을 거절한다</summary>

- **전제**: 스키마에 `body: true`인 컬렉션이 있고 `config.blocks`에 사용자 정의 블록이 하나 등록되어 있으며 `<collection>` 테이블이 비어 있다
- **행동**: 그 사용자 정의 블록의 `id`가 비어 있고 두 번째 블록의 `type`이 미등록 블록인 `body`로 `entries.create`를 실행한다
- **결과**:
  - `ENT-CRT-13.1` `BAD_REQUEST` 오류를 던진다
  - `ENT-CRT-13.2` 오류의 `details`가 같은 `body`와 `config`에 대한 `validateDoc`의 반환값과 같다
  - `ENT-CRT-13.3` `<collection>` 테이블이 비어 있다

</details>

<details>
<summary><strong><code>ENT-CRT-14</code></strong> 필드나 본문이 휴지통에 있는 미디어를 참조하면 글을 만들 수 없다</summary>

- **전제**: 스키마에 `body: true`와 `media` 필드가 있는 컬렉션이 있고 휴지통에 들어가 있는(`trashed_at` 설정) 미디어가 하나 있으며 `<collection>`과 `media_uses`가 비어 있다
- **행동**: 해당 미디어의 `id`를 `media` 필드에 담거나 `body`의 `attrs.mediaId`에 담아 `entries.create`를 실행한다
- **결과**:
  - `ENT-CRT-14.1` `BAD_REQUEST` 오류를 던진다
  - `ENT-CRT-14.2` `<collection>` 테이블이 비어 있다
  - `ENT-CRT-14.3` `media_uses` 테이블이 비어 있다

</details>

<details>
<summary><strong><code>ENT-CRT-15</code></strong> 관계 필드에 대상 컬렉션이 아닌 다른 컬렉션의 글은 연결할 수 없다</summary>

- **전제**: 스키마에 대상 컬렉션을 가리키는 `relation` 필드가 있는 컬렉션과 대상이 아닌 다른 컬렉션이 있고, 다른 컬렉션에 활성 글이 하나 있다
- **행동**: 다른 컬렉션 글의 `id`를 `relation` 필드에 담아 `entries.create`를 실행한다
- **결과**:
  - `ENT-CRT-15.1` `BAD_REQUEST` 오류를 던진다
  - `ENT-CRT-15.2` `<collection>` 테이블이 비어 있다

</details>

<details>
<summary><strong><code>ENT-CRT-16</code></strong> 슬러그 형식이 맞지 않으면 글을 만들 수 없다</summary>

- **전제**: 스키마에 컬렉션과 `locale`이 있고 `<collection>` 테이블이 비어 있다
- **행동**: 공백이 포함된 `slug`로 `entries.create`를 실행한다
- **결과**:
  - `ENT-CRT-16.1` `BAD_REQUEST` 오류를 던진다
  - `ENT-CRT-16.2` `<collection>` 테이블이 비어 있다

</details>

<details>
<summary><strong><code>ENT-CRT-17</code></strong> 같은 컬렉션과 언어에 같은 슬러그의 활성 글이 이미 있으면 글을 만들 수 없다</summary>

- **전제**: 스키마에 컬렉션과 `locale`이 있고, 해당 `collection`과 `locale`에 슬러그가 있는 활성 글이 하나 있다
- **행동**: 같은 `collection`, `locale`, 같은 `slug`로 `entries.create`를 실행한다
- **결과**:
  - `ENT-CRT-17.1` `CONFLICT` 오류를 던진다
  - `ENT-CRT-17.2` `<collection>` 테이블의 행은 원래 하나 그대로이다

</details>

<details>
<summary><strong><code>ENT-CRT-18</code></strong> 같은 컬렉션과 언어에 같은 슬러그로 글을 동시에 두 번 만들면 한 건만 성공하고 나머지는 거절된다</summary>

- **전제**: 스키마에 컬렉션과 `locale`이 있고 컬렉션 테이블들이 비어 있다
- **행동**: 같은 `collection`, 같은 `locale`, 같은 `slug`로 `entries.create` 두 건을 동시에 실행한다
- **결과**:
  - `ENT-CRT-18.1` 한 건은 성공하고 나머지 한 건은 `CONFLICT` 오류를 던진다
  - `ENT-CRT-18.2` `<collection>_data` 테이블에 해당 `locale`·`status: "draft"`·`slug`를 가진 행이 정확히 하나만 남는다

</details>

## 2. 조회 (`get` · `list`)

### 핵심 요구사항

<details>
<summary><strong><code>ENT-READ-1</code></strong> 기본 단건 조회는 발행된 글의 원문 언어 발행본을 돌려준다</summary>

- **전제**: 작업본(`status: "draft"`)과 다른 `slug`·필드 값으로 발행본(`status: "published"`) 행이 있는 활성 글이 하나 있다
- **행동**: 해당 글의 `id`만으로 `entries.get`을 실행한다
- **결과**:
  - `ENT-READ-1.1` 반환값의 `id`, `collection`, `source_locale`, `folder_id`가 `<collection>` 행과 같고 `locale`이 `source_locale`이다
  - `ENT-READ-1.2` 반환값의 `slug`, `fields`, `published_at`이 `status = 'published'` 행과 같다
  - `ENT-READ-1.3` 반환값의 `updated_at`과 `published_updated_at`이 해당 언어 발행본의 `updated_at`과 같다
  - `ENT-READ-1.4` `version`과 `published_version`은 해당 언어의 발행본 버전과 같다.

</details>

<details>
<summary><strong><code>ENT-READ-2</code></strong> 컬렉션·언어·발행 슬러그로 발행본을 단건 조회한다</summary>

- **전제**: 작업본과 다른 `slug`로 발행본 행이 있는 활성 글이 두 개 있다
- **행동**: 첫 번째 글의 `collection`, `locale`, 발행된 `slug`로 `entries.get`을 실행한다
- **결과**:
  - `ENT-READ-2.1` 반환값의 `id`, `slug`, `fields`, `published_at`이 첫 번째 글의 발행본과 같다

</details>

<details>
<summary><strong><code>ENT-READ-3</code></strong> 초안 상태로 단건 조회하면 발행본이 있더라도 작업본을 돌려준다</summary>

- **전제**: 작업본과 다른 `slug`·필드 값으로 발행본 행이 있는 활성 글이 하나 있다
- **행동**: 해당 글의 `id`와 `draft: true`로 `entries.get`을 실행한다
- **결과**:
  - `ENT-READ-3.1` 반환값의 `slug`와 `fields`가 `status = 'draft'` 작업본과 같다
  - `ENT-READ-3.2` 반환값의 `published_at`이 `status = 'published'` 행의 `published_at`과 같다
  - `ENT-READ-3.3` 반환값 `updated_at`이 해당 언어 작업본의 `updated_at`, `published_updated_at`이 같은 언어 발행본의 `updated_at`과 같다
  - `ENT-READ-3.4` `version`은 작업본, `published_version`은 같은 언어 발행본의 버전과 같다.

</details>

<details>
<summary><strong><code>ENT-READ-6</code></strong> 조건 없이 목록을 조회하면 활성 글의 발행된 원문 언어만 돌려준다</summary>

- **전제**: 원문 언어(`ko`)와 비원문 언어(`en`)가 모두 발행된 활성 글, 원문 언어는 미발행이고 비원문 언어만 발행된 활성 글, 원문 언어 발행본이 있지만 휴지통에 들어가 있는(`trashed_at` 설정) 글이 각각 하나씩 있다
- **행동**: 인자 없이 `entries.list`를 실행한다
- **결과**:
  - `ENT-READ-6.1` 반환값의 `items`에 첫 번째 글의 원문 언어(`"ko"`) 행 하나만 있고 `total`이 `1`이다
  - `ENT-READ-6.2` 반환된 항목의 `slug`, `fields`, `published_at`이 첫 번째 글 `"ko"`의 발행본 행과 같다
  - `ENT-READ-6.3` 반환된 행의 `published_updated_at`이 그 발행본의 `updated_at`과 같다
  - `ENT-READ-6.4` `version`과 `published_version`은 반환된 발행본 버전과 같다.

</details>

<details>
<summary><strong><code>ENT-READ-7</code></strong> 초안 상태로 목록을 조회하면 모든 활성 글의 원문 언어 작업본을 최근 수정순으로 돌려준다</summary>

- **전제**: 먼저 수정된 발행본 있는 활성 글, 나중에 수정된 미발행 활성 글, 휴지통에 들어가 있는(`trashed_at` 설정) 글이 각각 하나씩 있다
- **행동**: `draft: true`로 `entries.list`를 실행한다
- **결과**:
  - `ENT-READ-7.1` 반환값의 `items`에 `trashed_at`이 `null`인 글 두 개만 작업본 `fields`로 담기고 `total`이 `2`이다
  - `ENT-READ-7.2` 발행된 글의 `published_at`이 발행본 행의 시각이다
  - `ENT-READ-7.3` 미발행 글의 `published_at`이 `null`이다
  - `ENT-READ-7.4` `items`가 나중에 수정된 글, 먼저 수정된 글 순서(`updated_at` 내림차순)이다
  - `ENT-READ-7.5` 두 행의 `updated_at`이 각각 실제 작업본의 시각과 같다
  - `ENT-READ-7.6` 발행된 행의 `published_updated_at`은 해당 발행본의 `updated_at`이고 미발행 행의 `published_updated_at`은 `null`이다
  - `ENT-READ-7.7` 각 행의 `version`은 그 작업본 버전이다.
  - `ENT-READ-7.8` 발행된 행의 `published_version`은 해당 발행본 버전, 미발행 행은 `null`이다.

</details>

<details>
<summary><strong><code>ENT-READ-8</code></strong> 컬렉션·언어·폴더를 지정하면 모두 일치하는 해당 폴더 직속 글만 돌려준다</summary>

- **전제**: 대상 컬렉션과 `locale`에 속한 대상 폴더 직속 글, 그 하위 폴더의 글, `folder_id`가 `null`인 글, 다른 `locale`만 가진 글, 다른 컬렉션의 글이 각각 하나씩 있다
- **행동**: 대상 `collection`, `locale`, 대상 폴더의 `id`인 `folder_id`, `draft: true`로 `entries.list`를 실행한다
- **결과**:
  - `ENT-READ-8.1` 반환값의 `items`에 조건에 모두 일치하는 대상 폴더 직속 글 하나만 있고 `total`이 `1`이다

</details>

<details>
<summary><strong><code>ENT-READ-9</code></strong> 폴더를 비워 목록을 조회하면 루트 글만 돌려준다</summary>

- **전제**: `folder_id`가 `null`인 글 하나와 폴더에 속한 글 하나가 있다
- **행동**: `folder_id: null`과 `draft: true`로 `entries.list`를 실행한다
- **결과**:
  - `ENT-READ-9.1` 반환값의 `items`에 `folder_id`가 `null`인 글 하나만 있고 `total`이 `1`이다

</details>

<details>
<summary><strong><code>ENT-READ-10</code></strong> 역방향 관계 조건으로 목록을 조회하면 해당 대상을 참조하는 글만 돌려준다</summary>

- **전제**: 같은 필드 키로 단건 `relation` 필드를 가진 첫 번째 컬렉션과 `many: true` `relation` 필드를 가진 두 번째 컬렉션이 있다. 발행본에서 대상 글을 참조하는 글이 각 컬렉션에 하나씩 있고, 작업본에서만 대상 글을 참조하고 발행본에서는 참조하지 않는 글이 하나 더 있다
- **행동**: 해당 필드 키와 대상 글 `id`를 `relation` 조건으로 주어 `entries.list`를 실행한다
- **결과**:
  - `ENT-READ-10.1` 반환값의 `items`에 발행본에서 대상 글을 참조하는 글 두 개만 있고 `total`이 `2`이다

</details>

<details>
<summary><strong><code>ENT-READ-11</code></strong> 비원문 언어를 지정해 단건 조회하면 해당 언어의 발행본을 돌려준다</summary>

- **전제**: 원문 언어(`ko`)와 비원문 언어(`en`)가 모두 발행된 활성 글이 하나 있다
- **행동**: 해당 글의 `id`와 `locale: "en"`으로 `entries.get`을 실행한다
- **결과**:
  - `ENT-READ-11.1` 반환값의 `id`가 해당 글 `id`, `locale`이 `"en"`, `source_locale`이 `"ko"`이다
  - `ENT-READ-11.2` 반환값의 `slug`, `fields`, `published_at`이 `"en"`의 발행본 행과 같다

</details>

<details>
<summary><strong><code>ENT-READ-13</code></strong> 언어를 생략해 목록을 조회하면 번역 언어가 있어도 글마다 원문 언어 한 행씩만 돌려준다</summary>

- **전제**: 원문 언어(`ko`)와 번역 언어(`en`)가 모두 있는 활성 글 하나와, 원문 언어(`en`)만 있는 활성 글 하나가 있다
- **행동**: `draft: true`만으로 `entries.list`를 실행한다
- **결과**:
  - `ENT-READ-13.1` 반환값의 `items`에 첫 번째 글의 `"ko"` 행과 두 번째 글의 `"en"` 행 두 개만 있고 `total`이 `2`이다

</details>

<details>
<summary><strong><code>ENT-READ-14</code></strong> 발행본 조회에서는 휴지통에 들어간 미디어나 글을 가리키는 참조가 빠진다</summary>

- **전제**: 단건 `media` 필드와 다건 `relation` 필드를 가진 활성 글이 미디어 하나와 대상 글 두 개(첫 번째 대상 글, 두 번째 대상 글)를 참조하도록 발행된 뒤, 그 미디어와 첫 번째 대상 글이 휴지통으로 이동했다
- **행동**: 해당 글의 `id`만으로 `entries.get`을 실행한다
- **결과**:
  - `ENT-READ-14.1` 반환값의 `fields`에 단건 `media` 필드 키가 없고, 다건 `relation` 필드는 활성 상태인 두 번째 대상 글 하나만 담고 있다

</details>

<details>
<summary><strong><code>ENT-READ-15</code></strong> 초안 조회에서는 휴지통에 들어간 미디어나 글을 가리키는 참조도 그대로 보인다</summary>

- **전제**: 단건 `media` 필드와 다건 `relation` 필드를 가진 활성 글의 작업본이 미디어 하나와 대상 글 두 개(첫 번째 대상 글, 두 번째 대상 글)를 참조하도록 저장된 뒤, 그 미디어와 첫 번째 대상 글이 휴지통으로 이동했다
- **행동**: 해당 글의 `id`와 `draft: true`로 `entries.get`을 실행한다
- **결과**:
  - `ENT-READ-15.1` 반환값의 `fields`에서 단건 `media` 필드는 휴지통에 간 미디어의 `id`이고, 다건 `relation` 필드는 첫 번째 대상 글과 두 번째 대상 글을 원래 순서대로 담고 있다

</details>

<details>
<summary><strong><code>ENT-READ-17</code></strong> 초안 단건 조회에서 글의 모든 언어 발행 상태(초안·발행됨·바뀜)를 한 번에 돌려준다</summary>

- **전제**: 한 글에 세 언어가 있고, `"ko"`는 발행 뒤 그대로, `"en"`은 발행 뒤 초안을 수정한 상태, `"ja"`는 미발행 상태이다
- **행동**: 해당 글의 `id`와 `draft: true`로 `entries.get`을 실행한다
- **결과**:
  - `ENT-READ-17.1` 반환값의 `locales`가 `{ ko: "published", en: "changed", ja: "draft" }`이다

</details>

<details>
<summary><strong><code>ENT-READ-26</code></strong> 초안 목록 조회에서도 각 글의 모든 언어 발행 상태를 한 번에 돌려준다</summary>

- **전제**: 한 글에 세 언어가 있고, `"ko"`는 발행 뒤 그대로, `"en"`은 발행 뒤 초안을 수정한 상태, `"ja"`는 미발행 상태이다
- **행동**: `draft: true`로 `entries.list`를 실행한다
- **결과**:
  - `ENT-READ-26.1` 반환값 `items`의 해당 글 `locales`가 `{ ko: "published", en: "changed", ja: "draft" }`이다

</details>

<details>
<summary><strong><code>ENT-READ-18</code></strong> 발행 상태 조건으로 해당 언어 행이 초안·발행됨·바뀜인 글만 골라 돌려준다</summary>

- **전제**: 같은 컬렉션에 원문 언어가 미발행인 글, 발행 뒤 수정하지 않은 글(번역 언어는 미발행), 발행 뒤 원문 초안을 수정한 글 셋이 있다
- **행동**: `draft: true`와 `publication: ["draft", "changed"]`로 `entries.list`를 실행한다
- **결과**:
  - `ENT-READ-18.1` 반환값의 `items`에 미발행 글과 바뀜 글 두 개만 담기고 발행 뒤 수정하지 않은 글은 빠진다
  - `ENT-READ-18.2` 반환값의 `total`이 `2`이다

</details>

<details>
<summary><strong><code>ENT-READ-19</code></strong> 검색어를 주면 슬러그·텍스트 필드·본문 글자에서 대소문자 구분 없이 찾고 특수 기호와 블록 구조 이름을 오인하지 않는다</summary>

- **전제**: `body: true`이고 텍스트 필드(`title`)와 조건부 하위 텍스트 필드(`note`)를 가진 컬렉션에 슬러그가 `"intro-guide"`이고 `title`이 `"100% 할인"`인 글, `title`이 `"1000 할인"`인 함정 글, `title`이 `"Monti CMS"`인 글, 조건부 하위 `note`가 `"Special"`인 글, 문단 본문이 서식이 나뉜 `"안녕"` + `"하세요"`인 글이 있다
- **행동**: `draft: true`로 `search`에 `"100%"`, `"intro"`, `"monti"`, `"special"`, `"안녕하세요"`, `"paragraph"`를 주어 `entries.list`를 조회한다
- **결과**:
  - `ENT-READ-19.1` `"100%"`와 `"intro"` 검색의 `items`에 각각 `"100% 할인"`·`"intro-guide"` 글 하나만 있고(`"1000 할인"` 제외) `total`이 `1`이다
  - `ENT-READ-19.2` `"monti"` 검색의 `items`에 `"Monti CMS"` 글 하나만 있고 `total`이 `1`이다
  - `ENT-READ-19.3` `"special"` 검색의 `items`에 조건부 하위 `note` 글 하나만 있고 `total`이 `1`이다
  - `ENT-READ-19.4` `"안녕하세요"` 검색의 `items`에 서식이 나뉜 문단 글 하나만 있고 `total`이 `1`이다
  - `ENT-READ-19.5` `"paragraph"` 검색의 `items`가 비어 있고 `total`이 `0`이다

</details>

<details>
<summary><strong><code>ENT-READ-20</code></strong> 검색 대상을 지정하면 고른 위치에서만 찾는다</summary>

- **전제**: `body: true`이고 텍스트 필드(`title`)를 가진 컬렉션에 `slug`에만 `"alpha"`가 든 글, `title`에만 `"alpha"`가 든 글, `body`에만 `"alpha"`가 든 글이 있다
- **행동**: `collection`, `draft: true`, `search: "alpha"`, `search_in: ["title", "body"]`로 `entries.list`를 실행한다
- **결과**:
  - `ENT-READ-20.1` 반환값의 `items`에 `title`과 `body`가 일치하는 글 두 개만 담기고 `slug`만 일치하는 글은 빠진다
  - `ENT-READ-20.2` 반환값의 `total`이 `2`이다

</details>

<details>
<summary><strong><code>ENT-READ-21</code></strong> 단건 필드의 값 일치와 여러 값 포함 조건으로 글을 걸러 돌려준다</summary>

- **전제**: `select`(`category`), `boolean`(`featured`), `text`(`code`) 필드를 가진 컬렉션에 첫 번째 글(`category: "dev"`, `featured: true`, `code: "2024"`), 두 번째 글(`category: "design"`, `featured: false`, `code: "2025"`), 세 번째 글(`category: "news"`, `featured: false`, `code: "2026"`)이 있다
- **행동**: `collection`, `draft: true`와 `where`로 `featured: { eq: true }`, `category: { in: ["dev", "design"] }`, `code: { eq: 2024 }` 조건을 각각 주어 `entries.list`를 조회한다
- **결과**:
  - `ENT-READ-21.1` `featured: { eq: true }`의 `items`에 첫 번째 글 하나만 있고 `total`이 `1`이다
  - `ENT-READ-21.2` `category: { in: ["dev", "design"] }`의 `items`에 첫 번째·두 번째 글 두 개만 있고 `total`이 `2`이다
  - `ENT-READ-21.3` `code: { eq: 2024 }`의 `items`에 문자열 `"2024"`로 정규화되어 첫 번째 글 하나만 있고 `total`이 `1`이다

</details>

<details>
<summary><strong><code>ENT-READ-27</code></strong> 여러 값을 고르는 필드에서 포함 조건은 지정한 값 중 하나라도 들어 있는 글을 돌려준다</summary>

- **전제**: `many: true`인 `select`(`tags`)와 `relation`(`authors`) 필드를 가진 컬렉션에 첫 번째 글(`tags: ["news", "dev"]`, `authors: [저자A]`), 두 번째 글(`tags: ["design"]`, `authors: [저자B]`)이 있다
- **행동**: `collection`, `draft: true`와 `where`로 `tags: { in: ["news", "ops"] }`, `authors: { in: [저자A] }` 조건을 각각 주어 `entries.list`를 조회한다
- **결과**:
  - `ENT-READ-27.1` `tags: { in: ["news", "ops"] }`의 `items`에 첫 번째 글 하나만 있고 `total`이 `1`이다
  - `ENT-READ-27.2` `authors: { in: [저자A] }`의 `items`에 첫 번째 글 하나만 있고 `total`이 `1`이다

</details>

<details>
<summary><strong><code>ENT-READ-28</code></strong> 비어 있음 조건으로 값이 없는 글이나 값이 채워진 글만 골라 돌려준다</summary>

- **전제**: `text`(`summary`)와 `many: true` `relation`(`authors`) 필드를 가진 컬렉션에 첫 번째 글(`summary` 미설정, `authors` 미설정), 두 번째 글(`summary: ""`, `authors: []`), 세 번째 글(`summary: "요약"`, `authors: [저자A]`)이 있다
- **행동**: `collection`, `draft: true`와 `where`로 `summary: { empty: true }`, `summary: { empty: false }`, `authors: { empty: true }` 조건을 각각 주어 `entries.list`를 조회한다
- **결과**:
  - `ENT-READ-28.1` `summary: { empty: true }`의 `items`에 첫 번째·두 번째 글 두 개만 있고 `total`이 `2`이다
  - `ENT-READ-28.2` `summary: { empty: false }`의 `items`에 세 번째 글 하나만 있고 `total`이 `1`이다
  - `ENT-READ-28.3` `authors: { empty: true }`의 `items`에 첫 번째·두 번째 글 두 개만 있고 `total`이 `2`이다

</details>

<details>
<summary><strong><code>ENT-READ-22</code></strong> 날짜나 숫자 범위 조건으로 경계값을 포함한 구간 안의 글만 골라 돌려준다</summary>

- **전제**: `date`(`event_at`)와 `number`(`price`) 필드를 가진 컬렉션에 첫 번째 글(`event_at: "2026-01-01T00:00:00.000Z"`, `price: 10`), 두 번째 글(`event_at: "2026-06-01T00:00:00.000Z"`, `price: 20`), 세 번째 글(`event_at: "2026-12-01T00:00:00.000Z"`, `price: 30`)이 순서대로 생성·수정되어 있다
- **행동**: `collection`, `draft: true`와 `where`로 `event_at: { from: "2026-01-01T00:00:00.000Z", to: "2026-06-01T00:00:00.000Z" }`, `price: { from: 20, to: 30 }`, `updated_at: { from: 두번째글.updated_at }` 조건을 각각 주어 `entries.list`를 조회한다
- **결과**:
  - `ENT-READ-22.1` `event_at` 범위 호출의 `items`에 첫 번째·두 번째 글 두 개만 있고 `total`이 `2`이다
  - `ENT-READ-22.2` `price` 범위 호출의 `items`에 두 번째·세 번째 글 두 개만 있고 `total`이 `2`이다
  - `ENT-READ-22.3` `updated_at` 범위 호출의 `items`에 두 번째·세 번째 글 두 개만 있고 `total`이 `2`이다

</details>

<details>
<summary><strong><code>ENT-READ-23</code></strong> 슬러그나 컬렉션 필드로 정렬할 때 빈 값은 내림차순에서도 마지막에 오고 지정한 개수만큼 잘라 전체 개수와 함께 돌려준다</summary>

- **전제**: 텍스트 필드(`title`)를 가진 컬렉션에 첫 번째 글(`slug: "a"`, `title: "Alpha"`), 두 번째 글(`slug: "b"`, `title: "Beta"`), 세 번째 글(`slug: null`, `title: "Gamma"`)이 있다
- **행동**: `sort: "slug"`, `order: "desc"`와 `sort: "title"`, `order: "asc"`, `limit: 2`, `offset: 1`로 `entries.list`를 실행한다
- **결과**:
  - `ENT-READ-23.1` `slug` 내림차순 호출의 `items`가 `"b"`, `"a"`, `null` 순서이다
  - `ENT-READ-23.2` `title` 오름차순 호출의 `items`가 `"Beta"`, `"Gamma"` 순서의 두 개이고 `total`이 `3`이다

</details>

<details>
<summary><strong><code>ENT-READ-29</code></strong> 컬렉션을 생략하고 목록을 조회해도 모든 컬렉션의 글을 하나의 순서로 정렬해 페이지로 나눈다</summary>

- **전제**: 두 컬렉션(`posts`, `pages`)에 `updated_at`이 서로 다른 활성 글이 각각 두 개씩(총 네 개, 수정 순으로 1·2·3·4번 글) 있다
- **행동**: `collection` 없이 `draft: true`, `sort: "updated_at"`, `order: "desc"`, `limit: 2`, `offset: 1`로 `entries.list`를 실행한다
- **결과**:
  - `ENT-READ-29.1` 반환값의 `items`가 최근 수정순 3번·2번 글 두 개를 순서대로 담는다
  - `ENT-READ-29.2` 반환값의 `total`이 `4`이다

</details>

<details>
<summary><strong><code>ENT-READ-31</code></strong> 원문 대체 옵션으로 특정 언어 목록을 조회하면 번역본이 없는 글도 원문으로 함께 돌려주고 선택된 행 기준으로 검색·필터·정렬한다</summary>

- **전제**: 텍스트 필드(`title`)와 다국어(`ko`, `en`)를 가진 컬렉션에 `"ko"`(`title: "한국어 A"`)와 `"en"`(`title: "Alpha EN"`)이 모두 있는 글 A, `"ko"`(`title: "Beta 원문"`)만 있고 `"en"`이 없는 글 B가 있으며, 글 A의 한국어·영어 작업본과 발행본의 시각은 서로 다르고 글 B는 미발행이다
- **행동**: `collection`, `locale: "en"`, `draft: true`, `fallback: true`로 전체 조회, `sort: "title"`, `order: "asc"`, `search: "Beta 원문"`, `search: "한국어 A"`를 각각 실행한다
- **결과**:
  - `ENT-READ-31.1` 전체 조회의 `items`에 글 A(`locale: "en"`, `title: "Alpha EN"`, `locales`에 `"en"` 포함)와 글 B(`locale: "ko"`, `title: "Beta 원문"`, `locales`에 `"en"` 없음)가 모두 담기고 `total`이 `2`이다
  - `ENT-READ-31.2` `sort: "title"`, `order: "asc"` 조회의 `items`가 `"Alpha EN"`(글 A), `"Beta 원문"`(글 B) 순서이다
  - `ENT-READ-31.3` `search: "Beta 원문"`은 글 B 하나를 돌려주고, `search: "한국어 A"`는 글 A의 선택된 `"en"` 행(`"Alpha EN"`)에 일치하지 않아 빈 목록(`total: 0`)을 돌려준다
  - `ENT-READ-31.4` 전체 조회의 글 A가 돌려준 `updated_at`·`published_updated_at`·`published_at`은 영어 작업본·발행본에서 가져온 값이고, 대체된 글 B의 `updated_at`은 한국어 작업본의 값이며 `published_updated_at`·`published_at`은 `null`이다
  - `ENT-READ-31.5` 글 A의 두 버전은 실제 영어 사본에서 온 값이며 글 B의 `version`은 한국어 작업본, `published_version`은 `null`이다.

</details>

<details>
<summary><strong><code>ENT-READ-32</code></strong> 원문 대체 목록 조회에서 미번역 발행 상태 조건으로 해당 언어 번역이 없는 글만 골라 돌려준다</summary>

- **전제**: 다국어(`ko`, `en`) 컬렉션에 `"en"`이 발행된 글 A, `"en"`이 초안인 글 B, `"ko"`만 초안으로 있고 `"en"`이 없는 미번역 글 C 셋이 있다
- **행동**: `collection`, `locale: "en"`, `draft: true`, `fallback: true`와 `publication: ["untranslated"]`, `publication: ["draft", "untranslated"]`, `publication: ["draft"]`를 각각 주어 `entries.list`를 실행한다
- **결과**:
  - `ENT-READ-32.1` `publication: ["untranslated"]`의 `items`에 글 C(`locale: "ko"`) 하나만 담기고 `total`이 `1`이다
  - `ENT-READ-32.2` `publication: ["draft", "untranslated"]`의 `items`에 글 B(`locale: "en"`)와 글 C(`locale: "ko"`) 두 개만 담기고 `total`이 `2`이다
  - `ENT-READ-32.3` `publication: ["draft"]`의 `items`에 글 B(`locale: "en"`) 하나만 담기고 원문만 초안인 미번역 글 C는 빠지며 `total`이 `1`이다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ENT-READ-4</code></strong> 아직 발행하지 않은 글은 기본 발행본 조회에서 찾을 수 없다</summary>

- **전제**: `status = 'published'` 행이 없는 활성 글이 하나 있다
- **행동**: 해당 글의 `id`만으로 `entries.get`을 실행한다
- **결과**:
  - `ENT-READ-4.1` `NOT_FOUND` 오류를 던진다

</details>

<details>
<summary><strong><code>ENT-READ-5</code></strong> 휴지통에 있는 글은 초안 상태로도 조회할 수 없다</summary>

- **전제**: 발행본 행이 있고 휴지통에 들어가 있는(`trashed_at` 설정) 글이 하나 있다
- **행동**: 해당 글의 `id`와 `draft: true`로 `entries.get`을 실행한다
- **결과**:
  - `ENT-READ-5.1` `NOT_FOUND` 오류를 던진다

</details>

<details>
<summary><strong><code>ENT-READ-12</code></strong> 글에 없는 언어를 지정하면 조회할 수 없다</summary>

- **전제**: 원문 언어(`ko`)만 있는 활성 글이 하나 있다
- **행동**: 해당 글의 `id`, `locale: "en"`, `draft: true`로 `entries.get`을 실행한다
- **결과**:
  - `ENT-READ-12.1` `NOT_FOUND` 오류를 던진다

</details>

<details>
<summary><strong><code>ENT-READ-16</code></strong> 스키마에 없는 컬렉션으로는 글을 조회할 수 없다</summary>

- **전제**: 스키마에 컬렉션이 하나 있다
- **행동**: 스키마에 없는 `collection`으로 `entries.get`과 `entries.list`를 실행한다
- **결과**:
  - `ENT-READ-16.1` 두 호출 모두 `BAD_REQUEST` 오류를 던진다

</details>

<details>
<summary><strong><code>ENT-READ-30</code></strong> 공개 발행본 조회에서는 미발행 번역과 수정 중인 초안 내용이 드러나지 않는다</summary>

- **전제**: 텍스트 필드(`title`)를 가진 글 하나가 `"ko"`로 `title: "공개 제목"`으로 발행된 뒤 작업본 `title`을 `"비밀 초안"`으로 고쳤고, 미발행 번역 언어 `"ja"`도 추가되어 있다
- **행동**: 기본 발행본 조회(`draft` 생략)로 해당 글의 `entries.get`과 `search: "비밀"` 조건의 `entries.list`를 실행한다
- **결과**:
  - `ENT-READ-30.1` `entries.get` 반환값의 `locales`가 `{ ko: "published" }`뿐이고 `"ja"`나 `"changed"`가 드러나지 않는다
  - `ENT-READ-30.2` `search: "비밀"` `entries.list`의 `items`가 비어 있고 `total`이 `0`이다

</details>

<details>
<summary><strong><code>ENT-READ-24</code></strong> 빈 검색어나 허용되지 않은 검색 대상·필드 조건·정렬·페이지 값으로는 목록을 조회할 수 없다</summary>

- **전제**: 스키마에 `body`가 없고 `number`(`price`), `boolean`(`featured`), 다건 `select`(`tags`), 조건부(`kind`) 필드를 가진 컬렉션이 있다
- **행동**: 해당 `collection`으로 빈 `search`, `search` 없는 `search_in`, `"body"`·`"price"` `search_in`, 존재하지 않는 필드·빈 `{}`·잘못된 숫자(`price: { eq: "abc" }`)·호환되지 않는 연산자(`featured: { from: "2026-01-01T00:00:00Z" }`, `tags: { eq: "a" }`)·빈 `in: []`의 `where`, 존재하지 않거나 다건·조건부 필드의 `sort`, `limit: 0`·`limit: 201`·`offset: -1`·`publication: []`로 `entries.list`를 실행한다
- **결과**:
  - `ENT-READ-24.1` 빈 `search`와 `search` 없는 `search_in`, `"body"`·`"price"` `search_in` 호출은 모두 `BAD_REQUEST` 오류를 던진다
  - `ENT-READ-24.2` 잘못된 필드·빈 `{}`·변환 불가 값·호환되지 않는 연산자·빈 `in: []`의 `where` 호출은 모두 `BAD_REQUEST` 오류를 던진다
  - `ENT-READ-24.3` 없는 필드·다건 필드·조건부 필드의 `sort` 호출은 모두 `BAD_REQUEST` 오류를 던진다
  - `ENT-READ-24.4` `limit: 0`, `limit: 201`, `offset: -1`, `publication: []` 호출은 모두 `BAD_REQUEST` 오류를 던진다

</details>

<details>
<summary><strong><code>ENT-READ-25</code></strong> 컬렉션을 지정하지 않고 특정 컬렉션의 필드로 검색·필터·정렬할 수 없다</summary>

- **전제**: 스키마에 텍스트 필드(`title`)를 가진 컬렉션이 있다
- **행동**: `collection`을 생략하고 `search: "a"` + `search_in: ["title"]`, `where: { title: { eq: "a" } }`, `sort: "title"`로 `entries.list`를 실행한다
- **결과**:
  - `ENT-READ-25.1` `search_in: ["title"]` 호출은 `BAD_REQUEST` 오류를 던진다
  - `ENT-READ-25.2` `where: { title: { eq: "a" } }` 호출은 `BAD_REQUEST` 오류를 던진다
  - `ENT-READ-25.3` `sort: "title"` 호출은 `BAD_REQUEST` 오류를 던진다

</details>

<details>
<summary><strong><code>ENT-READ-33</code></strong> 공개 발행본 목록에서 원문 대체를 켜도 미발행 번역 초안은 드러나지 않고 발행된 원문만 대체 반환한다</summary>

- **전제**: 다국어(`ko`, `en`) 컬렉션에 `"ko"`가 발행(`title: "공개 원문"`)되고 `"en"`은 미발행 초안(`title: "비밀 영어 초안"`)인 글 A, `"ko"`와 `"en"` 모두 미발행인 글 B가 있다
- **행동**: 기본 발행본 조회(`draft` 생략)로 `collection`, `locale: "en"`, `fallback: true` 전체 조회와 `search: "비밀"` 조회를 실행한다
- **결과**:
  - `ENT-READ-33.1` 전체 조회의 `items`에 글 A의 `"ko"` 발행본(`locale: "ko"`, `title: "공개 원문"`, `locales: { ko: "published" }`) 하나만 담기고 글 B는 빠지며 `total`이 `1`이다
  - `ENT-READ-33.2` `search: "비밀"` 조회의 `items`가 비어 있고 `total`이 `0`이다

</details>

<details>
<summary><strong><code>ENT-READ-34</code></strong> 언어 지정 없이 원문 대체를 켜거나 없는 언어로 대체 조회하거나 대체 옵션 없이 미번역 필터를 쓰면 거절한다</summary>

- **전제**: 다국어(`ko`, `en`) 컬렉션이 있다
- **행동**: `locale` 없이 `fallback: true`, 스키마에 없는 `locale: "xx"`와 `fallback: true`, `fallback` 없이 `locale: "en"`과 `publication: ["untranslated"]`, `locale` 없이 `publication: ["untranslated"]`로 각각 `entries.list`를 실행한다
- **결과**:
  - `ENT-READ-34.1` 네 호출 모두 `BAD_REQUEST` 오류를 던진다

</details>

<details>
<summary><strong><code>ENT-READ-35</code></strong> 조회한 스키마 세대와 글 사본의 버전은 한 스냅샷의 값이다</summary>

- **전제**: 이전 글 사본과 스키마 세대가 있고, 독립 PG 연결에서 비호환 스키마 변경으로 사본의 기존 필드가 제거 또는 재해석되도록 준비한다.
- **행동**: `entries.get` 및 `entries.list` 각각의 실제 SQL 읽기 도중 독립 연결의 스키마 변경을 시도하고 SQL 실행/실제 lock wait를 관측해 순서를 제어한다. 변경 전 읽기와 변경을 반영한 엔진에서의 변경 후 읽기를 각각 검증한다.
- **결과**:
  - `ENT-READ-35.1` 성공한 각 조회는 실제 반환하는 사본의 내용·언어·상태·스키마 세대가 함께 일치하는 한 DB 스냅샷의 버전을 반환한다.
  - `ENT-READ-35.2` 스키마 변경 전 내용에 변경 후 버전을 붙인 결과는 반환하지 않는다.
  - `ENT-READ-35.3` 변경 전 완료된 조회의 버전으로 변경 후에 저장하면 `CONFLICT`이다.

</details>

## 3. 수정 (`update`)

### 핵심 요구사항

<details>
<summary><strong><code>ENT-UPD-1</code></strong> 단건 수정에서 필드·본문 없이 슬러그와 폴더만 주면 지정한 항목만 바꾸고 필드·본문·미디어 사용처·발행본은 유지한다</summary>

- **전제**: `folder_id`가 `null`이고 미디어를 참조해 `media_uses` 행과 발행본 행이 있는 활성 글 하나와, 해당 컬렉션 `scope`의 활성 폴더가 있다
- **행동**: 해당 글의 `id`, 새 `slug`, 해당 폴더의 `id`인 `folder_id`만으로 `entries.update`를 실행한다
- **결과**:
  - `ENT-UPD-1.1` 반환값의 `slug`와 `folder_id`가 새 값이고 `fields`, `body`, `published_at`이 원래 그대로이다
  - `ENT-UPD-1.2` `<collection>` 테이블의 `folder_id`와 `<collection>_data` 작업본 행의 `slug`가 새 값이고 작업본의 필드 값들은 원래 그대로이다
  - `ENT-UPD-1.3` `media_uses`에 해당 글의 기존 참조가 그대로 남아 있다
  - `ENT-UPD-1.4` `<collection>_data` 발행본 행의 `slug`와 필드 값들이 원래 그대로이다

</details>

<details>
<summary><strong><code>ENT-UPD-2</code></strong> 단건 수정에서 필드나 본문을 바꾸면 작업본을 교체하고 해당 글의 미디어 사용처만 갱신한다</summary>

- **전제**: 첫 번째 미디어를 참조해 각각 `media_uses` 행이 있는 대상 글과 다른 글, 대상 글과 같은 `source_id`를 가진 `template`의 `media_uses` 행, 활성 상태인 두 번째 미디어가 있다
- **행동**: 대상 글의 `id`와 두 번째 미디어만 참조하는 새 `fields`로 `entries.update`를 실행한다
- **결과**:
  - `ENT-UPD-2.1` 반환값의 `fields`가 새 `fields`이고 `slug`와 `folder_id`가 원래 그대로이다
  - `ENT-UPD-2.2` `<collection>_data` 테이블에서 대상 글 작업본의 미디어 참조가 두 번째 미디어로 바뀐다
  - `ENT-UPD-2.3` `media_uses`에서 대상 글(`source_kind`가 `"entry"`)의 참조는 두 번째 미디어 하나뿐이다
  - `ENT-UPD-2.4` `media_uses`에서 다른 글의 기존 참조는 그대로 남아 있다
  - `ENT-UPD-2.5` `media_uses`에서 `template`의 기존 참조는 그대로 남아 있다

</details>

<details>
<summary><strong><code>ENT-UPD-3</code></strong> 단건 수정에서 폴더를 비우면 글을 루트로 이동한다</summary>

- **전제**: 폴더에 속한 글이 하나 있다
- **행동**: 해당 글의 `id`와 `folder_id: null`로 `entries.update`를 실행한다
- **결과**:
  - `ENT-UPD-3.1` 반환값의 `folder_id`가 `null`이다
  - `ENT-UPD-3.2` `<collection>` 테이블에서 해당 행의 `folder_id`가 `null`이다

</details>

<details>
<summary><strong><code>ENT-UPD-8</code></strong> 다건 수정은 지정한 글들을 한 폴더로 일괄 이동한다</summary>

- **전제**: 같은 컬렉션에서 `folder_id`가 `null`인 글 두 개와 해당 컬렉션 `scope`의 활성 폴더가 하나 있다
- **행동**: 두 글의 `ids`와 해당 `folder_id`로 `entries.update`를 실행한다
- **결과**:
  - `ENT-UPD-8.1` 반환 목록이 요청한 두 글의 `{ id, folder_id: 새 folder_id }`로 이루어진다
  - `ENT-UPD-8.2` `<collection>` 테이블에서 두 행 모두 `folder_id`가 새 `folder_id`이다

</details>

<details>
<summary><strong><code>ENT-UPD-11</code></strong> 비원문 언어를 지정해 수정하면 그 언어의 작업본만 바꾸고 폴더는 글 전체에 적용한다</summary>

- **전제**: `folder_id`가 `null`이고 원문 언어(`ko`)와 비원문 언어(`en`) 작업본이 있는 활성 글 하나와, 해당 컬렉션 `scope`의 활성 폴더가 있다
- **행동**: 해당 글의 `id`, `locale: "en"`, 새 `slug`, 해당 `folder_id`, 새 `fields`로 `entries.update`를 실행한다
- **결과**:
  - `ENT-UPD-11.1` 반환값의 `locale`이 `"en"`, `source_locale`이 `"ko"`이며 `slug`, `folder_id`, `fields`가 새 값이다
  - `ENT-UPD-11.2` `<collection>_data` 테이블에서 `"en"` 작업본 행의 `slug`와 필드 값들이 새 값이고 `"ko"` 작업본 행은 원래 그대로이다
  - `ENT-UPD-11.3` `<collection>` 테이블에서 해당 글의 `folder_id`가 새 `folder_id`이다

</details>

<details>
<summary><strong><code>ENT-UPD-12</code></strong> 한 언어의 데이터를 바꿔도 같은 글의 다른 언어가 참조하는 미디어 사용처는 유지한다</summary>

- **전제**: 원문 언어(`ko`)가 첫 번째 미디어를, 비원문 언어(`en`)가 두 번째 미디어를 참조하고 `media_uses`에 두 참조가 모두 있는 활성 글과, 활성 상태인 세 번째 미디어가 있다
- **행동**: 해당 글의 `id`, `locale: "en"`, 세 번째 미디어만 참조하는 새 `fields`로 `entries.update`를 실행한다
- **결과**:
  - `ENT-UPD-12.1` `media_uses`에서 해당 글의 참조가 첫 번째 미디어와 세 번째 미디어 두 개이다

</details>

<details>
<summary><strong><code>ENT-UPD-14</code></strong> 작업본에 이미 있던 참조는 대상이 휴지통에 들어가도 그대로 둔 채 다른 항목을 고쳐 저장할 수 있다</summary>

- **전제**: `text` 필드, 단건 `media` 필드, 다건 `relation` 필드, `body: true`를 가진 활성 글이 `media` 필드와 `body` 블록(`attrs.mediaId`)으로 같은 미디어 하나를, 다건 `relation` 필드로 대상 글 하나를 참조하도록 저장된 뒤 그 미디어와 대상 글이 휴지통으로 이동했다(`trashed_at` 설정)
- **행동**: 해당 글의 `id`와 기존 참조 ID들을 그대로 유지하고 `text` 필드와 `body`의 문단 글자만 바꾼 `fields`·`body`로 `entries.update`를 실행한다
- **결과**:
  - `ENT-UPD-14.1` 반환값의 `fields`와 `body`에 바뀐 글자와 기존 참조 ID들이 그대로 들어 있다
  - `ENT-UPD-14.2` `media_uses`에 해당 글의 기존 미디어 참조가 그대로 남아 있다
  - `ENT-UPD-14.3` `<collection>_data` 작업본 행의 `media` 열과 `<collection>_rels`의 다건 관계 행이 기존 참조 ID 그대로이다

</details>

<details>
<summary><strong><code>ENT-UPD-16</code></strong> 단건 수정에서 필드만 바꾸면 본문이 유지되고 본문만 바꾸면 필드가 유지된다</summary>

- **전제**: `body: true`이고 `text` 필드를 가진 컬렉션에 필드 값과 본문이 모두 저장된 활성 글이 하나 있다
- **행동**: 해당 글의 `id`와 새 `fields`만으로 `entries.update`를 실행하고, 이어서 새 `body`만으로 `entries.update`를 실행한다
- **결과**:
  - `ENT-UPD-16.1` 첫 번째 수정 결과의 `fields`가 새 값이고 `body`가 원래 본문 그대로이다
  - `ENT-UPD-16.2` 두 번째 수정 결과의 `body`가 새 본문이고 `fields`가 첫 번째 수정에서 바뀐 값 그대로이다

</details>

<details>
<summary><strong><code>ENT-UPD-24</code></strong> 검토한 작업본 버전이 일치하면 글을 수정하고 수정 시각을 갱신하며 발행된 글은 바뀜 상태가 된다</summary>

- **전제**: 발행된 활성 글이 하나 있다
- **행동**: 해당 글의 `id`, 새 `fields`, 작업본의 `version`을 `expected_version`으로 주어 `entries.update`를 실행한다
- **결과**:
  - `ENT-UPD-24.1` 반환값의 `fields`가 새 값이다
  - `ENT-UPD-24.2` 반환값의 `created_at`이 원래 그대로이고 `updated_at`이 이전보다 뒤 시각이다
  - `ENT-UPD-24.3` 반환값의 `locales[locale]`이 `"changed"`이다
  - `ENT-UPD-24.4` 반환값의 `published_updated_at`과 `published_at`은 수정 전 해당 언어 발행본의 값과 같다
  - `ENT-UPD-24.5` 반환된 작업본 `version`이 이전보다 증가한다.
  - `ENT-UPD-24.6` `published_version`은 수정 전과 같다.

</details>

<details>
<summary><strong><code>ENT-UPD-25</code></strong> 발행된 글의 폴더만 옮겨도 작업본의 수정 시각과 발행 상태는 바뀌지 않는다</summary>

- **전제**: 발행된 활성 글 하나와 해당 컬렉션 `scope`의 활성 폴더가 하나 있다
- **행동**: 해당 글의 `id`와 `folder_id`만으로 `entries.update`를 실행한다
- **결과**:
  - `ENT-UPD-25.1` 반환값의 `folder_id`가 새 폴더이다
  - `ENT-UPD-25.2` 반환값의 `updated_at`이 이전 그대로이고 `locales[locale]`이 `"published"` 그대로이다
  - `ENT-UPD-25.3` 작업본과 발행본의 버전은 이동 전과 같다.

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ENT-UPD-4</code></strong> 단건 수정에서 존재하지 않거나 기존에 없던 휴지통 미디어를 필드나 본문에 새로 넣으면 수정을 거절하고 기존 상태를 유지한다</summary>

- **전제**: 첫 번째 활성 미디어를 참조해 `media_uses` 행이 있는 글 하나와, 그 글이 참조하지 않던 휴지통(`trashed_at` 설정) 미디어가 하나 있다
- **행동**: 해당 글의 `id`와 존재하지 않는 UUID를 `media` 필드에 담거나 휴지통 미디어의 `id`를 `body`의 `attrs.mediaId`에 담아 `entries.update`를 실행한다
- **결과**:
  - `ENT-UPD-4.1` `BAD_REQUEST` 오류를 던진다
  - `ENT-UPD-4.2` `<collection>_data` 테이블에서 해당 작업본 행이 원래 그대로이다
  - `ENT-UPD-4.3` `media_uses`에 해당 글의 기존 참조가 그대로 남아 있다

</details>

<details>
<summary><strong><code>ENT-UPD-5</code></strong> 단건 수정에서 기존에 없던 휴지통 글을 관계 필드에 새로 연결하려 하면 거절한다</summary>

- **전제**: `relation` 필드를 가진 글 하나와 `to` 컬렉션에서 그 글이 참조하지 않던 휴지통(`trashed_at` 설정) 글 하나가 있다
- **행동**: 해당 글의 `id`와 휴지통 글의 `id`를 `relation` 필드에 담은 `fields`로 `entries.update`를 실행한다
- **결과**:
  - `ENT-UPD-5.1` `BAD_REQUEST` 오류를 던진다
  - `ENT-UPD-5.2` `<collection>_data` 테이블에서 해당 작업본 행이 원래 그대로이다

</details>

<details>
<summary><strong><code>ENT-UPD-6</code></strong> 휴지통에 있는 글은 수정할 수 없다</summary>

- **전제**: 휴지통에 들어가 있는(`trashed_at` 설정) 글이 하나 있다
- **행동**: 해당 글의 `id`와 새 `slug`로 `entries.update`를 실행한다
- **결과**:
  - `ENT-UPD-6.1` `NOT_FOUND` 오류를 던진다
  - `ENT-UPD-6.2` `<collection>_data` 테이블에서 해당 작업본 행의 `slug`가 원래 그대로이다

</details>

<details>
<summary><strong><code>ENT-UPD-7</code></strong> 같은 컬렉션과 언어의 다른 활성 글과 슬러그가 겹치면 슬러그를 바꿀 수 없다</summary>

- **전제**: 같은 `collection`과 `locale`에 슬러그가 있는 활성 글이 두 개 있다
- **행동**: 두 번째 글의 `id`와 첫 번째 글의 `slug`로 `entries.update`를 실행한다
- **결과**:
  - `ENT-UPD-7.1` `CONFLICT` 오류를 던진다
  - `ENT-UPD-7.2` `<collection>_data` 테이블에서 두 번째 글의 `slug`가 원래 그대로이다

</details>

<details>
<summary><strong><code>ENT-UPD-9</code></strong> 다건 수정 대상 중 하나라도 휴지통에 있으면 전체 이동을 취소한다</summary>

- **전제**: 같은 컬렉션에서 `folder_id`가 `null`인 활성 글 하나, 휴지통에 들어가 있는(`trashed_at` 설정) 글 하나, 해당 컬렉션 `scope`의 활성 폴더가 하나 있다
- **행동**: 두 글의 `ids`와 해당 `folder_id`로 `entries.update`를 실행한다
- **결과**:
  - `ENT-UPD-9.1` `NOT_FOUND` 오류를 던진다
  - `ENT-UPD-9.2` `<collection>` 테이블에서 활성 글의 `folder_id`가 `null` 그대로이다

</details>

<details>
<summary><strong><code>ENT-UPD-10</code></strong> 다건 수정에서 이동할 폴더가 휴지통에 있으면 전체 이동을 취소한다</summary>

- **전제**: 같은 컬렉션에서 `folder_id`가 `null`인 글 두 개와 해당 컬렉션 `scope`에서 휴지통에 들어가 있는(`trashed_at` 설정) 폴더가 하나 있다
- **행동**: 두 글의 `ids`와 휴지통 폴더의 `id`인 `folder_id`로 `entries.update`를 실행한다
- **결과**:
  - `ENT-UPD-10.1` `BAD_REQUEST` 오류를 던진다
  - `ENT-UPD-10.2` `<collection>` 테이블에서 두 글의 `folder_id`가 모두 `null` 그대로이다

</details>

<details>
<summary><strong><code>ENT-UPD-13</code></strong> 글에 없는 언어를 지정하면 수정할 수 없다</summary>

- **전제**: 원문 언어(`ko`)만 있는 활성 글이 하나 있다
- **행동**: 해당 글의 `id`, `locale: "en"`, 새 `slug`로 `entries.update`를 실행한다
- **결과**:
  - `ENT-UPD-13.1` `NOT_FOUND` 오류를 던진다
  - `ENT-UPD-13.2` `<collection>_data` 테이블의 `"ko"` 작업본 행이 원래 그대로이다

</details>

<details>
<summary><strong><code>ENT-UPD-15</code></strong> 단건 수정에서 슬러그를 빈 문자열로 바꿀 수 없다</summary>

- **전제**: 유효한 `slug`가 있는 활성 글이 하나 있다
- **행동**: 해당 글의 `id`와 빈 문자열 `slug: ""`로 `entries.update`를 실행한다
- **결과**:
  - `ENT-UPD-15.1` `BAD_REQUEST` 오류를 던진다
  - `ENT-UPD-15.2` `<collection>_data` 테이블에서 해당 작업본 행의 `slug`가 원래 그대로이다

</details>

<details>
<summary><strong><code>ENT-UPD-17</code></strong> 단건 수정에서 다른 범위나 휴지통의 폴더로 옮길 수 없고, 다건 수정에서는 폴더를 비워 루트로 옮길 수 있다</summary>

- **전제**: 컬렉션에 활성 글 둘(폴더에 속한 글 둘)과 `"media"` `scope`의 폴더가 하나 있다
- **행동**: 첫 번째 글의 `id`와 `"media"` 폴더의 `id`로 단건 `entries.update`를 실행하고, 두 글의 `ids`와 `folder_id: null`로 다건 `entries.update`를 실행한다
- **결과**:
  - `ENT-UPD-17.1` 단건 수정은 `BAD_REQUEST` 오류를 던지고 첫 번째 글의 `folder_id`가 원래 그대로이다
  - `ENT-UPD-17.2` 다건 수정은 두 글의 `folder_id`를 모두 `null`로 바꾼다

</details>

<details>
<summary><strong><code>ENT-UPD-18</code></strong> 필드와 본문을 보내지 않고 슬러그나 폴더만 바꿀 때는 기존 필드와 본문을 다시 검사하지 않는다</summary>

- **전제**: `body: true` 컬렉션의 활성 글 본문이 미디어를 참조하도록 저장된 뒤 그 미디어가 휴지통에서 영구 삭제되었다
- **행동**: 해당 글의 `id`와 새 `slug`만으로 `entries.update`를 실행한다
- **결과**:
  - `ENT-UPD-18.1` 반환값의 `slug`가 새 `slug`이고 오류를 던지지 않는다

</details>

<details>
<summary><strong><code>ENT-UPD-20</code></strong> 같은 글의 필드와 본문을 동시에 각각 수정해도 두 변경이 모두 남고 미디어 사용처가 일치한다</summary>

- **전제**: `storage`가 설정되어 있고 `body: true`와 `text` 필드가 있는 컬렉션의 활성 글 하나와 활성 미디어 하나가 있다
- **행동**: 해당 글의 `fields`만 바꾸는 `entries.update`와 해당 미디어를 참조하는 `body`만 바꾸는 `entries.update`를, 두 호출이 모두 변경 전 작업본을 읽은 뒤 어느 쪽도 `<collection>_data`에 쓰기 전에 겹치도록 실행한다
- **결과**:
  - `ENT-UPD-20.1` 두 호출 모두 오류 없이 끝난다
  - `ENT-UPD-20.2` `<collection>_data` 테이블의 작업본에 바뀐 `fields`와 바뀐 `body`가 모두 저장되어 있다
  - `ENT-UPD-20.3` `media_uses`에 해당 글의 `"body"` 경로로 그 미디어 행이 정확히 하나 있다

</details>

<details>
<summary><strong><code>ENT-UPD-21</code></strong> 같은 글의 서로 다른 두 언어를 동시에 수정해도 두 언어 내용과 미디어 사용처가 모두 남는다</summary>

- **전제**: `storage`가 설정되어 있고 `ko` 원문과 `en` 번역 언어 작업본을 가진 활성 글 하나와 활성 미디어 둘(첫 번째 미디어, 두 번째 미디어)이 있다. 두 언어 작업본에서 같은 최상위 미디어 필드가 비어 있다
- **행동**: `ko` 작업본에 첫 번째 미디어를 넣는 `entries.update`가 글 전체의 미디어 사용처를 갱신한 뒤 트랜잭션이 커밋되기 전에, `en` 작업본에 두 번째 미디어를 넣는 `entries.update`를 별도 연결에서 겹쳐 실행한다
- **결과**:
  - `ENT-UPD-21.1` 두 호출 모두 오류 없이 끝난다
  - `ENT-UPD-21.2` `<collection>_data` 테이블의 `ko` 작업본에는 첫 번째 미디어가, `en` 작업본에는 두 번째 미디어가 저장되어 있다
  - `ENT-UPD-21.3` `media_uses`에 두 미디어 각각에 대해 `source_kind`가 `"entry"`, `source_id`가 그 글의 `id`, `field_path`가 그 미디어 필드 키인 행이 하나씩 있다

</details>

<details>
<summary><strong><code>ENT-UPD-22</code></strong> 글을 휴지통에 보내는 동안 그 글을 수정해도 휴지통에 들어간 글의 작업본과 미디어 사용처가 지워지지 않는다</summary>

- **전제**: `storage`가 설정되어 있고 활성 미디어를 참조해 `media_uses` 행이 있는 활성 글 하나가 있다
- **행동**: 해당 글의 미디어 참조를 유지한 채 다른 필드를 바꾸는 `entries.update`가 작업본을 읽은 뒤 `media_uses`를 갱신하기 전에, 그 글의 `trash.move`가 별도 연결에서 커밋되도록 실행한다
- **결과**:
  - `ENT-UPD-22.1` `trash.move`가 성공해 `<collection>` 테이블에 `trashed_at`이 설정된다
  - `ENT-UPD-22.2` `entries.update`는 `NOT_FOUND` 오류를 던진다
  - `ENT-UPD-22.3` 작업본 내용과 `media_uses`의 미디어 사용처 행이 휴지통 이동 전 그대로 남아 있다

</details>

<details>
<summary><strong><code>ENT-UPD-23</code></strong> 폴더를 휴지통에 보내는 동안 그 안의 글을 다른 폴더로 옮기려 해도 글은 폴더와 함께 휴지통에 들어간다</summary>

- **전제**: 컬렉션 `scope`의 활성 폴더 둘(버릴 폴더, 다른 폴더)이 있고, 버릴 폴더 안에 활성 글이 하나 있다
- **행동**: 버릴 폴더의 `trash.move`가 함께 옮길 항목을 정한 뒤, 그 처리가 끝나기 전에 그 글의 `ids`와 다른 폴더의 `folder_id`로 `entries.update`를 실행한다
- **결과**:
  - `ENT-UPD-23.1` `folders` 테이블에서 버릴 폴더에 `trashed_at`이 설정된다
  - `ENT-UPD-23.2` `<collection>` 테이블에서 그 글의 `folder_id`가 버릴 폴더이고 `trashed_at`이 버릴 폴더의 `trashed_at`과 같다

</details>

<details>
<summary><strong><code>ENT-UPD-26</code></strong> 내가 열어 본 뒤 다른 곳에서 이미 고친 글은 덮어쓸 수 없다</summary>

- **전제**: 활성 글이 하나 있고, 그 작업본을 읽어 둔 뒤 다른 호출이 `fields`를 바꿔 저장했다
- **행동**: 처음 읽어 둔 작업본의 `version`을 `expected_version`으로, 또 다른 새 `fields`를 주어 `entries.update`를 실행한다
- **결과**:
  - `ENT-UPD-26.1` `CONFLICT` 오류를 던진다
  - `ENT-UPD-26.2` `<collection>_data` 작업본 행이 직전에 저장된 값 그대로이다

</details>

<details>
<summary><strong><code>ENT-UPD-27</code></strong> 같은 작업본 버전으로 같은 글을 동시에 두 번 수정하면 한 건만 성공하고 나머지는 거절된다</summary>

- **전제**: 활성 글이 하나 저장되어 있다
- **행동**: 같은 `expected_version`(저장된 작업본의 `version`)과 서로 다른 `fields`로 `entries.update` 두 건을 동시에 실행한다
- **결과**:
  - `ENT-UPD-27.1` 한 건은 성공하고 나머지 한 건은 `CONFLICT` 오류를 던진다
  - `ENT-UPD-27.2` `<collection>_data` 작업본 행이 성공한 호출의 값과 같다

</details>


<details>
<summary><strong><code>ENT-UPD-28</code></strong> 복원으로 주소가 바뀐 글은 복원 전 편집 탭의 저장으로 덮어쓸 수 없다</summary>

- **전제**: 폴더 안에 한국어·영어 작업본이 있는 글이 있고, 두 언어의 주소·수정 시각·버전을 읽어 둔다. 폴더를 휴지통으로 이동한 뒤 다른 활성 글이 한국어 작업본의 주소를 차지하고 영어 주소는 겹치지 않는다.
- **행동**: 폴더를 복원한다. 다른 활성 글의 주소를 변경해 이전 한국어 주소를 다시 비운다. 복원 전 읽어 둔 한국어 작업본의 `version`을 `expected_version`으로, 복원 전 주소와 새 제목을 주어 `entries.update`를 실행한다.
- **결과**:
  - `ENT-UPD-28.1` 복원된 한국어 작업본의 주소가 번호를 붙인 값이며 `updated_at`은 복원 전보다 늦다(최소 1ms).
  - `ENT-UPD-28.2` 주소가 바뀌지 않은 영어 작업본의 `slug`와 `updated_at`은 복원 전과 같다.
  - `ENT-UPD-28.3` 오래된 버전을 보낸 `entries.update`가 `CONFLICT` 오류를 던진다.
  - `ENT-UPD-28.4` 한국어 작업본 행이 복원 직후의 값과 같다.
  - `ENT-UPD-28.5` 복원된 한국어 작업본의 `version`이 복원 전과 다르다.
  - `ENT-UPD-28.6` 주소가 바뀌지 않은 영어 작업본의 `version`은 복원 전과 같다.

</details>

<details>
<summary><strong><code>ENT-UPD-29</code></strong> 구식 보호 키나 잘못된 버전으로 작업본을 덮어쓰지 않는다</summary>

- **전제**: 유효한 수정 대상 글과 현재 버전이 있다.
- **행동**: `entries.update`에 옛 `expected_updated_at` 또는 `expected_published`를 새 버전 없이 또는 함께 넣고, 잘못된 새 버전(빈 문자열·숫자가 아닌 값·비정규 10진수 등)도 각각 넣어 실행한다. 새 버전을 생략한 정상 수정도 별도로 실행한다.
- **결과**:
  - `ENT-UPD-29.1` 잘못된 모든 입력은 `BAD_REQUEST`이다.
  - `ENT-UPD-29.2` 거절된 각 요청 전후 작업본·발행본·연결 행이 같다.
  - `ENT-UPD-29.3` 보호 입력을 생략한 정상 수정은 기존대로 성공한다.

</details>

<details>
<summary><strong><code>ENT-UPD-30</code></strong> 내용을 연속으로 저장하면 시각과 별개로 이전 버전을 거절한다</summary>

- **전제**: 발행된 글과 다른 언어·글이 있고, 작업본 수정 시각이 DB 현재 시각보다 미래이고 내부 revision 시퀀스가 JavaScript의 안전한 정수 범위(2^53)를 넘도록 준비한다.
- **행동**: 같은 작업본에 현재 버전으로 내용을 두 번 연속 저장하고 각각 첫 저장 전·중간에 읽은 옛 버전으로 현재 작업본을 고쳐 본다.
- **결과**:
  - `ENT-UPD-30.1` 두 성공한 버전 문자열이 정수 epoch·revision 순서로 증가하며 2^53을 넘는 revision의 정밀도를 잃지 않는다.
  - `ENT-UPD-30.2` 각 옛 버전의 수정은 `CONFLICT`이다.
  - `ENT-UPD-30.3` 성공한 각 쓰기의 `updated_at`은 해당 사본의 이전보다 늦다.
  - `ENT-UPD-30.4` 다른 글·언어와 발행본의 버전 및 수정 시각이 그대로이다.
  - `ENT-UPD-30.5` 거절된 쓰기 직전의 해당 작업본 및 연결 행이 그대로이다.

</details>

<details>
<summary><strong><code>ENT-UPD-31</code></strong> 거절된 참조를 정확히 알려 주되 작업본을 바꾸지 않는다</summary>

- **전제**: 활성 글의 작업본에 사용 가능한 미디어, 존재하지 않는 미디어, 새로 참조하는 휴지통 미디어, 존재하지 않는 관계 대상이 있고 기존에 보존할 수 있는 휴지통 참조도 있다.
- **행동**: 현재 버전으로 이 참조들을 함께 저장하려 하고, 별도로 형식이 잘못된 본문도 저장하려 한다.
- **결과**:
  - `ENT-UPD-31.1` 참조 검사 오류는 기존 `BAD_REQUEST`와 첫 거절 문구를 유지하며 `details`에 거절된 모든 참조의 경로, 미디어·글 구분, ID, 없음·휴지통 구분을 담는다. 사용 가능한 대상과 기존에 허용된 참조는 담지 않는다.
  - `ENT-UPD-31.2` 두 거절 전후의 작업본·버전·미디어 사용처와 관계 행이 같다.
  - `ENT-UPD-31.3` 문서 형식 오류는 기존 검증 상세를 유지하며 참조 검사 오류로 분류되지 않는다.

</details>

## 4. 발행 (`publish`)

> **발행·취소 공통 계약**: `entries.publish({ id, locale, expected_version, expected_published_version, published_at? })`와 `entries.unpublish({ id, locale, expected_version, expected_published_version })`에서 `id`, `locale`, `expected_version`, `expected_published_version`는 필수이다. `expected_version`은 검토한 해당 글·언어 작업본의 `version`이고, `expected_published_version`은 검토한 발행본의 `published_version`(없으면 명시적 `null`)이다. `entries.get({ id, locale, draft: true })` 또는 작업본 목록의 실제 반환 행에서 확인한 값을 사용한다. 원문으로 대체된 행의 버전은 실제 반환 언어에만 해당한다.
> - 필수 값 누락·형식 오류(빈 언어 문자열 포함)는 `BAD_REQUEST`, 형식이 유효하지만 대상 글·언어가 없거나 휴지통에 있으면 `NOT_FOUND`이다. 같은 쓰기 트랜잭션에서 대상 글을 잠근 뒤 변경하기 직전에 두 버전을 비교해 어긋나면 `CONFLICT`를 던지며 작업본·발행본·연결·미디어 사용처와 성공 이벤트는 바꾸지 않는다. 비교 통과 뒤 기존 발행 검사를 진행한다.
> - 현재의 검토 버전이 모두 같으면 기존 발행 시각 유지·지정 및 미발행 취소의 멱등성 계약은 그대로다. 현재 발행본의 내용·발행 시각이 실제로 바뀌면 새 발행본 버전을 발급하며, 발행본이 없으면 `null`이다. 미발행→발행→다시 미발행 등 현재 검토 버전·상태가 같은 중간 이력 자체는 별도로 추적하지 않는다. 화면·승인 등에서 이미 검토한 버전을 실행 직전에 다른 최신 버전으로 대체하거나 자동 재요청하지 않는다. 최신 저장본을 발행하는 것이 명시적인 자동화와 대상 데이터를 같은 쓰기 트랜잭션에서 방금 복원한 Transfer는 실행 직전의 실제 값을 사용할 수 있다.

### 핵심 요구사항

<details>
<summary><strong><code>ENT-PUB-1</code></strong> 슬러그와 필수 필드가 채워진 작업본으로 발행본을 만든다</summary>

- **전제**: 유효한 `slug`와 필수(`required: true`)인 `text`, `number`(값 `0`), `boolean`(값 `false`) 필드가 채워져 있고 미발행 상태인 활성 글이 하나 있다
- **행동**: 해당 글의 `id`, 명시한 `locale`, 검토한 `expected_version`과 `expected_published_version`로 `entries.publish`를 실행한다
- **결과**:
  - `ENT-PUB-1.1` 반환값의 `slug`와 `fields`가 작업본과 같고 `published_at`이 실행 전후 시각 사이이다
  - `ENT-PUB-1.2` `<collection>_data` 테이블에 `status = 'published'`이고 `slug`, 필드 값, `published_at`이 반환값과 같은 행이 생긴다
  - `ENT-PUB-1.3` 작업본 행의 `updated_at`과 필드·본문은 발행 전 그대로이다
  - `ENT-PUB-1.4` 반환값의 `updated_at`·`published_updated_at`은 새 발행본 행의 `updated_at`과 같다
  - `ENT-PUB-1.5` 작업본 `version`은 발행 전과 같다.
  - `ENT-PUB-1.6` 발행본 `version`은 새 유효한 버전이다.

</details>

<details>
<summary><strong><code>ENT-PUB-2</code></strong> 이미 발행된 글을 다시 발행하면 기존 발행 시각을 유지한다</summary>

- **전제**: 발행된 글의 작업본 `slug`와 필드 값을 다른 값으로 바꾼 상태이다
- **행동**: 해당 글의 `id`, 명시한 `locale`, 검토한 `expected_version`과 `expected_published_version`로 `entries.publish`를 실행한다
- **결과**:
  - `ENT-PUB-2.1` 반환값의 `slug`와 `fields`가 새 작업본과 같고 `published_at`이 기존 발행 시각과 같다
  - `ENT-PUB-2.2` `<collection>_data` 테이블에서 `status = 'published'` 행의 `slug`와 필드 값이 갱신되고 `published_at`은 원래 그대로이다

</details>

<details>
<summary><strong><code>ENT-PUB-14</code></strong> 발행 뒤 고친 글을 다시 발행하면 바뀜 상태가 발행됨으로 돌아오고 생성 시각을 유지한다</summary>

- **전제**: 발행된 글의 작업본을 수정해 해당 언어 상태가 `"changed"`인 활성 글이 하나 있다
- **행동**: 해당 글의 `id`, 명시한 `locale`, 검토한 `expected_version`과 `expected_published_version`로 `entries.publish`를 실행한다
- **결과**:
  - `ENT-PUB-14.1` 반환값의 `locales[locale]`이 `"published"`이고 `created_at`이 작업본의 `created_at`과 같다
  - `ENT-PUB-14.2` 작업본을 다시 조회(`draft: true`)해도 `locales[locale]`이 `"published"`이다
  - `ENT-PUB-14.3` 작업본 버전은 재발행 전 그대로이며 발행본 버전은 새 값이다.

</details>

<details>
<summary><strong><code>ENT-PUB-3</code></strong> 발행 시각을 지정해 발행하면 그 시각으로 저장한다</summary>

- **전제**: 이미 발행된 활성 글이 하나 있다
- **행동**: 해당 글의 `id`, 명시한 `locale`, 검토한 `expected_version`·`expected_published_version`와 기존과 다른 타임존 포함 ISO 8601 `published_at`으로 `entries.publish`를 실행한다
- **결과**:
  - `ENT-PUB-3.1` 반환값의 `published_at`이 전달한 시각과 같다
  - `ENT-PUB-3.2` `<collection>_data` 테이블에서 `status = 'published'` 행의 `published_at`이 전달한 시각과 같다
  - `ENT-PUB-3.3` 기존 작업본의 버전과 수정 시각이 그대로이다.
  - `ENT-PUB-3.4` 발행본 `version`이 기존 발행본과 다르다.

</details>

<details>
<summary><strong><code>ENT-PUB-9</code></strong> 비원문 언어를 지정해 발행하면 그 언어의 발행본만 만들고 원문 언어는 건드리지 않는다</summary>

- **전제**: 원문 언어(`ko`)와 비원문 언어(`en`) 작업본이 모두 있고 둘 다 미발행 상태인 활성 글이 하나 있다
- **행동**: 해당 글의 `id`, `locale: "en"`, 영어 작업본·발행본을 검토한 `expected_version`·`expected_published_version`로 `entries.publish`를 실행한다
- **결과**:
  - `ENT-PUB-9.1` 반환값의 `locale`이 `"en"`, `source_locale`이 `"ko"`이며 `slug`와 `fields`가 `"en"` 작업본과 같다
  - `ENT-PUB-9.2` `<collection>_data` 테이블에 해당 글의 `"en"` `status = 'published'` 행 하나만 생긴다

</details>

<details>
<summary><strong><code>ENT-PUB-11</code></strong> 참조 필드나 본문이 가리키던 대상이 휴지통에 들어가 있으면 필수 여부와 관계없이 발행할 수 없다</summary>

- **전제**: 유효한 `slug`와 필수값이 모두 채워진 미발행 글의 참조 필드나 `body` 블록이 가리키던 대상이 휴지통으로 이동했다(`trashed_at` 설정)
- **행동**: 해당 글의 `id`, 명시한 `locale`, 현재 작업본·발행본과 일치하는 `expected_version`·`expected_published_version`로 `entries.publish`를 실행한다
- **결과**:
  - `ENT-PUB-11.1` 필드의 필수 여부와 관계없이 `BAD_REQUEST` 오류를 던진다
  - `ENT-PUB-11.2` `<collection>_data` 테이블에 `status = 'published'` 행이 없다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ENT-PUB-4</code></strong> 슬러그가 비어 있으면 글을 발행할 수 없다</summary>

- **전제**: `slug`가 `null`인 미발행 활성 글이 하나 있다
- **행동**: 해당 글의 `id`, 명시한 `locale`, 현재 작업본·발행본과 일치하는 `expected_version`·`expected_published_version`로 `entries.publish`를 실행한다
- **결과**:
  - `ENT-PUB-4.1` `BAD_REQUEST` 오류를 던진다
  - `ENT-PUB-4.2` `<collection>_data` 테이블에 `status = 'published'` 행이 없다

</details>

<details>
<summary><strong><code>ENT-PUB-5</code></strong> 필수 필드가 비어 있으면 글을 발행할 수 없다</summary>

- **전제**: 유효한 `slug`는 있지만 필수(`required: true`) 필드가 비어 있는(생략, 빈 문자열, 빈 배열) 미발행 글이 있다
- **행동**: 해당 글의 `id`, 명시한 `locale`, 현재 작업본·발행본과 일치하는 `expected_version`·`expected_published_version`로 `entries.publish`를 실행한다
- **결과**:
  - `ENT-PUB-5.1` `BAD_REQUEST` 오류를 던진다
  - `ENT-PUB-5.2` `<collection>_data` 테이블에 `status = 'published'` 행이 없다

</details>

<details>
<summary><strong><code>ENT-PUB-6</code></strong> 선택한 조건부 분기의 필수 하위 필드가 비어 있으면 글을 발행할 수 없다</summary>

- **전제**: 두 분기를 가진 `conditional` 필드의 첫 번째 분기에 필수(`required: true`) 하위 필드가 있고, 첫 번째 분기를 선택했지만 그 하위 필드를 비워 둔 미발행 글이 하나 있다
- **행동**: 해당 글의 `id`, 명시한 `locale`, 현재 작업본·발행본과 일치하는 `expected_version`·`expected_published_version`로 `entries.publish`를 실행한다
- **결과**:
  - `ENT-PUB-6.1` `BAD_REQUEST` 오류를 던진다
  - `ENT-PUB-6.2` `<collection>_data` 테이블에 `status = 'published'` 행이 없다

</details>

<details>
<summary><strong><code>ENT-PUB-7</code></strong> 같은 슬러그로 이미 발행된 다른 활성 글이 있으면 발행할 수 없다</summary>

- **전제**: 같은 `collection`과 `locale`에, 첫 번째 글은 옛 `slug`로 발행된 뒤 작업본 `slug`를 바꿨고 두 번째 미발행 글의 작업본 `slug`가 그 옛 `slug`와 같다
- **행동**: 두 번째 글의 `id`, 명시한 `locale`, 두 번째 글과 일치하는 `expected_version`·`expected_published_version`로 `entries.publish`를 실행한다
- **결과**:
  - `ENT-PUB-7.1` `CONFLICT` 오류를 던진다
  - `ENT-PUB-7.2` `<collection>_data` 테이블에 첫 번째 글의 `status = 'published'` 행만 그대로 남아 있다

</details>

<details>
<summary><strong><code>ENT-PUB-8</code></strong> 휴지통에 있는 글은 발행할 수 없다</summary>

- **전제**: 휴지통에 들어가 있는(`trashed_at` 설정) 미발행 글이 하나 있고 휴지통 이동 전에 작업본을 조회했다
- **행동**: 휴지통 이동 전에 읽은 해당 글의 `id`, 명시한 `locale`, 당시의 `expected_version`·`expected_published_version`로 `entries.publish`를 실행한다
- **결과**:
  - `ENT-PUB-8.1` `NOT_FOUND` 오류를 던진다
  - `ENT-PUB-8.2` `<collection>_data` 테이블에 `status = 'published'` 행이 없다

</details>

<details>
<summary><strong><code>ENT-PUB-10</code></strong> 글에 없는 언어를 지정하면 발행할 수 없다</summary>

- **전제**: 원문 언어(`ko`)만 있는 미발행 활성 글이 하나 있다
- **행동**: 해당 글의 `id`와 `locale: "en"`, 존재하는 한국어 사본의 형식이 유효한 `expected_version`·`expected_published_version`로 `entries.publish`를 실행한다
- **결과**:
  - `ENT-PUB-10.1` `NOT_FOUND` 오류를 던진다
  - `ENT-PUB-10.2` `<collection>_data` 테이블에 `status = 'published'` 행이 없다

</details>

<details>
<summary><strong><code>ENT-PUB-13</code></strong> 조건부 필드에 스키마에서 사라진 분기가 저장되어 있으면 발행할 수 없다</summary>

- **전제**: `conditional` 필드의 분기를 선택해 저장한 미발행 글이 있고, 그 뒤 스키마에서 그 분기가 제거되었다
- **행동**: 해당 글의 `id`, 명시한 `locale`, 현재 작업본·발행본과 일치하는 `expected_version`·`expected_published_version`로 `entries.publish`를 실행한다
- **결과**:
  - `ENT-PUB-13.1` `BAD_REQUEST` 오류를 던진다
  - `ENT-PUB-13.2` `<collection>_data` 테이블에 `status = 'published'` 행이 없다

</details>

<details>
<summary><strong><code>ENT-PUB-15</code></strong> 검토한 초안이나 발행본이 바뀌면 지금 보려던 글을 발행할 수 없다</summary>

- **전제**: 발행 가능한 활성 글의 작업본과 발행본을 한 번 조회했다. 그 뒤 현재 DB와 어긋나는 버전 입력 경계별로 ① 작업본 내용만 변경 ② 작업본은 그대로이고 이미 저장됐던 변경본만 발행 ③ 발행일만 변경 ④ 미발행에서 발행됨 또는 발행됨에서 미발행으로 변경된 상태를 준비한다. 각 경계에서 나머지 현재 DB 값은 그대로 두고 비교 대상 입력만 검사한다.
- **행동**: 해당 글의 `id`, 명시한 `locale`, 변경 전 조회해 둔 `expected_version`·`expected_published_version`로 `entries.publish`를 실행한다.
- **결과**:
  - `ENT-PUB-15.1` 모든 경계에서 `CONFLICT` 오류를 던진다.
  - `ENT-PUB-15.2` 발행 요청 직전의 해당 언어 작업본 행과 다건 연결 행이 그대로이다.
  - `ENT-PUB-15.3` 발행 요청 직전의 해당 언어 발행본 행(없다면 없음)과 다건 연결 행이 그대로이다.
  - `ENT-PUB-15.4` 해당 글의 `media_uses` 행이 그대로이다.
  - `ENT-PUB-15.5` 거절된 `entries.publish` 성공 이벤트가 발행되지 않는다.

</details>

<details>
<summary><strong><code>ENT-PUB-16</code></strong> 검토한 초안과 발행본의 정보를 빠뜨린 발행 요청은 실행하지 않는다</summary>

- **전제**: 유효한 슬러그와 필수값을 갖춘 미발행 활성 글 하나가 있고, 정상 발행이라면 그 글의 실제 작업본 버전과 `expected_published_version: null`이 들어갈 수 있다.
- **행동**: `entries.publish`의 `locale` 누락·빈 문자열·문자열 아닌 값, `expected_version` 누락·잘못된 버전 형식, `expected_published_version` 누락·잘못된 버전 형식(객체 포함), 옛 보호 키 `expected_updated_at` 또는 `expected_published`를 새 보호 키 없이 또는 함께 주는 경우를 각각 실행한다.
- **결과**:
  - `ENT-PUB-16.1` 각 호출이 `BAD_REQUEST` 오류를 던진다.
  - `ENT-PUB-16.2` 해당 언어 작업본·연결 행이 호출 전과 같다.
  - `ENT-PUB-16.3` 발행본 행과 발행본 연결 행이 생기지 않는다.

</details>

<details>
<summary><strong><code>ENT-PUB-17</code></strong> 다른 편집기의 수정이 먼저 저장되면 예전 검토본으로 발행하지 못한다</summary>

- **전제**: 편집자가 자기 저장을 끝내 반환된 작업본 버전과 확인해 둔 발행본 버전을 확보했다. 다른 편집기가 같은 글·언어를 수정해 저장하는 트랜잭션이 커밋 전에 대기하도록 준비했다.
- **행동**: 편집자의 두 검토 버전으로 `entries.publish`를 시작하고, 다른 편집기의 수정이 먼저 커밋되도록 두 호출을 겹쳐 실행한다.
- **결과**:
  - `ENT-PUB-17.1` 다른 편집기의 저장만 성공하고 발행 호출이 `CONFLICT`를 던진다.
  - `ENT-PUB-17.2` 작업본 행은 다른 편집기의 저장 내용과 같다.
  - `ENT-PUB-17.3` 발행본 행(없다면 없음)과 연결 행은 발행 요청 전 그대로이다.

</details>

<details>
<summary><strong><code>ENT-PUB-18</code></strong> 미발행 글을 두 곳에서 동시에 처음 발행하면 한 곳의 발행만 반영된다</summary>

- **전제**: 발행 가능한 미발행 글 한 편을 두 편집기가 조회해 같은 `expected_version`과 `expected_published_version: null`을 확보했다.
- **행동**: 별도 DB 연결에서 같은 `id`·`locale`·검토 버전으로 `entries.publish` 두 건을 동시에 실행한다.
- **결과**:
  - `ENT-PUB-18.1` 한 건만 성공하고 나머지는 `CONFLICT` 오류를 던진다.
  - `ENT-PUB-18.2` 해당 언어 발행본 행 하나가 성공한 호출의 값으로 생긴다.
  - `ENT-PUB-18.3` 해당 언어 작업본 행은 원래 그대로이다.

</details>

<details>
<summary><strong><code>ENT-PUB-19</code></strong> 같은 내용·발행일의 재발행은 사본 버전을 바꾸지 않는다</summary>

- **전제**: 작업본과 발행본의 내용이 같고 실제 발행본 버전과 발행일을 알고 있다.
- **행동**: 현재의 두 사본 버전으로 같은 발행일을 지정해 다시 발행한다.
- **결과**:
  - `ENT-PUB-19.1` 재발행이 성공한다.
  - `ENT-PUB-19.2` 작업본 버전은 그대로이다.
  - `ENT-PUB-19.3` 발행본 버전은 그대로이다.
  - `ENT-PUB-19.4` 두 사본의 수정 시각과 발행일은 그대로이다.

</details>

## 5. 발행 취소 (`unpublish`)

### 핵심 요구사항

<details>
<summary><strong><code>ENT-UNPUB-1</code></strong> 발행을 취소하면 발행본만 지우고 작업본과 미디어 사용처는 남긴다</summary>

- **전제**: 미디어를 참조해 `media_uses` 행과 발행본 행이 있는 활성 글이 하나 있다
- **행동**: 해당 글의 `id`, 명시한 `locale`, 검토한 `expected_version`·`expected_published_version`로 `entries.unpublish`를 실행한다
- **결과**:
  - `ENT-UNPUB-1.1` 반환값의 `slug`와 `fields`가 작업본과 같고 `published_at`과 `published_updated_at`이 `null`이다
  - `ENT-UNPUB-1.2` `<collection>_data` 테이블에 `status = 'published'` 행이 없다
  - `ENT-UNPUB-1.3` `<collection>_data` 테이블의 `status = 'draft'` 작업본 행이 원래 그대로이다
  - `ENT-UNPUB-1.4` `media_uses`의 해당 글 참조가 원래 그대로이다
  - `ENT-UNPUB-1.5` 작업본 `version`은 취소 전 그대로이다.
  - `ENT-UNPUB-1.6` `published_version`은 `null`이다.

</details>

<details>
<summary><strong><code>ENT-UNPUB-4</code></strong> 비원문 언어를 지정해 발행을 취소하면 그 언어의 발행본만 지우고 다른 언어 발행본은 유지한다</summary>

- **전제**: 원문 언어(`ko`)와 비원문 언어(`en`)가 모두 발행된 활성 글이 하나 있다
- **행동**: 해당 글의 `id`, `locale: "en"`, 영어 작업본·발행본을 검토한 `expected_version`·`expected_published_version`로 `entries.unpublish`를 실행한다
- **결과**:
  - `ENT-UNPUB-4.1` 반환값의 `locale`이 `"en"`, `published_at`이 `null`이다
  - `ENT-UNPUB-4.2` `<collection>_data` 테이블에 `"ko"`의 `status = 'published'` 행만 그대로 남아 있다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ENT-UNPUB-2</code></strong> 이미 미발행 상태인 글도 오류 없이 발행 취소된다</summary>

- **전제**: `status = 'published'` 행이 없는 활성 글이 하나 있다
- **행동**: 해당 글의 `id`, 명시한 `locale`, 현재 작업본의 `expected_version`, `expected_published_version: null`로 `entries.unpublish`를 실행한다
- **결과**:
  - `ENT-UNPUB-2.1` 반환값의 `id`, `slug`, `fields`가 작업본과 같고 `published_at`과 `published_updated_at`이 `null`이다
  - `ENT-UNPUB-2.2` 작업본 `version`은 취소 전 그대로이다.
  - `ENT-UNPUB-2.3` `published_version`은 `null`이다.

</details>

<details>
<summary><strong><code>ENT-UNPUB-3</code></strong> 휴지통에 있는 글은 발행을 취소할 수 없다</summary>

- **전제**: 발행본 행이 있고 휴지통에 들어가 있는(`trashed_at` 설정) 글이 하나 있고 휴지통 이동 전에 작업본·발행본을 조회했다
- **행동**: 휴지통 이동 전에 읽은 해당 글의 `id`, 명시한 `locale`, 당시의 `expected_version`·`expected_published_version`로 `entries.unpublish`를 실행한다
- **결과**:
  - `ENT-UNPUB-3.1` `NOT_FOUND` 오류를 던진다
  - `ENT-UNPUB-3.2` `<collection>_data` 테이블의 `status = 'published'` 행이 원래 그대로이다

</details>

<details>
<summary><strong><code>ENT-UNPUB-5</code></strong> 글에 없는 언어를 지정하면 발행을 취소할 수 없다</summary>

- **전제**: 원문 언어(`ko`)만 발행된 활성 글이 하나 있다
- **행동**: 해당 글의 `id`, `locale: "en"`, 존재하는 한국어 사본의 형식이 유효한 `expected_version`·`expected_published_version`로 `entries.unpublish`를 실행한다
- **결과**:
  - `ENT-UNPUB-5.1` `NOT_FOUND` 오류를 던진다
  - `ENT-UNPUB-5.2` `<collection>_data` 테이블에 `"ko"`의 `status = 'published'` 행이 그대로 남아 있다

</details>

<details>
<summary><strong><code>ENT-UNPUB-6</code></strong> 검토한 작업본이나 발행본이 바뀌면 보아 두었던 글의 발행을 취소하지 못한다</summary>

- **전제**: 한 글의 해당 언어를 조회했다. 그 뒤 실제 DB와 어긋나는 버전 입력 경계별로 ① 작업본 내용만 변경 ② 작업본은 그대로이고 이미 저장됐던 변경본이 발행되어 공개 내용 변경 ③ 공개 발행일만 변경 ④ 발행본 존재 여부가 바뀐 상태를 준비한다.
- **행동**: 해당 글의 `id`, 명시한 `locale`, 변경 전 조회해 둔 `expected_version`·`expected_published_version`로 `entries.unpublish`를 실행한다.
- **결과**:
  - `ENT-UNPUB-6.1` 모든 경계에서 `CONFLICT` 오류를 던진다.
  - `ENT-UNPUB-6.2` 취소 요청 직전의 해당 언어 작업본 행과 다건 연결 행이 그대로이다.
  - `ENT-UNPUB-6.3` 취소 요청 직전의 해당 언어 발행본 행(없다면 없음)과 다건 연결 행이 그대로이다.
  - `ENT-UNPUB-6.4` 해당 글의 `media_uses` 행이 그대로이다.
  - `ENT-UNPUB-6.5` 거절된 `entries.unpublish` 성공 이벤트가 발행되지 않는다.

</details>

<details>
<summary><strong><code>ENT-UNPUB-7</code></strong> 검토한 초안과 발행본의 정보를 빠뜨린 취소 요청은 실행하지 않는다</summary>

- **전제**: 발행된 활성 글 하나가 있다.
- **행동**: `entries.unpublish`의 `locale` 누락·빈 문자열·문자열 아닌 값, `expected_version` 누락·잘못된 버전 형식, `expected_published_version` 누락·잘못된 버전 형식(객체 포함), 옛 보호 키 `expected_updated_at` 또는 `expected_published`를 새 보호 키 없이 또는 함께 주는 경우를 각각 실행한다.
- **결과**:
  - `ENT-UNPUB-7.1` 각 호출이 `BAD_REQUEST` 오류를 던진다.
  - `ENT-UNPUB-7.2` 해당 언어 작업본의 행과 연결 행이 그대로이다.
  - `ENT-UNPUB-7.3` 해당 언어 발행본의 행과 연결 행이 그대로이다.

</details>

<details>
<summary><strong><code>ENT-UNPUB-8</code></strong> 취소를 준비하는 동안 다른 편집기가 새로운 공개본을 발행하면 그 새 공개본을 내리지 않는다</summary>

- **전제**: 발행본과 작업본이 서로 다른 활성 글이 있고 취소하려는 편집기가 두 버전을 조회했다. 다른 편집기가 이미 저장된 작업본을 발행하는 트랜잭션이 커밋 전에 대기하도록 준비했다. 작업본 수정 시각은 바뀌지 않는다.
- **행동**: 처음 조회한 두 버전으로 `entries.unpublish`를 시작하고, 다른 편집기의 발행이 먼저 커밋되도록 두 호출을 겹쳐 실행한다.
- **결과**:
  - `ENT-UNPUB-8.1` 다른 편집기의 발행만 성공하고 취소 호출은 `CONFLICT` 오류를 던진다.
  - `ENT-UNPUB-8.2` 작업본 행은 원래 그대로이다.
  - `ENT-UNPUB-8.3` 새로 발행된 해당 언어 발행본 행과 연결 행이 그 발행 결과 그대로 남는다.

</details>

<details>
<summary><strong><code>ENT-UNPUB-9</code></strong> 동일한 발행 상태를 검토한 두 곳이 동시에 취소하면 한 취소만 반영된다</summary>

- **전제**: 발행된 글 한 편을 두 편집기가 조회해 같은 작업본·발행본 버전을 확보했다.
- **행동**: 별도 DB 연결에서 같은 `id`·`locale`·검토 버전으로 `entries.unpublish` 두 건을 동시에 실행한다.
- **결과**:
  - `ENT-UNPUB-9.1` 한 건만 성공하고 나머지는 `CONFLICT` 오류를 던진다.
  - `ENT-UNPUB-9.2` 해당 언어의 발행본 행이 없다.
  - `ENT-UNPUB-9.3` 해당 언어 작업본 행은원래 그대로이다.

</details>

## 6. 복제 (`duplicate`)

### 핵심 요구사항

<details>
<summary><strong><code>ENT-DUP-1</code></strong> 글의 원문 언어 작업본과 미디어 사용처를 새 슬러그의 미발행 글로 복제하고 번역 언어는 복제하지 않는다</summary>

- **전제**: 폴더에 속하고 원문 언어(`ko`)가 첫 번째 미디어를 참조하며 발행본과 비원문 언어(`en`, 두 번째 미디어 참조)가 있는 활성 글이 하나 있다
- **행동**: 해당 글의 `id`와 새 `slug`로 `entries.duplicate`를 실행한다
- **결과**:
  - `ENT-DUP-1.1` 반환값의 `id`가 원본과 다른 UUID이고 `collection`, `locale`, `source_locale`, `folder_id`, `fields`는 원본 원문 언어 작업본과 같으며 `slug`는 새 `slug`, `published_at`은 `null`이다
  - `ENT-DUP-1.2` `<collection>` 테이블에 새 글 행이 하나 추가되고 `<collection>_data` 테이블에 새 글의 `"ko"` `status = 'draft'` 행만 `translation_seen`이 `{}`인 상태로 하나 추가된다
  - `ENT-DUP-1.3` 원본 글의 `<collection>` 행과 `"ko"`·`"en"`의 `<collection>_data` 행들은 원래 그대로이다
  - `ENT-DUP-1.4` `<collection>_data` 테이블에 새 글의 `status = 'published'` 행은 생기지 않는다
  - `ENT-DUP-1.5` `media_uses`에 새 글의 참조가 첫 번째 미디어의 경로만 생긴다
  - `ENT-DUP-1.6` 복제 글의 작업본 버전은 원본과 다르다.
  - `ENT-DUP-1.7` 복제 글의 `published_version`은 `null`이다.

</details>

<details>
<summary><strong><code>ENT-DUP-2</code></strong> 슬러그를 생략하고 복제하면 겹치지 않는 `-copy` 슬러그를 붙이고 원본 슬러그가 비어 있으면 비워 둔다</summary>

- **전제**: 같은 `collection`과 `locale`에 `slug`가 `"hello"`, `"hello-copy"`, `"hello-copy-2"`인 활성 글 셋과 `slug`가 `null`인 활성 글 하나가 있다
- **행동**: `"hello"` 글의 `id`와 `slug`가 `null`인 글의 `id`만으로 각각 `entries.duplicate`를 실행한다
- **결과**:
  - `ENT-DUP-2.1` 첫 번째 복제 반환값의 `slug`가 `"hello-copy-3"`이고 `<collection>_data` 테이블에 `slug`가 `"hello-copy-3"`인 새 작업본 행이 생긴다
  - `ENT-DUP-2.2` 두 번째 복제 반환값의 `slug`가 `null`이다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ENT-DUP-4</code></strong> 슬러그 형식이 맞지 않으면 글을 복제할 수 없다</summary>

- **전제**: 활성 글이 하나 있다
- **행동**: 해당 글의 `id`와 공백이 포함된 `slug`로 `entries.duplicate`를 실행한다
- **결과**:
  - `ENT-DUP-4.1` `BAD_REQUEST` 오류를 던진다
  - `ENT-DUP-4.2` `<collection>` 테이블의 행은 원래 하나 그대로이다

</details>

<details>
<summary><strong><code>ENT-DUP-5</code></strong> 이미 쓰이고 있는 슬러그로는 글을 복제할 수 없다</summary>

- **전제**: 슬러그가 있는 활성 글이 하나 있다
- **행동**: 해당 글의 `id`와 그 글과 같은 `slug`로 `entries.duplicate`를 실행한다
- **결과**:
  - `ENT-DUP-5.1` `CONFLICT` 오류를 던진다
  - `ENT-DUP-5.2` `<collection>` 테이블의 행은 원래 하나 그대로이다

</details>

<details>
<summary><strong><code>ENT-DUP-6</code></strong> 휴지통에 있는 글은 복제할 수 없다</summary>

- **전제**: 휴지통에 들어가 있는(`trashed_at` 설정) 글이 하나 있다
- **행동**: 해당 글의 `id`로 `entries.duplicate`를 실행한다
- **결과**:
  - `ENT-DUP-6.1` `NOT_FOUND` 오류를 던진다
  - `ENT-DUP-6.2` `<collection>` 테이블의 행은 원래 하나 그대로이다

</details>

<details>
<summary><strong><code>ENT-DUP-7</code></strong> 원문 작업본의 필드나 본문이 휴지통에 있는 대상을 참조하고 있으면 복제할 수 없다</summary>

- **전제**: 원문 언어 작업본의 `media`·`relation` 필드 또는 `body` 블록이 활성 대상을 가리키도록 저장된 활성 글이 있고, 그 대상이 휴지통으로 이동했다(`trashed_at` 설정)
- **행동**: 해당 글의 `id`로 `entries.duplicate`를 실행한다
- **결과**:
  - `ENT-DUP-7.1` `BAD_REQUEST` 오류를 던진다
  - `ENT-DUP-7.2` `<collection>` 테이블에 복제본 행이 추가되지 않는다

</details>

<details>
<summary><strong><code>ENT-DUP-8</code></strong> 같은 글을 슬러그 없이 동시에 두 번 복제하면 서로 다른 번호의 슬러그를 배정받는다</summary>

- **전제**: 원문 작업본 `slug`가 `"hello"`인 활성 글 하나가 있다
- **행동**: `slug`를 생략해 같은 글의 `entries.duplicate` 두 건을 동시에 실행한다
- **결과**:
  - `ENT-DUP-8.1` 두 호출 모두 오류 없이 끝난다
  - `ENT-DUP-8.2` 생성된 두 복제 글의 작업본 `slug`가 `"hello-copy"`와 `"hello-copy-2"`이다

</details>

## 7. 참조 교체 (`replaceReferences`)

### 핵심 요구사항

<details>
<summary><strong><code>ENT-REF-1</code></strong> 다른 글들이 가리키던 대상을 작업본과 발행본 모두 새 대상으로 바꾸고 옛 글은 그대로 둔다</summary>

- **전제**: 같은 컬렉션에 활성 글 둘(옛 글, 새 글)이 있다. 다른 컬렉션의 발행된 글 하나가 작업본과 발행본 모두에서 옛 글을 가리키고 있고, 작업본과 발행본의 다른 필드는 서로 다르다
- **행동**: 옛 글을 `from_id`, 새 글을 `into_id`로 넣어 `entries.replaceReferences`를 실행한다
- **결과**:
  - `ENT-REF-1.1` 반환값의 `from_id`가 옛 글, `into_id`가 새 글이고 `updated_ids`가 그 글의 `id` 하나뿐이다
  - `ENT-REF-1.2` 그 글의 작업본(`status = 'draft'`)과 발행본(`status = 'published'`) 모두 참조가 새 글로 바뀐다
  - `ENT-REF-1.3` 발행본의 나머지 필드, `slug`, `published_at`은 작업본으로 덮이지 않고 원래 그대로이다
  - `ENT-REF-1.4` 옛 글의 `trashed_at`은 `null` 그대로이다

</details>

<details>
<summary><strong><code>ENT-REF-2</code></strong> 여러 개를 고르는 관계 필드에 바꿀 대상이 이미 들어 있으면 먼저 등장한 위치 하나만 남긴다</summary>

- **전제**: 같은 컬렉션에 활성 글 셋(옛 글, 다른 글, 새 글)이 있고, 다른 컬렉션의 글 하나가 `many: true` 관계 필드에 `[옛 글, 다른 글, 새 글]`을 가지고 있다
- **행동**: 옛 글을 `from_id`, 새 글을 `into_id`로 넣어 `entries.replaceReferences`를 실행한다
- **결과**:
  - `ENT-REF-2.1` 반환값의 `updated_ids`가 그 글의 `id` 하나뿐이다
  - `ENT-REF-2.2` 그 글의 관계 필드가 `[새 글, 다른 글]`로 바뀐다

</details>

<details>
<summary><strong><code>ENT-REF-3</code></strong> 조건부 필드 안에 들어 있는 관계 참조도 함께 바꾼다</summary>

- **전제**: 같은 컬렉션에 활성 글 둘(옛 글, 새 글)이 있고, 다른 컬렉션의 글 하나가 `conditional` 필드 안 관계 필드로 옛 글을 가리킨다
- **행동**: 옛 글을 `from_id`, 새 글을 `into_id`로 넣어 `entries.replaceReferences`를 실행한다
- **결과**:
  - `ENT-REF-3.1` 반환값의 `updated_ids`가 그 글의 `id` 하나뿐이다
  - `ENT-REF-3.2` 그 글의 `conditional` 안 관계 필드가 새 글로 바뀐다

</details>

<details>
<summary><strong><code>ENT-REF-4</code></strong> 휴지통에 있는 다른 글이 가리키던 참조도 함께 바꾼다</summary>

- **전제**: 같은 컬렉션에 활성 글 둘(옛 글, 새 글)이 있고, 휴지통에 들어가 있는(`trashed_at` 설정) 다른 컬렉션의 글 하나가 옛 글을 가리킨다
- **행동**: 옛 글을 `from_id`, 새 글을 `into_id`로 넣어 `entries.replaceReferences`를 실행한다
- **결과**:
  - `ENT-REF-4.1` 반환값의 `updated_ids`가 그 휴지통 글의 `id` 하나뿐이다
  - `ENT-REF-4.2` 그 휴지통 글의 참조가 새 글로 바뀐다

</details>

<details>
<summary><strong><code>ENT-REF-5</code></strong> 옛 글이 이미 휴지통에 있어도 다른 글의 참조를 새 글로 바꿀 수 있다</summary>

- **전제**: 같은 컬렉션에 휴지통에 들어가 있는 글(옛 글)과 활성 글(새 글)이 있고, 다른 컬렉션의 글 하나가 옛 글을 가리킨다
- **행동**: 옛 글을 `from_id`, 새 글을 `into_id`로 넣어 `entries.replaceReferences`를 실행한다
- **결과**:
  - `ENT-REF-5.1` 반환값의 `updated_ids`가 참조하던 글의 `id` 하나뿐이다
  - `ENT-REF-5.2` 참조하던 글의 참조가 새 글로 바뀐다

</details>

<details>
<summary><strong><code>ENT-REF-9</code></strong> 여러 언어가 있는 글의 참조를 바꾸면 모든 언어의 작업본과 발행본을 고치고 글 ID는 한 번만 돌려준다</summary>

- **전제**: 같은 컬렉션에 활성 글 둘(옛 글, 새 글)이 있고, 다른 컬렉션의 글 하나가 원문 언어(`ko`)와 비원문 언어(`en`) 모두에서 작업본과 발행본에 옛 글을 가리키고 있다
- **행동**: 옛 글을 `from_id`, 새 글을 `into_id`로 넣어 `entries.replaceReferences`를 실행한다
- **결과**:
  - `ENT-REF-9.1` 반환값의 `updated_ids`가 그 글의 `id` 하나뿐이다
  - `ENT-REF-9.2` `<collection>_data` 테이블의 `"ko"`와 `"en"` 작업본(`status = 'draft'`) 행 모두 참조가 새 글로 바뀐다
  - `ENT-REF-9.3` `<collection>_data` 테이블의 `"ko"`와 `"en"` 발행본(`status = 'published'`) 행 모두 참조가 새 글로 바뀐다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ENT-REF-6</code></strong> 글의 참조를 자기 자신으로 바꿀 수는 없다</summary>

- **전제**: 활성 글이 하나 있다
- **행동**: 같은 `id`를 `from_id`와 `into_id` 모두에 넣어 `entries.replaceReferences`를 실행한다
- **결과**:
  - `ENT-REF-6.1` `BAD_REQUEST` 오류를 던진다

</details>

<details>
<summary><strong><code>ENT-REF-7</code></strong> 서로 다른 컬렉션의 글끼리는 참조를 바꿀 수 없다</summary>

- **전제**: 서로 다른 두 컬렉션에 활성 글 둘(옛 글, 새 글)이 하나씩 있다
- **행동**: 옛 글을 `from_id`, 새 글을 `into_id`로 넣어 `entries.replaceReferences`를 실행한다
- **결과**:
  - `ENT-REF-7.1` `BAD_REQUEST` 오류를 던진다

</details>

<details>
<summary><strong><code>ENT-REF-8</code></strong> 바꿀 새 글이 휴지통에 있으면 아무 참조도 바꾸지 않고 거절한다</summary>

- **전제**: 같은 컬렉션에 활성 글(옛 글)과 휴지통에 들어가 있는 글(새 글)이 있고, 다른 컬렉션의 글 하나가 옛 글을 가리킨다
- **행동**: 옛 글을 `from_id`, 새 글을 `into_id`로 넣어 `entries.replaceReferences`를 실행한다
- **결과**:
  - `ENT-REF-8.1` `NOT_FOUND` 오류를 던진다
  - `ENT-REF-8.2` 참조하던 글의 참조 값이 원래 그대로이다

</details>

<details>
<summary><strong><code>ENT-REF-10</code></strong> 존재하지 않는 글 ID로는 참조를 바꿀 수 없다</summary>

- **전제**: 활성 글이 하나 있다
- **행동**: 존재하지 않는 UUID를 `from_id` 또는 `into_id`로 넣어 `entries.replaceReferences`를 실행한다
- **결과**:
  - `ENT-REF-10.1` 두 경우 모두 `NOT_FOUND` 오류를 던진다

</details>

<details>
<summary><strong><code>ENT-REF-12</code></strong> 교체할 참조를 확인한 뒤 교체가 적용되기 전에 추가된 참조도 함께 바뀐다</summary>

- **전제**: `authors` 컬렉션에 활성 글 둘(옛 작성자, 새 작성자)이 있고, `posts` 컬렉션의 글 하나가 다건 `relation` 필드를 비워 두고 있다
- **행동**: `entries.replaceReferences`(`from_id: 옛 작성자`, `into_id: 새 작성자`)가 옛 작성자를 가리키는 참조를 처음 확인한 뒤 교체를 적용하기 전에, `posts` 글의 다건 `relation`에 옛 작성자를 넣는 `entries.update`가 저장을 마친다
- **결과**:
  - `ENT-REF-12.1` 두 호출 모두 오류 없이 끝난다
  - `ENT-REF-12.2` `posts` 글의 최종 다건 `relation` 목록이 `[새 작성자]`이다

</details>

<details>
<summary><strong><code>ENT-REF-13</code></strong> 참조를 실제 교체한 사본만 버전과 날짜가 바뀌며 기존 미발행 수정 상태가 보존된다</summary>

- **전제**: 이전 발행됨 또는 바뀜 상태의 글과 미발행 글에 작업본만·발행본만·양쪽 또는 어느 쪽도 교체되지 않는 참조를 준비한다. 실제 양쪽 동기화된 정상 사본은 같은 참조를 가지며 비대칭 경계는 기존 상태를 재현하는 별도 데이터로 검증한다.
- **행동**: 각 독립 상황에서 `entries.replaceReferences`로 옛 참조를 새 대상으로 바꾸고 영향받은 이전 작업본·발행본 버전의 guarded 요청을 시도한다.
- **결과**:
  - `ENT-REF-13.1` 실제 교체된 사본의 버전이 증가한다.
  - `ENT-REF-13.2` 실제 교체된 사본의 수정 시각이 증가한다.
  - `ENT-REF-13.3` 참조가 교체되지 않은 사본의 버전과 수정 시각은 그대로이다.
  - `ENT-REF-13.4` 생성 시각과 발행일은 그대로이다.
  - `ENT-REF-13.5` 기존 발행됨은 작업본만 변한 경우 바뀜, 발행본만·양쪽·어느 쪽도 변하지 않은 경우 발행됨이다.
  - `ENT-REF-13.6` 기존 바뀜은 모든 경우 바뀜이고 미발행은 미발행이다.
  - `ENT-REF-13.7` 실제 변경된 사본에 해당하는 이전 검토 버전의 guarded 요청은 `CONFLICT`이다.

</details>

## 8. 언어 추가 (`addLocale`)

### 핵심 요구사항

<details>
<summary><strong><code>ENT-LOC-1</code></strong> 활성 글에 비원문 언어를 추가할 때 슬러그를 생략하면 원문 언어의 슬러그를 기본으로 복사한다</summary>

- **전제**: 스키마에 두 언어(`ko`, `en`)와 `required: true` 필드가 있는 컬렉션, 해당 컬렉션 `scope`의 활성 폴더가 있고, 그 폴더 안에 `slug`가 `"open-notice"`인 `ko` 원문 작업본만 가진 활성 글이 하나 있다
- **행동**: 해당 글의 `id`와 `locale: "en"`만으로 `entries.addLocale`을 실행한다
- **결과**:
  - `ENT-LOC-1.1` 반환값의 `id`가 해당 글 `id`, `locale`이 `"en"`, `source_locale`이 `"ko"`, `slug`가 `"open-notice"`, `fields`가 `{}`, `published_at`이 `null`이고 `collection`과 `folder_id`가 해당 글과 같다
  - `ENT-LOC-1.2` `<collection>_data` 테이블에 `(entry_id, "en", "draft")` 행이 추가되고 `slug`가 `"open-notice"`, `translation_seen`이 `{}`이다
  - `ENT-LOC-1.3` `<collection>_data` 테이블에 `(entry_id, "en", "published")` 행이 없다
  - `ENT-LOC-1.4` 새 번역의 버전은 원문과 다르다.
  - `ENT-LOC-1.5` 새 번역의 `published_version`은 `null`이다.

</details>

<details>
<summary><strong><code>ENT-LOC-2</code></strong> 필드나 본문을 담아 언어를 추가하면 글 전체 언어 기준으로 미디어 사용처를 갱신한다</summary>

- **전제**: 스키마에 `media` 필드가 있는 컬렉션과 두 언어(`ko`, `en`), 활성 미디어 둘이 있고, `ko` 작업본만 첫 번째 미디어를 참조하는 활성 글이 하나 있다
- **행동**: 두 번째 미디어를 참조하는 `fields`와 `locale: "en"`으로 `entries.addLocale`을 실행한다
- **결과**:
  - `ENT-LOC-2.1` 반환값의 `fields`가 입력과 같다
  - `ENT-LOC-2.2` `media_uses`에 해당 글(`source_kind: "entry"`, `source_id: id`)의 참조로 첫 번째 미디어와 두 번째 미디어가 모두 있다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ENT-LOC-3</code></strong> 스키마에 없는 언어 코드는 추가할 수 없다</summary>

- **전제**: 스키마에 `ko`, `en` 두 언어만 있고 `ko` 원문 작업본만 가진 활성 글이 하나 있다
- **행동**: 스키마에 없는 `locale`(`"ja"`)로 `entries.addLocale`을 실행한다
- **결과**:
  - `ENT-LOC-3.1` `BAD_REQUEST` 오류를 던진다
  - `ENT-LOC-3.2` `<collection>_data` 테이블에 `"ja"` 행이 생기지 않는다

</details>

<details>
<summary><strong><code>ENT-LOC-4</code></strong> 이미 있는 언어는 다시 추가할 수 없다</summary>

- **전제**: `ko` 원문과 `en` 작업본을 모두 가진 활성 글이 하나 있다
- **행동**: 그 글에 `locale: "en"`을 주어 `entries.addLocale`을 실행한다
- **결과**:
  - `ENT-LOC-4.1` `CONFLICT` 오류를 던진다
  - `ENT-LOC-4.2` 기존 `<collection>_data`의 `"en"` 작업본 행이 원래 그대로이다

</details>

<details>
<summary><strong><code>ENT-LOC-5</code></strong> 같은 컬렉션·언어의 다른 활성 글과 슬러그가 겹치면 언어를 추가할 수 없다</summary>

- **전제**: 같은 컬렉션에 활성 글 둘이 있고, 첫 번째 글에는 `en` 언어 작업본이 `"hello"` 슬러그로 있으며 두 번째 글에는 `ko` 원문 작업본만 있다
- **행동**: 두 번째 글의 `id`, `locale: "en"`, `slug: "hello"`로 `entries.addLocale`을 실행한다
- **결과**:
  - `ENT-LOC-5.1` `CONFLICT` 오류를 던진다
  - `ENT-LOC-5.2` 두 번째 글에 `"en"` 행이 생기지 않는다

</details>

<details>
<summary><strong><code>ENT-LOC-6</code></strong> 슬러그 형식이 맞지 않으면 언어를 추가할 수 없다</summary>

- **전제**: 스키마에 두 언어(`ko`, `en`)가 있고 `ko` 원문 작업본만 가진 활성 글이 하나 있다
- **행동**: 해당 글의 `id`, `locale: "en"`, 공백이 포함된 `slug`로 `entries.addLocale`을 실행한다
- **결과**:
  - `ENT-LOC-6.1` `BAD_REQUEST` 오류를 던진다
  - `ENT-LOC-6.2` `<collection>_data` 테이블에 `"en"` 행이 생기지 않는다

</details>

<details>
<summary><strong><code>ENT-LOC-7</code></strong> 필드의 타입이나 제약에 어긋난 값으로는 언어를 추가할 수 없다</summary>

- **전제**: 스키마에 `number` 필드가 있는 컬렉션과 두 언어(`ko`, `en`)가 있고, `ko` 원문 작업본만 가진 활성 글이 하나 있다
- **행동**: 해당 글의 `id`, `locale: "en"`, `number` 필드에 문자열을 담은 `fields`로 `entries.addLocale`을 실행한다
- **결과**:
  - `ENT-LOC-7.1` `BAD_REQUEST` 오류를 던진다
  - `ENT-LOC-7.2` `<collection>_data` 테이블에 `"en"` 행이 생기지 않는다

</details>

<details>
<summary><strong><code>ENT-LOC-8</code></strong> 휴지통에 있는 글에는 언어를 추가할 수 없다</summary>

- **전제**: 스키마에 두 언어(`ko`, `en`)가 있고 `ko` 원문 작업본만 가진 휴지통 글(`trashed_at` 설정)이 하나 있다
- **행동**: 휴지통 글의 `id`와 `locale: "en"`으로 `entries.addLocale`을 실행한다
- **결과**:
  - `ENT-LOC-8.1` `NOT_FOUND` 오류를 던진다
  - `ENT-LOC-8.2` 휴지통 글에 `"en"` 행이 생기지 않는다

</details>

<details>
<summary><strong><code>ENT-LOC-9</code></strong> 휴지통에 있는 대상을 참조해 언어를 추가할 수 없다</summary>

- **전제**: 스키마에 `media` 필드가 있는 컬렉션과 두 언어(`ko`, `en`)가 있고, `ko` 원문 작업본만 가진 활성 글과 휴지통에 들어가 있는(`trashed_at` 설정) 미디어가 하나 있다
- **행동**: 해당 글의 `id`, `locale: "en"`, 휴지통 미디어의 `id`를 `media` 필드에 담은 `fields`로 `entries.addLocale`을 실행한다
- **결과**:
  - `ENT-LOC-9.1` `BAD_REQUEST` 오류를 던진다
  - `ENT-LOC-9.2` `<collection>_data` 테이블에 `"en"` 행이 생기지 않는다

</details>

<details>
<summary><strong><code>ENT-LOC-10</code></strong> 한 글에 같은 번역 언어를 동시에 두 번 추가하면 한 건만 성공하고 나머지는 거절된다</summary>

- **전제**: `ko` 원문 작업본만 가진 활성 글 하나가 있다
- **행동**: 같은 글의 `id`와 `locale: "en"`으로 서로 다른 필드 값을 넣어 `entries.addLocale` 두 건을 동시에 실행한다
- **결과**:
  - `ENT-LOC-10.1` 한 건은 성공하고 나머지 한 건은 `CONFLICT` 오류를 던진다
  - `ENT-LOC-10.2` `<collection>_data` 테이블의 `"en"` 작업본 내용이 성공한 호출의 입력과 같다

</details>

## 9. 언어 삭제 (`removeLocale`)

### 핵심 요구사항

<details>
<summary><strong><code>ENT-RLOC-1</code></strong> 비원문 언어를 즉시 삭제하면 발행본도 함께 지워지고 남은 언어 기준으로 미디어 사용처를 갱신한다</summary>

- **전제**: 스키마에 `body: true`와 `many: true`인 `media` 필드가 있는 컬렉션과 두 언어(`ko`, `en`), 활성 미디어 셋이 있고, 활성 글 하나의 `ko` 작업본·발행본은 첫 번째 미디어를 필드로, 세 번째 미디어를 본문으로 참조하며 `en` 작업본·발행본은 첫 번째와 두 번째 미디어를 참조한다. 이후 세 번째 미디어는 휴지통에서 영구 삭제되었다
- **행동**: 해당 글의 `id`와 `locale: "en"`으로 `entries.removeLocale`을 실행한다
- **결과**:
  - `ENT-RLOC-1.1` 반환값이 `{ id, locale: "en" }`이다
  - `ENT-RLOC-1.2` `<collection>_data` 테이블에서 `(entry_id, "en")`의 작업본과 발행본 행이 모두 사라진다
  - `ENT-RLOC-1.3` `<collection>` 행과 `<collection>_data` 테이블의 `(entry_id, "ko")` 작업본·발행본 행이 모두 그대로 남는다
  - `ENT-RLOC-1.4` `media_uses`에 첫 번째 미디어 참조는 남고 두 번째 미디어와 영구 삭제된 세 번째 미디어 참조는 없다

</details>

<details>
<summary><strong><code>ENT-RLOC-2</code></strong> 아직 발행하지 않은 비원문 언어도 즉시 삭제할 수 있다</summary>

- **전제**: `ko` 원문과 미발행 `en` 작업본을 가진 활성 글이 하나 있다
- **행동**: 해당 글의 `id`와 `locale: "en"`으로 `entries.removeLocale`을 실행한다
- **결과**:
  - `ENT-RLOC-2.1` 반환값이 `{ id, locale: "en" }`이다
  - `ENT-RLOC-2.2` `<collection>_data` 테이블에서 `(entry_id, "en", "draft")` 행이 사라지고 `(entry_id, "ko", "draft")` 행과 `<collection>` 행은 그대로 남는다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ENT-RLOC-3</code></strong> 원문 언어는 바로 삭제할 수 없다</summary>

- **전제**: `ko` 원문과 `en` 작업본을 가진 활성 글이 하나 있다
- **행동**: 해당 글의 `id`와 `locale: "ko"`로 `entries.removeLocale`을 실행한다
- **결과**:
  - `ENT-RLOC-3.1` `BAD_REQUEST` 오류를 던진다
  - `ENT-RLOC-3.2` `<collection>` 행과 `<collection>_data`의 `"ko"`·`"en"` 행이 모두 그대로 남아 있다

</details>

<details>
<summary><strong><code>ENT-RLOC-4</code></strong> 글에 없는 언어는 삭제할 수 없다</summary>

- **전제**: `ko` 원문 작업본만 가진 활성 글이 하나 있다
- **행동**: 해당 글의 `id`와 `locale: "en"`으로 `entries.removeLocale`을 실행한다
- **결과**:
  - `ENT-RLOC-4.1` `NOT_FOUND` 오류를 던진다
  - `ENT-RLOC-4.2` `<collection>_data`의 `"ko"` 행이 원래 그대로이다

</details>

<details>
<summary><strong><code>ENT-RLOC-5</code></strong> 휴지통에 있는 글의 언어는 삭제할 수 없다</summary>

- **전제**: `ko` 원문과 `en` 작업본을 가진 휴지통 글(`trashed_at` 설정)이 하나 있다
- **행동**: 휴지통 글의 `id`와 `locale: "en"`으로 `entries.removeLocale`을 실행한다
- **결과**:
  - `ENT-RLOC-5.1` `NOT_FOUND` 오류를 던진다
  - `ENT-RLOC-5.2` 휴지통 글의 `"en"` 행이 원래 그대로이다

</details>

<details>
<summary><strong><code>ENT-RLOC-6</code></strong> 번역 언어 삭제가 원문 언어 변경보다 먼저 반영되면 원문 변경이 거절되고 기존 원문 작업본이 유지된다</summary>

- **전제**: `ko` 원문 작업본과 `en` 번역 언어 작업본을 가진 활성 글 하나가 있다
- **행동**: `entries.setSourceLocale({ id, locale: "en" })`이 `"en"` 작업본을 확인한 뒤 원문 언어를 바꾸기 전에, `entries.removeLocale({ id, locale: "en" })`이 별도 연결에서 커밋되도록 실행한다
- **결과**:
  - `ENT-RLOC-6.1` `removeLocale`은 성공하고 `setSourceLocale`은 `NOT_FOUND` 오류를 던진다
  - `ENT-RLOC-6.2` `<collection>` 테이블의 `source_locale`이 `"ko"` 그대로이고 `"ko"` 작업본이 `<collection>_data`에 남아 있다

</details>

<details>
<summary><strong><code>ENT-RLOC-7</code></strong> 번역 언어를 삭제하는 동안 그 언어의 수정이 겹쳐도 지운 언어가 되살아나지 않는다</summary>

- **전제**: `ko` 원문 작업본과 `en` 번역 언어 작업본을 가진 활성 글 하나가 있다
- **행동**: `locale: "en"`으로 실행한 `entries.update`가 `"en"` 작업본을 읽은 뒤 저장하기 전에, `entries.removeLocale({ id, locale: "en" })`이 별도 연결에서 커밋되도록 실행한다
- **결과**:
  - `ENT-RLOC-7.1` `removeLocale`은 성공하고 `update`는 `NOT_FOUND` 오류를 던진다
  - `ENT-RLOC-7.2` `<collection>_data` 테이블에 `"en"` 언어의 `draft` 행이 없다

</details>

<details>
<summary><strong><code>ENT-RLOC-8</code></strong> 번역 언어를 삭제하는 동안 그 언어의 발행이 겹쳐도 발행본만 남지 않는다</summary>

- **전제**: `ko` 원문 작업본과 발행 가능한 `en` 번역 언어 작업본을 가진 활성 글 하나가 있다
- **행동**: 검토한 영어 작업본·발행본의 `expected_version`·`expected_published_version`와 `locale: "en"`으로 실행한 `entries.publish`가 `"en"` 작업본을 읽은 뒤 발행본을 저장하기 전에, `entries.removeLocale({ id, locale: "en" })`이 별도 연결에서 커밋되도록 실행한다
- **결과**:
  - `ENT-RLOC-8.1` `removeLocale`은 성공하고 `publish`는 `NOT_FOUND` 오류를 던진다
  - `ENT-RLOC-8.2` `<collection>_data` 테이블에 `"en"` 언어의 `draft` 행과 `published` 행이 모두 없다

</details>

<details>
<summary><strong><code>ENT-RLOC-9</code></strong> 삭제한 언어를 실제 새로 만들면 옛 편집 버전을 사용할 수 없다</summary>

- **전제**: 원문과 번역 작업본이 있는 활성 글에서 번역의 버전을 읽어 두었다.
- **행동**: 번역을 삭제하고 같은 언어를 새로 추가한 뒤 삭제 전 번역 버전으로 `entries.update` 및 `entries.publish`를 각각 요청한다(발행할 수 있는 정상 값 준비).
- **결과**:
  - `ENT-RLOC-9.1` 새 번역 버전은 옛 버전과 다르다.
  - `ENT-RLOC-9.2` 옛 버전의 두 요청은 각각 `CONFLICT`이다.
  - `ENT-RLOC-9.3` 새 번역 사본과 연결 행이 그대로이다.

</details>

## 10. 원문 언어 변경 (`setSourceLocale`)

### 핵심 요구사항

<details>
<summary><strong><code>ENT-SRC-1</code></strong> 기준 언어를 다른 언어로 바꾸면 원문 언어가 바뀌고 그 글의 모든 언어 번역 추적 기록이 초기화된다</summary>

- **전제**: `ko` 원문(발행됨), `en` 작업본(발행됨, `translation_seen` 기록 있음), `ja` 작업본(`translation_seen` 기록 있음)을 가진 활성 글과 `translation_seen` 기록이 있는 다른 활성 글이 하나씩 있다
- **행동**: 첫 번째 글의 `id`와 `locale: "en"`으로 `entries.setSourceLocale`을 실행한다
- **결과**:
  - `ENT-SRC-1.1` 반환값의 `id`, `collection`, `folder_id`, `slug`, `fields`, `published_at`이 첫 번째 글의 `"en"` 작업본 행과 같고 `locale`과 `source_locale`이 모두 `"en"`이다
  - `ENT-SRC-1.2` `<collection>` 테이블에서 첫 번째 글의 `source_locale`이 `"en"`이다
  - `ENT-SRC-1.3` `<collection>_data` 테이블에서 첫 번째 글의 `"ko"`, `"en"`, `"ja"` 작업본 행 `translation_seen`이 모두 `{}`이다
  - `ENT-SRC-1.4` 첫 번째 글의 `status = 'published'` 행들과 다른 활성 글의 `translation_seen`이 원래 그대로이다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ENT-SRC-2</code></strong> 이미 원문 언어인 언어를 다시 지정하면 번역 추적 기록을 유지한 채 그대로 돌려준다</summary>

- **전제**: `ko` 원문과 `translation_seen` 기록이 있는 `en` 작업본을 가진 활성 글이 하나 있다
- **행동**: 해당 글의 `id`와 `locale: "ko"`로 `entries.setSourceLocale`을 실행한다
- **결과**:
  - `ENT-SRC-2.1` 반환값의 `locale`과 `source_locale`이 모두 `"ko"`이고 나머지 항목이 `"ko"` 작업본 행과 같다
  - `ENT-SRC-2.2` `<collection>_data` 테이블에서 `"en"` 작업본 행의 `translation_seen`이 원래 그대로이다

</details>

<details>
<summary><strong><code>ENT-SRC-3</code></strong> 글에 없는 언어는 원문 언어로 지정할 수 없다</summary>

- **전제**: `ko` 원문 작업본만 가진 활성 글이 하나 있다
- **행동**: 해당 글의 `id`와 `locale: "en"`으로 `entries.setSourceLocale`을 실행한다
- **결과**:
  - `ENT-SRC-3.1` `NOT_FOUND` 오류를 던진다
  - `ENT-SRC-3.2` `<collection>` 테이블에서 해당 글의 `source_locale`이 `"ko"` 그대로이다

</details>

<details>
<summary><strong><code>ENT-SRC-4</code></strong> 휴지통에 있는 글은 원문 언어를 바꿀 수 없다</summary>

- **전제**: `ko` 원문과 `translation_seen` 기록이 있는 `en` 작업본을 가진 휴지통 글(`trashed_at` 설정)이 하나 있다
- **행동**: 휴지통 글의 `id`와 `locale: "en"`으로 `entries.setSourceLocale`을 실행한다
- **결과**:
  - `ENT-SRC-4.1` `NOT_FOUND` 오류를 던진다
  - `ENT-SRC-4.2` 휴지통 글의 `source_locale`과 `"en"` 작업본 행의 `translation_seen`이 원래 그대로이다

</details>

<details>
<summary><strong><code>ENT-SRC-5</code></strong> 원문 언어 변경이 번역 언어 삭제보다 먼저 반영되면 삭제가 거절되고 새 원문 작업본이 유지된다</summary>

- **전제**: `ko` 원문 작업본과 `en` 번역 언어 작업본을 가진 활성 글 하나가 있다
- **행동**: `entries.removeLocale({ id, locale: "en" })`이 `"en"`이 원문 언어가 아님을 확인한 뒤 삭제하기 전에, `entries.setSourceLocale({ id, locale: "en" })`이 별도 연결에서 커밋되도록 실행한다
- **결과**:
  - `ENT-SRC-5.1` `setSourceLocale`은 성공하고 `removeLocale`은 `BAD_REQUEST` 오류를 던진다
  - `ENT-SRC-5.2` `<collection>` 테이블의 `source_locale`이 `"en"`이고 `"en"` 작업본이 `<collection>_data`에 남아 있다

</details>
