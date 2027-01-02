# `resources/schema/` · `resources/config/` 인수 조건

[`docs/refactor/core.md`](../../refactor/core.md) 3.5절(`ReadContext`, `WriteContext`, `MontiConfig`), 4절(컨텍스트와 설정), 6.1~6.2절(컬렉션 테이블과 8종 필드 매핑, 스키마 변경), 7절(`schema`, `config` 리소스), 8절(`state.ts`, `schema-file.ts`, `config-file.ts`)의 인수 조건이다.

| 액션 | 하는 일 | 주요 거절 |
|---|---|---|
| `schema.get` | 현재 스키마(`ctx.schema`)의 독립 사본을 돌려준다 | 없음 |
| `schema.update` | 개발 서버(`dev: true`)에서 전체 또는 일부(`locales`·`collections`, 컬렉션 `icon` 포함) 스키마·컬렉션 테이블·열·타입 변환을 동기화하고, 없어진 미디어 자리의 `media_uses`와 삭제된 컬렉션의 `templates`·`folders`·`media_uses`를 정리한 뒤 파일에 반영한다(선택 `expected` 일치·키 순서 확인, 동시 저장 안전, 롤백·`dryRun`·파일 쓰기 실패 시 원복) | 운영 서버 `FORBIDDEN`, 기준 스키마·키 순서·아이콘 불일치 `CONFLICT`, 빈 입력·빈 `expected`·잘못된 `locales`(빈 목록·공백·제어 문자·`/`·`\`·대소문자 무시 중복)·허용 목록 밖 `icon`·미지원 필드·빈 키·예약어(`entry`·코어 기본 테이블)·금지 기호(`"`,`.`,`__`)·63바이트 초과·없는 `relation.to` `BAD_REQUEST` |
| `config.get` | 현재 사이트 설정(`ctx.config`)의 독립 사본을 돌려준다 | 없음 |
| `config.update` | 개발 서버에서 사이트 `name`을 변경하고 `monti.config.ts`의 사이트 이름 자리만 기록한다(동시 저장 안전, 롤백·`dryRun` 시 원복) | 운영 서버 `FORBIDDEN`, 빈 `name`·글자 그대로 적히지 않은 사이트 이름 `BAD_REQUEST` |

---

## 1. 스키마 조회 (`schema.get`)

### 핵심 요구사항

<details>
<summary><strong><code>SCH-GET-1</code></strong> 현재 스키마를 돌려준다</summary>

- **전제**: 초기 스키마로 엔진이 생성되어 있다
- **행동**: `schema.get`을 실행한다
- **결과**:
  - `SCH-GET-1.1` 현재 스키마를 돌려준다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>SCH-GET-2</code></strong> 조회해서 받은 스키마 객체를 밖에서 고쳐도 엔진의 현재 스키마는 바뀌지 않는다</summary>

- **전제**: 컬렉션 하나가 있는 초기 스키마로 엔진이 생성되어 있고, 앞서 `schema.get`이 돌려준 객체의 `locales`와 `collections`를 밖에서 수정해 두었다
- **행동**: `schema.get`을 다시 실행한다
- **결과**:
  - `SCH-GET-2.1` 반환값이 원래 초기 스키마 그대로이다

</details>

## 2. 스키마 수정 (`schema.update`)

### 핵심 요구사항

<details>
<summary><strong><code>SCH-UPD-1</code></strong> 개발 서버에서 스키마를 바꾸면 현재 스키마와 스키마 파일에 새 스키마가 기록된다</summary>

- **전제**: `config.dev`가 `true`이고 초기 스키마 파일이 있다
- **행동**: 새 스키마로 `schema.update`를 실행한다
- **결과**:
  - `SCH-UPD-1.1` 반환값이 새 스키마이다
  - `SCH-UPD-1.2` `schema.get`을 실행하면 새 스키마를 돌려준다
  - `SCH-UPD-1.3` 스키마 파일에서 읽은 값이 새 스키마이다

</details>

<details>
<summary><strong><code>SCH-UPD-2</code></strong> 컬렉션을 추가하면 글 기본 테이블과 글자·숫자·참거짓·날짜·선택지 열을 가진 데이터 테이블이 만들어진다</summary>

- **전제**: `config.dev`가 `true`이고 초기 스키마에 컬렉션이 없다
- **행동**: `body: true`인 컬렉션과 `body`가 없는 컬렉션을 추가한 스키마로 `schema.update`를 실행한다
- **결과**:
  - `SCH-UPD-2.1` 글 기본 테이블에 `id`, `source_locale`, `folder_id`, `trashed_at` 열이 있다
  - `SCH-UPD-2.2` `body: true` 컬렉션의 `<collection>_data` 테이블에 `entry_id`, `locale`, `status`, `slug`, `published_at`, `created_at`, `updated_at`, `translation_seen`, `body`와 필드마다 열이 있다
  - `SCH-UPD-2.3` `body`가 없는 컬렉션의 `<collection>_data` 테이블에는 `body` 열이 없다

</details>

<details>
<summary><strong><code>SCH-UPD-3</code></strong> 하나를 고르는 미디어·관계 필드는 데이터 테이블의 외래 키 열로 만들어진다</summary>

- **전제**: `config.dev`가 `true`이고 `authors` 컬렉션이 있는 스키마가 적용되어 있다
- **행동**: 단건 `media` 필드(`cover`)와 `authors`를 가리키는 단건 `relation` 필드(`author`)를 가진 `posts` 컬렉션 스키마로 `schema.update`를 실행한다
- **결과**:
  - `SCH-UPD-3.1` `posts_data` 테이블에 `media(id)`를 참조하는 `cover` 열이 있다
  - `SCH-UPD-3.2` `posts_data` 테이블에 `authors(id)`를 참조하는 `author` 열이 있다

</details>

<details>
<summary><strong><code>SCH-UPD-4</code></strong> 여러 개를 고르는 미디어·관계 필드는 순서를 저장하는 연결 테이블로 만들어지고 데이터 테이블에는 열을 만들지 않는다</summary>

- **전제**: `config.dev`가 `true`이고 관계 대상 컬렉션이 있는 스키마가 적용되어 있다
- **행동**: 단건 `relation` 필드와 `many: true`인 `media`·`relation` 필드를 가진 컬렉션 스키마로 `schema.update`를 실행한다
- **결과**:
  - `SCH-UPD-4.1` `<collection>_rels` 테이블에 `entry_id`, `locale`, `status`, `path`, `position`과 다건 필드 대상마다 `<대상>_id` 열만 있고 단건 관계 대상의 열은 없다
  - `SCH-UPD-4.2` `<collection>_data` 테이블에 다건 필드의 열이 없다

</details>

<details>
<summary><strong><code>SCH-UPD-5</code></strong> 조건부 필드는 선택한 분기 열과 각 분기의 하위 입력칸 열·연결 테이블로 펼쳐져 만들어진다</summary>

- **전제**: `config.dev`가 `true`이고 관계 대상 컬렉션이 있는 스키마가 적용되어 있다
- **행동**: 분기에 단건 값 하위 필드와 다건 `relation` 하위 필드가 있는 `conditional` 필드를 가진 컬렉션 스키마로 `schema.update`를 실행한다
- **결과**:
  - `SCH-UPD-5.1` `<collection>_data` 테이블에 선택한 분기를 담는 `<필드>` 열이 있다
  - `SCH-UPD-5.2` `<collection>_data` 테이블에 하위 필드 값을 담는 `<필드>__<분기>__<하위필드>` 열이 있다
  - `SCH-UPD-5.3` `<collection>_rels` 테이블에 다건 하위 관계 대상의 `<대상>_id` 열이 있다

</details>

<details>
<summary><strong><code>SCH-UPD-6</code></strong> 컬렉션에 필드를 새로 넣으면 열이 추가되고 기존 필드를 빼면 열이 삭제되며 바꾸지 않은 필드의 값은 유지된다</summary>

- **전제**: `config.dev`가 `true`이고 `keep_field`와 `old_field` 열에 값이 저장된 글이 있는 `posts` 컬렉션이 적용되어 있다
- **행동**: `posts`에서 `keep_field`는 유지하고 `old_field`를 빼고 `new_field`를 추가한 스키마로 `schema.update`를 실행한다
- **결과**:
  - `SCH-UPD-6.1` `posts_data` 테이블에 `new_field` 열이 있다
  - `SCH-UPD-6.2` `posts_data` 테이블에 `old_field` 열이 없다
  - `SCH-UPD-6.3` `posts_data` 테이블에서 기존 글의 `keep_field` 값이 원래 그대로이다

</details>

<details>
<summary><strong><code>SCH-UPD-7</code></strong> 필드의 종류나 관계 대상을 바꾸면 데이터 테이블의 열도 새 종류로 바뀌고 변환 가능한 값은 유지되며 호환되지 않는 값은 비워진다</summary>

- **전제**: `config.dev`가 `true`이고 여러 종류의 필드와 단건 `relation` 필드에 값이 저장된 글이 있는 컬렉션이 적용되어 있다
- **행동**: 필드 종류와 관계 대상을 바꾼 스키마로 `schema.update`를 실행한다
- **결과**:
  - `SCH-UPD-7.1` 숫자·참거짓·날짜 필드를 글자로 바꾸면 열의 데이터 타입이 `text`이고 기존 값이 문자열로 유지된다
  - `SCH-UPD-7.2` 참거짓 필드를 숫자로 바꾸면 열의 데이터 타입이 `double precision`이고 기존 값이 `null`로 비워진다
  - `SCH-UPD-7.3` 단건 `select`를 다건으로 바꾸면 열의 데이터 타입이 `text[]`이고 기존 값이 1개짜리 배열로 유지되며, 다건 `select`를 단건으로 바꾸면 데이터 타입이 `text`이고 기존 배열의 첫 번째 원소가 남는다
  - `SCH-UPD-7.4` 글자 필드를 숫자로 바꾸면 숫자 모양 값은 숫자로 변환되고 그 밖의 값은 `null`로 비워지며, 관계 대상을 바꾼 필드의 값도 `null`로 비워진다

</details>

<details>
<summary><strong><code>SCH-UPD-8</code></strong> 스키마에서 컬렉션을 지우면 그 컬렉션의 테이블·템플릿·폴더와 관련 미디어 사용처가 모두 삭제되고 다른 컬렉션·미디어의 데이터는 남는다</summary>

- **전제**: `config.dev`가 `true`이고 `storage`가 설정되어 있으며 `posts`·`tags` 컬렉션이 적용되어 있다. `posts`에는 부모·자식 관계의 활성 폴더 2개, 휴지통 폴더 1개, 자식 폴더에 소속되어 미디어 필드에 글의 미디어를 넣은 글 1건, 본문에 템플릿의 미디어를 넣은 템플릿 1건이 있다. `tags`에는 본문에 다른 미디어를 넣은 템플릿 1건과 폴더 1개가 있고, `media`에도 폴더 1개가 있다
- **행동**: `posts`만 제거하고 `tags`는 남긴 스키마로 `schema.update`를 실행한다
- **결과**:
  - `SCH-UPD-8.1` DB에 `posts`, `posts_data`, `posts_rels` 테이블이 없다
  - `SCH-UPD-8.2` 글의 미디어의 `media.get` 결과 `uses`가 비어 있다
  - `SCH-UPD-8.3` 템플릿의 미디어의 `media.get` 결과 `uses`가 비어 있다
  - `SCH-UPD-8.4` `templates` 테이블에 `collection = "posts"` 행이 없고, `collection = "tags"` 템플릿과 그 미디어의 `media.get` 결과 `uses`는 남아 있다
  - `SCH-UPD-8.5` `folders` 테이블에 `scope = "posts"` 행이 없고, `scope = "tags"` 폴더와 `scope = "media"` 폴더는 남아 있다

</details>

<details>
<summary><strong><code>SCH-UPD-17</code></strong> 값이 들어 있는 다건 관계 필드의 대상을 바꿔도 기존 글을 정상적으로 읽고 수정·발행할 수 있다</summary>

- **전제**: `config.dev`가 `true`이고 `authors`·`members` 컬렉션과 `authors`를 가리키는 다건 `relation` 필드(`contributors`)에 값이 저장된 글이 있는 `posts` 컬렉션이 적용되어 있다
- **행동**: `contributors`의 `to`를 `members`로 바꾼 스키마로 `schema.update`를 실행한 뒤 기존 글을 조회·수정·발행한다
- **결과**:
  - `SCH-UPD-17.1` 기존 글 조회 결과에서 `contributors` 필드가 비어 있다
  - `SCH-UPD-17.2` 기존 글의 다른 필드를 수정하고 발행할 수 있다
  - `SCH-UPD-17.3` `schema.update` 직후 `posts_rels` 테이블에 `contributors` 경로의 행이 없다

</details>

<details>
<summary><strong><code>SCH-UPD-22</code></strong> 언어 목록만 넘겨 스키마를 수정하면 기존 컬렉션과 테이블은 그대로 유지된다</summary>

- **전제**: `config.dev`가 `true`이고 `["ko"]` 언어와 `posts` 컬렉션이 적용된 초기 스키마 파일과 `posts` 글이 한 건 있다
- **행동**: `collections`를 생략하고 `locales: ["ko", "en"]`만 넣어 `schema.update`를 실행한다
- **결과**:
  - `SCH-UPD-22.1` 반환값의 `locales`가 `["ko", "en"]`이고 `collections`는 원래 `posts` 그대로이다
  - `SCH-UPD-22.2` `schema.get`과 스키마 파일에서 읽은 값이 반환값과 같다
  - `SCH-UPD-22.3` `posts_data` 테이블의 기존 글 행이 그대로 남아 있다

</details>

<details>
<summary><strong><code>SCH-UPD-23</code></strong> 컬렉션만 넘겨 스키마를 수정하면 기존 언어 목록은 그대로 유지된다</summary>

- **전제**: `config.dev`가 `true`이고 `["ko", "en"]` 언어와 `posts` 컬렉션이 적용된 초기 스키마 파일이 있다
- **행동**: `locales`를 생략하고 `posts`와 새 `tags` 컬렉션을 담은 `collections`만 넣어 `schema.update`를 실행한다
- **결과**:
  - `SCH-UPD-23.1` 반환값의 `locales`가 `["ko", "en"]` 그대로이고 `collections`에 `posts`와 `tags`가 모두 있다
  - `SCH-UPD-23.2` `schema.get`과 스키마 파일에서 읽은 값이 반환값과 같다
  - `SCH-UPD-23.3` DB에 `tags`와 `tags_data` 테이블이 만들어져 있다

</details>

<details>
<summary><strong><code>SCH-UPD-24</code></strong> 언어 목록만 바꾸는 수정과 컬렉션만 바꾸는 수정이 동시에 겹쳐도 두 변경이 모두 남는다</summary>

- **전제**: `config.dev`가 `true`이고 `["ko"]` 언어와 `posts` 컬렉션이 적용된 초기 스키마 파일이 있다
- **행동**: `expected`에 `{ locales: ["ko"] }`를 넣어 `locales: ["ko", "en"]`만 바꾸는 `schema.update`와, `expected`에 기존 `collections`를 넣어 `posts`에 `tags`를 추가한 `collections`만 바꾸는 `schema.update`를, 첫 번째 수정이 커밋되기 전에 두 번째 수정이 진입하도록 동시에 실행한다
- **결과**:
  - `SCH-UPD-24.1` 두 호출 모두 오류 없이 끝난다
  - `SCH-UPD-24.2` `schema.get`의 `locales`가 `["ko", "en"]`이고 `collections`에 `posts`와 `tags`가 모두 있다
  - `SCH-UPD-24.3` 스키마 파일에서 읽은 값이 `schema.get`과 같고 DB에 `posts`와 `tags` 테이블이 모두 있다

</details>

<details>
<summary><strong><code>SCH-UPD-25</code></strong> 읽어 둔 기준 스키마가 현재와 같으면 변경을 저장한다</summary>

- **전제**: `config.dev`가 `true`이고 `["ko"]` 언어와 `title` 필드(`{ type: "text", required: true }`)가 있는 `posts` 컬렉션이 적용된 초기 스키마 파일이 있다
- **행동**: `title` 필드의 속성 순서를 달리하고 `label: undefined`를 포함한 `{ required: true, label: undefined, type: "text" }`로 적은 현재 스키마를 `expected`로 넘기며 `locales: ["ko", "en"]`으로 `schema.update`를 실행한다
- **결과**:
  - `SCH-UPD-25.1` 반환값에 `expected` 속성이 없고 `locales`가 `["ko", "en"]`, `collections`가 원래 `posts` 그대로이다
  - `SCH-UPD-25.2` `schema.get`과 스키마 파일에서 읽은 값이 반환값과 같다

</details>

<details>
<summary><strong><code>SCH-UPD-34</code></strong> 컬렉션에 허용된 아이콘을 지정해 저장하면 DB 테이블을 바꾸지 않고 스키마와 파일에 반영된다</summary>

- **전제**: `config.dev`가 `true`이고 `posts` 컬렉션과 기존 글 행이 들어 있는 초기 스키마 파일이 있다
- **행동**: `posts` 컬렉션에 `@monti-cms/core/icons`의 `COLLECTION_ICONS`에 속한 `"book-open"`을 `icon`으로 넣어 `schema.update`를 실행한다
- **결과**:
  - `SCH-UPD-34.1` `schema.get`과 스키마 파일의 `posts.icon`이 `"book-open"`이다
  - `SCH-UPD-34.2` `posts`의 DB 테이블 열 구조와 기존 글 행이 그대로 유지된다
  - `SCH-UPD-34.3` `@monti-cms/core/icons`와 `@monti-cms/core`가 동일한 중복 없는 96개 `COLLECTION_ICONS`를 공개한다

</details>

<details>
<summary><strong><code>SCH-UPD-37</code></strong> 컬렉션에 지정된 아이콘을 비워 저장하면 DB 테이블을 바꾸지 않고 스키마와 파일에서 아이콘이 제거된다</summary>

- **전제**: `config.dev`가 `true`이고 `posts.icon`이 `"book-open"`으로 저장된 초기 스키마 파일과 기존 글 행이 있다
- **행동**: `posts` 컬렉션에서 `icon`을 생략해 `schema.update`를 실행한다
- **결과**:
  - `SCH-UPD-37.1` `schema.get`과 스키마 파일의 `posts` 객체에 `icon` 속성이 없다
  - `SCH-UPD-37.2` `posts`의 DB 테이블 열 구조와 기존 글 행이 그대로 유지된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>SCH-UPD-9</code></strong> 개발 서버가 아니면 스키마를 수정할 수 없다</summary>

- **전제**: `config.dev`가 `false`이고 초기 스키마 파일이 있다
- **행동**: 새 스키마로 `schema.update`를 실행한다
- **결과**:
  - `SCH-UPD-9.1` `FORBIDDEN` 오류를 던진다
  - `SCH-UPD-9.2` `schema.get`을 실행하면 원래 스키마 그대로이다
  - `SCH-UPD-9.3` 스키마 파일에서 읽은 값이 원래 스키마 그대로이다

</details>

<details>
<summary><strong><code>SCH-UPD-10</code></strong> 트랜잭션이 실패해 롤백되면 DB 테이블과 스키마 파일은 원래대로 유지된다</summary>

- **전제**: `config.dev`가 `true`이고 초기 스키마 파일이 있다
- **행동**: `transaction` 안에서 새 컬렉션이 추가된 스키마로 `schema.update`를 실행한 뒤 오류를 던져 롤백시킨다
- **결과**:
  - `SCH-UPD-10.1` 롤백된 뒤 `schema.get`을 실행하면 원래 스키마 그대로이다
  - `SCH-UPD-10.2` 스키마 파일에서 읽은 값이 원래 스키마 그대로이다
  - `SCH-UPD-10.3` DB에 새 컬렉션의 테이블이 없다

</details>

<details>
<summary><strong><code>SCH-UPD-11</code></strong> 드라이런으로 실행하면 DB 테이블과 스키마 파일은 원래대로 유지된다</summary>

- **전제**: `config.dev`가 `true`이고 초기 스키마 파일이 있다
- **행동**: `dryRun` 안에서 새 컬렉션이 추가된 스키마로 `schema.update`를 실행한다
- **결과**:
  - `SCH-UPD-11.1` `dryRun`이 끝난 뒤 `schema.get`을 실행하면 원래 스키마 그대로이다
  - `SCH-UPD-11.2` 스키마 파일에서 읽은 값이 원래 스키마 그대로이다
  - `SCH-UPD-11.3` DB에 새 컬렉션의 테이블이 없다

</details>

<details>
<summary><strong><code>SCH-UPD-12</code></strong> 지원하지 않는 필드 종류가 들어 있으면 스키마를 수정할 수 없다</summary>

- **전제**: `config.dev`가 `true`이고 초기 스키마 파일이 있다
- **행동**: 정의된 8종이 아닌 `type`을 가진 필드가 포함된 스키마로 `schema.update`를 실행한다
- **결과**:
  - `SCH-UPD-12.1` `BAD_REQUEST` 오류를 던진다
  - `SCH-UPD-12.2` `schema.get`을 실행하면 원래 스키마 그대로이다
  - `SCH-UPD-12.3` 스키마 파일에서 읽은 값이 원래 스키마 그대로이다

</details>

<details>
<summary><strong><code>SCH-UPD-13</code></strong> 예약된 이름이나 `_data`·`_rels`로 끝나는 이름은 컬렉션 이름으로 쓸 수 없다</summary>

- **전제**: `config.dev`가 `true`이고 초기 스키마 파일이 있다
- **행동**: `"entry"`, 코어 기본 테이블 이름, `_data`·`_rels`로 끝나는 이름을 컬렉션 키로 가진 스키마로 각각 `schema.update`를 실행한다
- **결과**:
  - `SCH-UPD-13.1` 모두 `BAD_REQUEST` 오류를 던진다
  - `SCH-UPD-13.2` `schema.get`과 스키마 파일에서 읽은 값이 원래 스키마 그대로이다

</details>

<details>
<summary><strong><code>SCH-UPD-14</code></strong> 데이터 테이블의 고정 열 이름은 컬렉션의 필드 이름으로 쓸 수 없다</summary>

- **전제**: `config.dev`가 `true`이고 초기 스키마 파일이 있다
- **행동**: 고정 열 이름(`created_at`, `updated_at` 포함)을 필드 키로 가진 컬렉션 스키마로 `schema.update`를 실행한다
- **결과**:
  - `SCH-UPD-14.1` `BAD_REQUEST` 오류를 던진다
  - `SCH-UPD-14.2` `schema.get`을 실행하면 원래 스키마 그대로이다

</details>

<details>
<summary><strong><code>SCH-UPD-15</code></strong> 키나 만들어질 테이블·열 이름이 63바이트를 넘거나 금지된 기호가 들어 있으면 스키마를 저장할 수 없다</summary>

- **전제**: `config.dev`가 `true`이고 초기 스키마 파일이 있다
- **행동**: 키나 만들어질 열 이름이 63바이트를 넘거나 `"`·`.`·`__`가 든 스키마와, 이름이 정확히 63바이트인 스키마로 `schema.update`를 실행한다
- **결과**:
  - `SCH-UPD-15.1` 63바이트를 넘거나 금지된 기호가 들어간 스키마는 `BAD_REQUEST` 오류를 던진다
  - `SCH-UPD-15.2` 정확히 63바이트인 이름의 스키마는 정상 저장된다
  - `SCH-UPD-15.3` 거절된 뒤 `schema.get`을 실행하면 직전에 저장된 스키마 그대로이다

</details>

<details>
<summary><strong><code>SCH-UPD-16</code></strong> 관계 필드가 스키마에 없는 컬렉션을 가리키면 스키마를 저장할 수 없다</summary>

- **전제**: `config.dev`가 `true`이고 초기 스키마 파일이 있다
- **행동**: `to`가 스키마의 `collections`에 없는 이름인 `relation` 필드가 포함된 스키마로 `schema.update`를 실행한다
- **결과**:
  - `SCH-UPD-16.1` `BAD_REQUEST` 오류를 던진다
  - `SCH-UPD-16.2` `schema.get`을 실행하면 원래 스키마 그대로이다

</details>

<details>
<summary><strong><code>SCH-UPD-18</code></strong> 개발 서버에서 서로 다른 스키마를 동시에 저장해도 DB와 스키마 파일, 조회 결과가 하나의 스키마로 일치한다</summary>

- **전제**: `config.dev`가 `true`이고 `posts` 컬렉션이 있는 초기 스키마 파일이 있으며, 제목 필드를 더한 스키마와 요약 필드를 더한 스키마가 준비되어 있다
- **행동**: 같은 엔진에서 제목 필드를 더한 스키마와 요약 필드를 더한 스키마로 `schema.update`를 동시에 실행한다
- **결과**:
  - `SCH-UPD-18.1` 두 호출 모두 오류 없이 끝난다
  - `SCH-UPD-18.2` `schema.get`의 결과가 제목 필드를 더한 스키마 또는 요약 필드를 더한 스키마 중 하나와 같다
  - `SCH-UPD-18.3` 스키마 파일에서 읽은 값이 `schema.get`과 같다
  - `SCH-UPD-18.4` `posts_data` 테이블의 사용자 열 목록이 `schema.get`의 `posts` 필드와 같다

</details>

<details>
<summary><strong><code>SCH-UPD-19</code></strong> 이름이 빈 컬렉션이나 필드는 스키마에 넣을 수 없다</summary>

- **전제**: `config.dev`가 `true`이고 초기 스키마 파일이 있다
- **행동**: 컬렉션 키나 필드 키 하나가 빈 문자열 `""`인 스키마로 `schema.update`를 실행한다
- **결과**:
  - `SCH-UPD-19.1` `BAD_REQUEST` 오류를 던진다
  - `SCH-UPD-19.2` `schema.get`이 원래 스키마 그대로이다
  - `SCH-UPD-19.3` 스키마 파일에서 읽은 값이 원래 스키마 그대로이다

</details>

<details>
<summary><strong><code>SCH-UPD-20</code></strong> 여러 미디어를 고르는 필드를 지우면 그 필드의 연결만 정리된다</summary>

- **전제**: `config.dev`가 `true`이고 `storage`가 설정되어 있으며, `media`를 가리키는 다건 필드 `gallery`와 `cover`를 가진 `posts` 컬렉션에 같은 미디어가 두 필드 모두에 연결된 글이 저장되어 있다
- **행동**: `posts`에서 `gallery`만 제거하고 `cover`는 남긴 스키마로 `schema.update`를 실행한다
- **결과**:
  - `SCH-UPD-20.1` `posts_rels` 테이블에 경로 `gallery`의 행은 없고 `cover`의 행은 남아 있다
  - `SCH-UPD-20.2` `media.get`의 `uses`에서 `gallery` 경로는 사라지고 `cover` 경로는 남아 있다

</details>

<details>
<summary><strong><code>SCH-UPD-32</code></strong> 미디어 필드·조건부 분기·본문이 없어지거나 미디어가 아니게 되면 그 자리의 미디어 사용처만 정리된다</summary>

- **전제**: `config.dev`가 `true`이고 `storage`가 설정되어 있으며 `body: true`인 `posts`·`notes` 컬렉션이 적용되어 있다. `posts`에는 단건 `media` 필드 `cover`·`hero`·`banner`·`gallery`, 다건 `media` 필드 `attachments`, `image`(단건 `media` 하위 필드 `asset`)와 `plain`(`text` 하위 필드 `note`) 두 분기를 둔 조건부 필드 `promo`가 있고, `posts` 글 1건이 이 여섯 필드와 `body` 모두에 같은 미디어를 참조한다. 같은 미디어를 참조하는 `posts` 템플릿 1건과, `hero`(단건 `media`)·`body`에 같은 미디어를 참조하는 `notes` 글 1건도 있다
- **행동**: `posts`에서 `body`를 `false`로 바꾸고 `hero`와 `promo`의 `image` 분기를 제거하고 `banner`를 `text`로, `gallery`를 다건 `media`(`many: true`)로, `attachments`를 `notes`를 가리키는 다건 `relation`(`many: true`)으로 바꾸며 `cover`·`promo.plain`·`notes`는 유지한 스키마로 `schema.update`를 실행한다
- **결과**:
  - `SCH-UPD-32.1` `media.get`의 `uses`에 `posts` 글의 `cover` 경로, `posts` 템플릿의 `content` 경로, `notes` 글의 `hero`·`body` 경로만 남아 있다
  - `SCH-UPD-32.2` `posts_rels` 테이블에 `attachments` 경로의 행이 없다

</details>

<details>
<summary><strong><code>SCH-UPD-21</code></strong> 스키마 파일에 쓸 수 없으면 DB 테이블과 현재 스키마를 바꾸지 않고 실패한다</summary>

- **전제**: `config.dev`가 `true`이고 정상 초기 스키마 파일로 엔진이 생성된 뒤, 해당 스키마 파일 경로가 쓸 수 없는 상태(예: 쓰기 권한 제거 또는 디렉터리로 교체)가 되었다
- **행동**: 새 컬렉션 `posts`를 추가한 스키마로 `schema.update`를 실행한다
- **결과**:
  - `SCH-UPD-21.1` 오류가 던져진다
  - `SCH-UPD-21.2` `schema.get`이 원래 스키마 그대로이다
  - `SCH-UPD-21.3` DB에 `posts` 테이블이 없다

</details>

<details>
<summary><strong><code>SCH-UPD-26</code></strong> 내가 읽어 둔 뒤 다른 곳에서 컬렉션이 이미 바뀐 스키마는 덮어쓸 수 없다</summary>

- **전제**: `config.dev`가 `true`이고 `["ko"]` 언어와 `title`(`{ type: "text", max: 10 }`) 필드가 있는 `posts` 컬렉션이 적용된 초기 스키마를 읽어 둔 뒤, 다른 호출이 먼저 `title.max`를 `20`으로 바꾸고 이어서 `tags` 컬렉션을 추가해 저장했다
- **행동**: `title.max`가 바뀐 직후와 `tags`가 추가된 직후에 각각 직전에 읽어 둔 스키마를 `expected`로 넣어 `schema.update`를 실행한다
- **결과**:
  - `SCH-UPD-26.1` 두 호출 모두 `CONFLICT` 오류를 던진다
  - `SCH-UPD-26.2` 거절된 뒤 `schema.get`과 스키마 파일에 먼저 저장된 `title.max`와 `tags` 컬렉션이 그대로 남아 있다
  - `SCH-UPD-26.3` DB에 `tags` 테이블이 그대로 남아 있다

</details>

<details>
<summary><strong><code>SCH-UPD-27</code></strong> 내가 읽어 둔 뒤 다른 곳에서 언어 목록이나 순서가 바뀐 스키마는 덮어쓸 수 없다</summary>

- **전제**: `config.dev`가 `true`이고 `["ko", "en"]` 언어가 적용된 초기 스키마를 읽어 둔 뒤, 다른 호출이 언어 목록을 `["en", "ko"]`로 순서를 바꿔 저장했다
- **행동**: `expected`에 `{ locales: ["ko", "en"] }`를, 새 `locales`에 `["ko", "en", "ja"]`를 넣어 `schema.update`를 실행한다
- **결과**:
  - `SCH-UPD-27.1` `CONFLICT` 오류를 던진다
  - `SCH-UPD-27.2` `schema.get`과 스키마 파일의 `locales`가 `["en", "ko"]` 그대로이다

</details>

<details>
<summary><strong><code>SCH-UPD-28</code></strong> 같은 기준 스키마로 동시에 두 번 수정하면 한 건만 성공하고 나머지는 거절된다</summary>

- **전제**: `config.dev`가 `true`이고 `["ko"]` 언어와 `posts` 컬렉션이 적용된 초기 스키마 파일이 있다
- **행동**: 같은 `expected`(초기 스키마)와 서로 다른 새 `locales`(`["ko", "en"]`, `["ko", "ja"]`)로 `schema.update` 두 건을, 첫 번째 수정이 커밋되기 전에 두 번째 수정이 진입하도록 동시에 실행한다
- **결과**:
  - `SCH-UPD-28.1` 한 건은 성공하고 나머지 한 건은 `CONFLICT` 오류를 던진다
  - `SCH-UPD-28.2` `schema.get`과 스키마 파일에서 읽은 값이 성공한 호출의 결과와 같다

</details>

<details>
<summary><strong><code>SCH-UPD-29</code></strong> 바꿀 내용이나 기준 스키마가 비어 있으면 스키마를 수정할 수 없다</summary>

- **전제**: `config.dev`가 `true`이고 초기 스키마 파일이 있다
- **행동**: `locales`와 `collections`가 모두 없는 `{}`와, `expected`가 빈 객체 `{}`인 `{ locales: ["ko", "en"], expected: {} }`로 `schema.update`를 실행한다
- **결과**:
  - `SCH-UPD-29.1` 두 호출 모두 `BAD_REQUEST` 오류를 던진다
  - `SCH-UPD-29.2` `schema.get`과 스키마 파일이 원래 스키마 그대로이다

</details>

<details>
<summary><strong><code>SCH-UPD-30</code></strong> 언어 목록을 비우거나 허용되지 않는 문자가 든 언어 코드는 저장할 수 없다</summary>

- **전제**: `config.dev`가 `true`이고 초기 스키마 파일이 있다
- **행동**: 빈 배열 `[]`, 빈 문자열 `[""]`, 공백만 있는 `["   "]`, 공백이 섞인 `["ko kr"]`, 제어 문자가 든 `["ko\u0000"]`·`["ko\u001f"]`·`["ko\u007f"]`·`["ko\u009f"]`, `/`·`\`가 든 `["ko/kr"]`·`["ko\\kr"]`을 `locales`로 넣어 `schema.update`를 실행한다
- **결과**:
  - `SCH-UPD-30.1` 모든 호출이 `BAD_REQUEST` 오류를 던진다
  - `SCH-UPD-30.2` `schema.get`과 스키마 파일이 원래 스키마 그대로이다

</details>

<details>
<summary><strong><code>SCH-UPD-31</code></strong> 대소문자만 다른 중복 언어 코드는 저장할 수 없고 유효한 대소문자 표기는 그대로 유지된다</summary>

- **전제**: `config.dev`가 `true`이고 초기 스키마 파일이 있다
- **행동**: 유효한 대소문자 혼합 목록 `["ko", "zh-Hans", "pt-BR"]`로 `schema.update`를 실행한 뒤, 중복된 `["ko", "ko"]`와 대소문자만 다른 `["en-US", "en-us"]`로 `schema.update`를 실행한다
- **결과**:
  - `SCH-UPD-31.1` 유효한 `["ko", "zh-Hans", "pt-BR"]` 호출은 대소문자를 바꾸지 않고 그대로 반환하고 저장한다
  - `SCH-UPD-31.2` 중복된 `locales` 호출은 모두 `BAD_REQUEST` 오류를 던진다
  - `SCH-UPD-31.3` 거절된 뒤 `schema.get`과 스키마 파일의 `locales`가 `["ko", "zh-Hans", "pt-BR"]` 그대로이다

</details>

<details>
<summary><strong><code>SCH-UPD-33</code></strong> 내가 읽어 둔 뒤 다른 곳에서 컬렉션·필드·분기·하위 필드 순서가 바뀐 스키마는 덮어쓸 수 없다</summary>

- **전제**: `config.dev`가 `true`이고 `posts`·`tags` 컬렉션, `posts`의 `title`·`summary` 필드, `a`·`b` 분기와 각 분기에 `x`·`y` 하위 필드를 둔 조건부 필드가 적용된 초기 스키마를 읽어 두었다
- **행동**: 다른 호출이 ① 컬렉션 순서(`tags`, `posts`), ② `posts` 필드 순서(`summary`, `title`), ③ 조건부 분기 순서(`b`, `a`), ④ 분기 하위 필드 순서(`y`, `x`)를 각각 바꿔 저장할 때마다, 직전 순서의 스키마를 `expected`로 넣어 `schema.update`를 실행한다
- **결과**:
  - `SCH-UPD-33.1` 네 호출 모두 `CONFLICT` 오류를 던진다
  - `SCH-UPD-33.2` 각 거절 뒤 `schema.get`과 스키마 파일의 키 순서가 먼저 저장된 순서와 같다

</details>

<details>
<summary><strong><code>SCH-UPD-35</code></strong> 허용 목록 밖의 문자열·빈 문자열·상속 속성 이름·비문자열은 컬렉션 아이콘으로 저장할 수 없다</summary>

- **전제**: `config.dev`가 `true`이고 `posts` 컬렉션이 있는 초기 스키마 파일이 있다
- **행동**: `posts.icon`에 `"unknown-icon"`, `""`, `"../file-text"`, `"toString"`, `"__proto__"`, 숫자 `123`을 각각 넣어 `schema.update`를 실행한다
- **결과**:
  - `SCH-UPD-35.1` 여섯 호출 모두 `BAD_REQUEST` 오류를 던진다
  - `SCH-UPD-35.2` 각 거절 뒤 `schema.get`과 스키마 파일이 원래 스키마 그대로이다

</details>

<details>
<summary><strong><code>SCH-UPD-38</code></strong> 스키마 스냅샷 생성도 허용 목록 밖의 컬렉션 아이콘을 거절한다</summary>

- **전제**: `posts.icon`에 허용 목록 밖 문자열(`"unknown-icon"`)과 비문자열(`123`)을 넣은 스키마가 준비되어 있다
- **행동**: 각 스키마로 `snapshotOf`를 호출한다
- **결과**:
  - `SCH-UPD-38.1` 두 호출 모두 `BAD_REQUEST` 오류를 던진다

</details>

<details>
<summary><strong><code>SCH-UPD-36</code></strong> 내가 읽어 둔 뒤 다른 곳에서 컬렉션 아이콘이 먼저 바뀐 스키마는 덮어쓸 수 없다</summary>

- **전제**: `config.dev`가 `true`이고 `posts` 컬렉션의 `icon`이 이미 `"book-open"`으로 저장된 스키마 파일이 있다
- **행동**: 이전 기준(`icon` 없음)을 `expected.collections`로 넘기며 `posts.icon`을 `"rocket"`으로 바꾸는 `schema.update`를 실행한다
- **결과**:
  - `SCH-UPD-36.1` `CONFLICT` 오류를 던진다
  - `SCH-UPD-36.2` `schema.get`과 스키마 파일의 `posts.icon`이 `"book-open"` 그대로이다

</details>

## 3. 설정 조회 (`config.get`)

### 핵심 요구사항

<details>
<summary><strong><code>CFG-GET-1</code></strong> 현재 사이트 설정을 돌려준다</summary>

- **전제**: 초기 설정으로 엔진이 생성되어 있다
- **행동**: `config.get`을 실행한다
- **결과**:
  - `CFG-GET-1.1` 현재 사이트 설정을 돌려준다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>CFG-GET-2</code></strong> 조회해서 받은 설정을 고쳐도 운영 서버가 개발 모드로 바뀌지 않는다</summary>

- **전제**: `config.dev`가 `false`인 설정으로 엔진이 생성되어 있고, 앞서 `config.get`이 돌려준 객체의 `dev`를 `true`로 바꿔 두었다
- **행동**: 새 `name`으로 `config.update`를 실행한다
- **결과**:
  - `CFG-GET-2.1` `FORBIDDEN` 오류를 던진다
  - `CFG-GET-2.2` 다시 `config.get`을 실행하면 `dev`가 `false` 그대로이다

</details>

<details>
<summary><strong><code>CFG-GET-3</code></strong> <code>preview</code>가 설정된 사이트에서는 <code>config.get</code>이 <code>preview</code> 사본과 <code>previewCollections</code>를 함께 돌려주고, JSON 직렬화 결과에서는 <code>preview</code>를 제외해 콜백을 실행하지 않으며, 미설정 사이트에서는 두 키를 생략한다</summary>

- **전제**: 문자열과 함수가 섞인 `preview`({ `post: "/posts/:slug"`, `memo: (entry) => ...`, `toJSON: spyFn`, `ignored: undefined` })를 가진 엔진과 `preview`가 없는 엔진이 각각 생성되어 있다
- **행동**: 두 엔진에서 `config.get`을 실행하고, 반환값에 `JSON.stringify`를 실행한 뒤 반환된 `preview` 객체와 `previewCollections` 배열을 변경해 다시 `config.get`을 실행한다
- **결과**:
  - `CFG-GET-3.1` `preview`가 있는 엔진은 서버 호출자에게 원래 `preview` 매핑 사본(`toJSON` 포함)과 `previewCollections`(`["post", "memo", "toJSON"]`, 값이 `string`·`function`이 아닌 키 제외)를 돌려준다
  - `CFG-GET-3.2` 반환된 `preview`나 `previewCollections`를 고친 뒤 다시 `config.get`을 실행해도 원래 설정 그대로이다
  - `CFG-GET-3.3` `preview`가 없는 엔진은 반환 객체에 `preview`와 `previewCollections` 키가 존재하지 않는다
  - `CFG-GET-3.4` `JSON.stringify`를 실행해도 `toJSON` 콜백이 호출되지 않고 결과 JSON에 `previewCollections`가 포함되며 `preview` 키는 제외된다

</details>

## 4. 설정 수정 (`config.update`)

### 핵심 요구사항

<details>
<summary><strong><code>CFG-UPD-1</code></strong> 개발 서버에서 사이트 이름을 바꾸고 설정 파일에 기록한다</summary>

- **전제**: `config.dev`가 `true`이고 초기 설정 파일이 있다
- **행동**: 새 `name`으로 `config.update`를 실행한다
- **결과**:
  - `CFG-UPD-1.1` 반환값의 `name`이 새 `name`이다
  - `CFG-UPD-1.2` `config.get`을 실행하면 `name`만 새 `name`으로 바뀐 설정을 돌려준다
  - `CFG-UPD-1.3` 설정 파일의 `name`이 새 `name`으로 바뀐다
  - `CFG-UPD-1.4` 설정 파일에서 `name`을 제외한 나머지 내용은 그대로이다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>CFG-UPD-2</code></strong> 개발 서버가 아니면 사이트 설정을 수정할 수 없다</summary>

- **전제**: `config.dev`가 `false`이고 초기 설정 파일이 있다
- **행동**: 새 `name`으로 `config.update`를 실행한다
- **결과**:
  - `CFG-UPD-2.1` `FORBIDDEN` 오류를 던진다
  - `CFG-UPD-2.2` `config.get`을 실행하면 원래 설정 그대로이다
  - `CFG-UPD-2.3` 설정 파일의 내용은 원래 그대로이다

</details>

<details>
<summary><strong><code>CFG-UPD-3</code></strong> 트랜잭션이 실패해 롤백되면 설정과 설정 파일은 바뀌지 않는다</summary>

- **전제**: `config.dev`가 `true`이고 초기 설정 파일이 있다
- **행동**: `transaction` 안에서 새 `name`으로 `config.update`를 실행한 뒤 오류를 던져 롤백시킨다
- **결과**:
  - `CFG-UPD-3.1` 롤백된 뒤 `config.get`을 실행하면 원래 설정 그대로이다
  - `CFG-UPD-3.2` 설정 파일의 내용은 원래 그대로이다

</details>

<details>
<summary><strong><code>CFG-UPD-4</code></strong> 드라이런으로 실행하면 설정과 설정 파일은 바뀌지 않는다</summary>

- **전제**: `config.dev`가 `true`이고 초기 설정 파일이 있다
- **행동**: `dryRun` 안에서 새 `name`으로 `config.update`를 실행한다
- **결과**:
  - `CFG-UPD-4.1` `dryRun`이 끝난 뒤 `config.get`을 실행하면 원래 설정 그대로이다
  - `CFG-UPD-4.2` 설정 파일의 내용은 원래 그대로이다

</details>

<details>
<summary><strong><code>CFG-UPD-5</code></strong> 큰따옴표가 들어간 사이트 이름으로 바꾼 뒤 다시 이름을 바꿔도 설정 파일이 깨지지 않는다</summary>

- **전제**: `config.dev`가 `true`이고 초기 설정 파일이 있다
- **행동**: 큰따옴표(`"`)가 포함된 `name`으로 `config.update`를 실행한 뒤 다시 일반 `name`으로 `config.update`를 실행한다
- **결과**:
  - `CFG-UPD-5.1` 설정 파일의 `name`이 마지막에 전달한 `name`으로 깔끔하게 기록되고 이전 이름의 조각이 남지 않는다

</details>

<details>
<summary><strong><code>CFG-UPD-6</code></strong> 사이트 이름을 빈 문자열로 바꿀 수 없다</summary>

- **전제**: `config.dev`가 `true`이고 초기 설정 파일이 있다
- **행동**: 빈 문자열 `name: ""`로 `config.update`를 실행한다
- **결과**:
  - `CFG-UPD-6.1` `BAD_REQUEST` 오류를 던진다
  - `CFG-UPD-6.2` `config.get`을 실행하면 원래 설정 그대로이다

</details>

<details>
<summary><strong><code>CFG-UPD-7</code></strong> 사이트 이름을 바꿔도 플러그인 이름은 그대로다</summary>

- **전제**: `config.dev`가 `true`이고, 플러그인 객체의 `name`이 사이트 `name`보다 앞에 적힌 설정 파일이 있다
- **행동**: 새 `name`으로 `config.update`를 실행한다
- **결과**:
  - `CFG-UPD-7.1` 설정 파일의 플러그인 `name`은 원래 그대로이다
  - `CFG-UPD-7.2` 설정 파일의 사이트 `name`이 새 이름으로 바뀐다

</details>

<details>
<summary><strong><code>CFG-UPD-8</code></strong> 개발 서버에서 사이트 이름을 동시에 두 번 바꿔도 설정 파일이 깨지지 않고 조회 결과와 일치한다</summary>

- **전제**: `config.dev`가 `true`이고 초기 설정 파일이 있다
- **행동**: 같은 엔진에서 `"가 사이트"`와 `"나 사이트"`로 `config.update`를 동시에 실행한다
- **결과**:
  - `CFG-UPD-8.1` 두 호출 모두 오류 없이 끝난다
  - `CFG-UPD-8.2` `config.get`의 `name`은 `"가 사이트"` 또는 `"나 사이트"` 중 하나이다
  - `CFG-UPD-8.3` 설정 파일의 사이트 `name`이 `config.get`의 `name`과 같고 파일 나머지 내용은 깨지지 않는다

</details>

<details>
<summary><strong><code>CFG-UPD-9</code></strong> 설정 파일에 사이트 이름이 글자 그대로 적혀 있지 않으면 이름을 바꿀 수 없다</summary>

- **전제**: `config.dev`가 `true`이고 사이트 `name`이 문자열 리터럴이 아닌 변수 참조로 적힌 설정 파일이 있다
- **행동**: 새 `name`으로 `config.update`를 실행한다
- **결과**:
  - `CFG-UPD-9.1` `BAD_REQUEST` 오류를 던진다
  - `CFG-UPD-9.2` `config.get`이 원래 설정 그대로이다
  - `CFG-UPD-9.3` 설정 파일의 내용이 원래 그대로이다

</details>

<details>
<summary><strong><code>SCH-UPD-39</code></strong> 저장 의미를 파괴하거나 재해석하는 스키마 변경은 사본 버전만 무효화하고 날짜를 보존한다</summary>

- **전제**: `posts`의 미발행·발행됨·바뀜 글, 번역·휴지통 사본(대상 필드 빈 글 포함), 별개 `notes` 컬렉션이 있고 이전 값·날짜·버전·발행 상태를 읽었다.
- **행동**: 각 독립 실행에서 `posts`의 필드·조건부 분기/경로·본문 제거, 호환되지 않는 필드 종류(물리 열이 같은 text→select 포함)·단건/다건·관계 대상 변경 등 저장 의미를 파괴 또는 재해석하는 변경을 `schema.update`로 적용한다.
- **결과**:
  - `SCH-UPD-39.1` 영향받은 컬렉션 세대(epoch)가 새 값이고 남은 모든 사본의 조회 버전이 달라진다.
  - `SCH-UPD-39.2` 모든 남은 사본의 수정 시각 및 각 언어의 발행 상태는 변경 전과 같다.
  - `SCH-UPD-39.3` 각 언어의 사본 존재 여부·`status`·`published_at`·`created_at`은 변경 전과 같다.
  - `SCH-UPD-39.4` 변경하지 않은 필드·본문·슬러그 및 기존 정리 대상이 아닌 연결 값은 원래대로 남는다.
  - `SCH-UPD-39.5` 다른 컬렉션의 사본 행과 버전은 변경 전과 같다.
  - `SCH-UPD-39.6` DB에 기록된 저장 의미가 실제 적용된 변경 뒤의 정의와 같다.
  - `SCH-UPD-39.7` 스키마 변경만으로 각 남은 사본 자체의 revision과 동기화 표식은 갱신되지 않는다.

</details>

<details>
<summary><strong><code>SCH-UPD-40</code></strong> 필드나 연결 경로를 없앴다가 다시 만들더라도 변경 전에 검토한 저장·발행·취소는 실행되지 않는다</summary>

- **전제**: 저장 의미가 기록된 DB의 글에서 필드 값 또는 다건 관계 경로 값이 있던 작업본과 발행본의 버전(`expected_version`·`expected_published_version`)을 읽어 두었다.
- **행동**: 필드를 삭제한 뒤 같은 키로 다시 추가, 호환되지 않는 종류로 바꾼 뒤 원래 종류로 복귀, 또는 다른 다건 필드가 같은 관계 대상 열을 공유하는 조건부/다건 관계 경로를 제거 또는 변경한 뒤 복귀한다. 최신 스키마를 사용하는 클라이언트에서 변경 전 버전과 유효한 형식으로 각각 `entries.update`·`entries.publish`·`entries.unpublish`를 요청한다.
- **결과**:
  - `SCH-UPD-40.1` 세 요청 모두 `CONFLICT` 오류를 던진다.
  - `SCH-UPD-40.2` 각 요청 직전 최신 작업본·발행본 행과 다건 연결 행이 그대로이며 스키마 정리로 비워진 필드·경로 값이 되살아나지 않는다.
  - `SCH-UPD-40.3` 각 요청 직전 해당 글의 `media_uses`가 그대로이다.
  - `SCH-UPD-40.4` 최신 버전을 새로 읽어 유효한 값으로 같은 작업을 실행하는 독립 대조 요청은 정상 성공한다.

</details>

<details>
<summary><strong><code>SCH-UPD-41</code></strong> 표시에만 쓰는 스키마 수정과 같은 저장 의미의 반복 실행은 기존 사본을 새 버전으로 만들지 않는다</summary>

- **전제**: 저장 의미를 이미 기록한 DB에 여러 언어의 작업본과 발행본이 있다.
- **행동**: 컬렉션·필드 표시 이름·설명·아이콘, 컬렉션·필드·분기·하위 필드 및 선택지의 표시 순서만 바꾸거나, `false`인 선택 속성을 생략한 동등한 정의로 바꾸거나, 동일 스키마/언어 목록만 바꾼 스키마를 저장한다.
- **결과**:
  - `SCH-UPD-41.1` 각 실행 뒤 모든 기존 사본 행이 변경 전과 같다.
  - `SCH-UPD-41.2` 기록된 컬렉션별 저장 의미가 변경 전과 같다.
  - `SCH-UPD-41.3` 스키마 조회 결과와 스키마 파일에는 요청한 표시·순서·언어 변경이 정상 반영된다.

</details>

<details>
<summary><strong><code>SCH-UPD-42</code></strong> 스키마 변경이 먼저 커밋되면 잠금을 기다린 이전 버전의 저장·발행·취소도 거절된다</summary>

- **전제**: 지원되는 최종적으로 같은 물리 열을 사용하는 스키마의 글을 읽어 둔 이전 버전이 있고, 같은 DB의 독립 연결 두 개가 있다. 필드 제거 후 재추가 또는 열 구조가 같은 저장 의미 변경(예: `text`→`select`)이 가능하다.
- **행동**: 각 요청 종류(`entries.update`, `entries.publish`, `entries.unpublish`)에 대해 독립 실행한다. 첫 연결의 스키마 변경 트랜잭션이 아직 커밋되지 않은 시점에 두 번째 연결에서 유효한 이전 버전의 요청을 시작해 PostgreSQL의 실제 lock wait를 관측한 뒤 첫 연결을 커밋한다(시간 지연으로 경합을 가정하지 않는다).
- **결과**:
  - `SCH-UPD-42.1` 스키마 변경이 정상 커밋된다.
  - `SCH-UPD-42.2` 잠금을 기다린 이전 검토 버전의 요청은 `CONFLICT`를 던진다.
  - `SCH-UPD-42.3` 변경 뒤의 작업본·발행본·다건 연결 행(없으면 없음)이 두 번째 요청으로 바뀌지 않는다.

</details>

<details>
<summary><strong><code>SCH-UPD-43</code></strong> 글 저장이 먼저 커밋되면 스키마 변경은 그 저장 결과를 기준으로 사본 버전을 갱신한다</summary>

- **전제**: 기존 필드의 값을 지울 스키마 변경과 해당 글의 유효한 버전의 저장 요청이 있고, 동일 DB의 독립 연결 두 개가 있다.
- **행동**: 첫 연결에서 글을 실제 저장한 뒤 커밋을 잠시 보류하고, 다른 연결에서 필드를 없애는 스키마 변경을 요청한다. PostgreSQL의 실제 lock wait를 관측한 뒤 첫 연결을 커밋한다.
- **결과**:
  - `SCH-UPD-43.1` 먼저 시작한 글 저장이 성공한다.
  - `SCH-UPD-43.2` 스키마 변경도 그 뒤에 정상 커밋되고 해당 필드는 없는 상태이다.
  - `SCH-UPD-43.3` 남은 작업본의 버전은 성공한 저장 결과와 다르고 수정 시각은 그 저장 직후와 같다.
  - `SCH-UPD-43.4` 변경하지 않은 필드에 먼저 저장한 값이 그대로 남는다.

</details>

<details>
<summary><strong><code>SCH-UPD-44</code></strong> 스키마 수정의 롤백·드라이런·파일 저장 실패는 사본 버전과 저장 의미 기록도 되돌린다</summary>

- **전제**: 저장 의미가 기록되어 있고 영향 받을 글 사본에 값이 있는 DB에서, DB 구조·사본 행·다건 연결·저장 의미·스키마 파일을 변경 전에 읽어 두었다.
- **행동**: 저장 의미 변경을 각각 트랜잭션 안에서 실행한 뒤 실패시킴, `dryRun`으로 실행함, 실제 스키마 파일 쓰기가 실패하도록 실행함의 독립적인 경우로 시도한다.
- **결과**:
  - `SCH-UPD-44.1` 실패하는 호출은 오류를 던진다.
  - `SCH-UPD-44.2` DB 테이블 구조와 사본 행(시각 포함)이 각각 변경 전과 같다.
  - `SCH-UPD-44.3` 다건 연결 및 미디어 사용처가 변경 전과 같다.
  - `SCH-UPD-44.4` DB의 저장 의미 기록과 컬렉션 세대가 변경 전과 같다.
  - `SCH-UPD-44.5` 스키마 조회 결과와 스키마 파일이 변경 전과 같다.

</details>

<details>
<summary><strong><code>SCH-UPD-45</code></strong> 저장 의미가 호환되는 추가와 검증 규칙 변경은 기존 사본 버전을 무효화하지 않는다</summary>

- **전제**: 기존 작업본과 발행본의 버전을 읽어 두었다.
- **행동**: 각 독립 실행에서 선택적 필드·본문·분기·선택지 추가, 저장된 값을 삭제 또는 재해석하지 않는 검증 규칙(required/max, 저장 구조가 같은 선택지 추가·삭제 등, 강화·완화) 변경을 적용한다. 이전의 version을 사용해 변경 후 유효한 값과 유효하지 않은 값을 별도로 저장하고, 새 required가 비어 있는 초안도 발행한다.
- **결과**:
  - `SCH-UPD-45.1` DB의 저장 의미 기록은 실제 적용한 새 정의와 같다.
  - `SCH-UPD-45.2` 기존 사본 버전과 컬렉션 세대가 그대로이다.
  - `SCH-UPD-45.3` 기존 사본의 수정 시각과 발행 상태가 그대로이다.
  - `SCH-UPD-45.4` 변경 뒤 정의에 유효한 값의 이전 버전 저장은 성공한다.
  - `SCH-UPD-45.5` 새 검증 규칙(max/enum 등)에 위배되는 내용 저장은 `BAD_REQUEST`이다.
  - `SCH-UPD-45.6` 새 필수값이 비어 있는 초안의 발행은 `BAD_REQUEST`이다.
  - `SCH-UPD-45.7` 거절된 호출 직전의 사본·연결 값이 그대로이다.

</details>

<details>
<summary><strong><code>SCH-UPD-46</code></strong> 오래 실행 중인 엔진은 호환되는 공개 조회를 유지하고 안전하지 않은 편집 요청을 거절한다</summary>

- **전제**: 같은 DB를 사용하는 별도의 두 엔진 실행 컨텍스트와 이전 글 사본이 있고, 첫 엔진에서 실제 컬렉션 저장 의미를 변경한다. 저장 의미를 파괴하는 변경과 epoch가 그대로인 호환 필드 추가·validation-only 변경을 각각 준비한다.
- **행동**: 업데이트된 저장 의미를 아직 반영하지 않은 두 번째 엔진에서 동일 대상을 공개 및 작업본 `get/list`, 번역 상태 조회로 읽고 `update/publish/unpublish`를 각각 요청한다. 변경을 반영한 엔진에서 같은 유효한 정상 요청도 실행한다.
- **결과**:
  - `SCH-UPD-46.1` 이전 스키마 엔진은 저장 의미가 호환되지 않는 공개 조회와, 현재 정의와 다른 작업본·번역 조회 및 쓰기를 각각 `CONFLICT`로 거절하고 삭제된 동적 열을 읽는 DB 오류를 외부에 노출하지 않는다.
  - `SCH-UPD-46.2` 거절된 이전 엔진 요청은 사본·연결·컬렉션 세대를 바꾸지 않는다.
  - `SCH-UPD-46.3` 새 정의를 쓰는 엔진에서 최신 버전과 유효한 값의 정상 요청은 성공한다.
  - `SCH-UPD-46.4` 호환되는 추가·validation-only 변경 뒤 옛 엔진의 공개 get/list는 기존에 알던 필드·본문·관계·날짜 및 실제 발행본의 상태를 정상적으로 반환한다.

</details>
