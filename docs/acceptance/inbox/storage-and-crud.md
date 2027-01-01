# `storage-and-crud` 인수 조건 (1단계)

[`docs/refactor/inbox.md`](../../refactor/inbox.md) 2~5.3절(초기 스키마 `0001-initial`, `inbox.create`·`get`·`list`·`tags`·`update`·`delete`, `onEvent` 정리, 1단계 `inboxOf`)의 인수 조건이다. `inbox.promote`와 `inbox.fetchLink`는 2단계(`promote-and-link.md`)에서 다룬다.

| 기능 | 하는 일 | 주요 거절 |
|---|---|---|
| 초기 스키마 (`0001-initial`) | `search_path`를 바꾸지 않고 전용 `inbox` 스키마에 `inbox.items`·`inbox.item_entries` 테이블과 기본 키·외래 키·체크 제약·색인을 만든다 | 빈 조각(`23514`), `link_url` 없는 링크 메타(`23514`), 잘못된 상태(`23514`) 저장 금지 |
| 생성 (`inbox.create`) | 제목·링크·본문 중 하나 이상이 있는 조각을 저장(`storage` 미설정 포함)하고 태그·공백·빈 본문 정규화, `media_uses` 색인, 활성 글 연결(중복 제거)을 한 트랜잭션으로 처리한다 | 빈 조각·허용되지 않은 URL·태그/본문 위반·비활성 미디어/글 연결 `BAD_REQUEST` |
| 조회 · 목록 · 태그 (`inbox.get` · `list` · `tags`) | 단건 상세(`body` 포함/생략), `REPEATABLE READ` 경량 요약 목록(`excerpt`·`preview_media_id`·필터·검색·고정 먼저 정렬·페이지네이션), 상태별 태그 집계를 조회한다 | 잘못된 입력·`collection`/`entry_id` 단독 지정 `BAD_REQUEST`, 없는 조각 `NOT_FOUND` |
| 수정 (`inbox.update`) | 단건 부분 수정(낙관적 잠금·링크/본문/글 연결 교체·글마다 사용함 표시·고정과 해제·`media_uses` 동기화·실제 변경 시만 `updated_at` 전진)과 다건 상태 일괄 변경(중복 제거·원자적 잠금)을 처리한다. 보관하면 고정이 풀린다 | 빈 조각·보관한 조각 고정·단/다건 혼합·잘못된 입력·삭제된 미디어 본문 재저장 `BAD_REQUEST`, 없는 조각 `NOT_FOUND`, `expected_updated_at` 불일치 `CONFLICT` |
| 삭제 (`inbox.delete`) | 단건 또는 다건 조각(중복 제거)과 연결 행·`media_uses`를 원자적으로 삭제하고 `undefined`를 돌려준다(미디어 행과 스토리지 파일은 유지) | 잘못된 입력 `BAD_REQUEST`, 없는 조각 포함 시 전체 `NOT_FOUND` |
| 이벤트 정리 · 헬퍼 (`onEvent` · `inboxOf`) | 글·폴더 영구 삭제(`trash.delete`)와 컬렉션 제거(`schema.update`) 시 고아 연결만 정리(재생 성된 같은 이름 컬렉션의 새 연결 보존)하고 `updated_at`을 갱신한다. `inboxOf`는 실행 문맥별 1단계 작업을 노출한다 | `inbox()` 미등록 엔진 `BAD_REQUEST`, 정리 오류는 `onError`로 격리하고 후속 이벤트 계속 처리 |

---

## 1. 초기 스키마 (`0001-initial`)

### 핵심 요구사항

<details>
<summary><strong><code>INB-SCH-1</code></strong> 첫 마이그레이션이 <code>inbox</code> 스키마에 조각과 글 연결 테이블과 제약·색인을 만든다</summary>

- **전제**: 코어 마이그레이션(`@monti-cms/core`)이 적용된 데이터베이스가 있다
- **행동**: `migrateMonti({ db, schema, config: { name, plugins: [inbox()] } })`를 실행한다
- **결과**:
  - `INB-SCH-1.1` `inbox` 스키마의 테이블 목록이 `item_entries`, `items` 두 개이다
  - `INB-SCH-1.2` `inbox.items` 테이블에 `id`(`uuid` 기본 키), `title`(`text`), `link_url`(`text`), `link_title`(`text`), `link_description`(`text`), `link_image`(`text`), `link_site_name`(`text`), `body`(`jsonb`), `tags`(`text[]`, `NOT NULL`, 기본값 `'{}'`), `status`(`text`, `NOT NULL`, 기본값 `'inbox'`), `pinned_at`(`timestamp(3) with time zone`), `created_at`(`timestamp(3) with time zone`, `NOT NULL`), `updated_at`(`timestamp(3) with time zone`, `NOT NULL`) 열이 있다
  - `INB-SCH-1.3` `inbox.items`에 `(status, pinned_at DESC NULLS LAST, created_at DESC, id DESC)`, `(status, pinned_at DESC NULLS LAST, updated_at DESC, id DESC)`, `GIN (tags)` 색인이 있다
  - `INB-SCH-1.4` `inbox.item_entries`에 `item_id`(`uuid`), `collection`(`text`), `entry_id`(`uuid`), `used_at`(`timestamp(3) with time zone`), `created_at`(`timestamp(3) with time zone`) 열과 `(item_id, collection, entry_id)` 기본 키가 있다
  - `INB-SCH-1.5` `inbox.item_entries.item_id`에 `inbox.items(id)`를 가리키는 `ON DELETE CASCADE` 외래 키가 있다
  - `INB-SCH-1.6` `inbox.item_entries`에 `(collection, entry_id)` 색인이 있다
  - `INB-SCH-1.7` 실행 전후 DB의 `search_path`가 그대로 유지된다
  - `INB-SCH-1.8` `migrations` 테이블에 `("@monti-cms/inbox", "0001-initial")`이 기록된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>INB-SCH-2</code></strong> 내용이 비어 있는 조각은 DB에 직접 넣을 수 없다</summary>

- **전제**: `0001-initial`이 적용된 DB가 있다
- **행동**: 유효한 `id`와 함께 `title`·`link_url`·`body`가 모두 `null`인 행을 `inbox.items`에 직접 삽입한다
- **결과**:
  - `INB-SCH-2.1` DB 체크 제약 오류(`23514`)로 실패한다

</details>

<details>
<summary><strong><code>INB-SCH-3</code></strong> 주소 없이 링크 메타만 있는 조각은 DB에 직접 넣을 수 없다</summary>

- **전제**: `0001-initial`이 적용된 DB가 있다
- **행동**: 유효한 `id`와 `title`을 주고 `link_url`은 `null`, `link_title`은 `"제목"`인 행을 `inbox.items`에 직접 삽입한다
- **결과**:
  - `INB-SCH-3.1` DB 체크 제약 오류(`23514`)로 실패한다

</details>

<details>
<summary><strong><code>INB-SCH-4</code></strong> 허용되지 않은 상태값은 DB에 직접 넣을 수 없다</summary>

- **전제**: `0001-initial`이 적용된 DB가 있다
- **행동**: 유효한 `id`와 `title`을 주고 `status`가 `"draft"`인 행을 `inbox.items`에 직접 삽입한다
- **결과**:
  - `INB-SCH-4.1` DB 체크 제약 오류(`23514`)로 실패한다

</details>

---

## 2. 생성 (`inbox.create`)

### 핵심 요구사항

<details>
<summary><strong><code>INB-CRT-1</code></strong> 스토리지 없는 엔진에서도 링크만 있어도 조각을 저장할 수 있고 기본 상태는 인박스다</summary>

- **전제**: `storage` 없이 `inbox()` 플러그인이 등록된 엔진이 있다
- **행동**: `{ link: { url: "https://example.com/post", title: "참고 글" } }`로 `inbox.create`를 실행한다
- **결과**:
  - `INB-CRT-1.1` 반환값의 `id`가 소문자 UUID이다
  - `INB-CRT-1.2` 반환값이 `{ title: null, link: { url: "https://example.com/post", title: "참고 글", description: null, image: null, site_name: null }, excerpt: null, preview_media_id: null, has_body: false, tags: [], status: "inbox", entries: [] }`와 일치하고 `body` 키가 없다
  - `INB-CRT-1.3` `inbox.items` 테이블에 같은 `id`의 행이 저장된다

</details>

<details>
<summary><strong><code>INB-CRT-2</code></strong> 제목이나 본문만으로도 조각을 만들 수 있고 공백 제목과 빈 본문은 비어 있는 것으로 정리된다</summary>

- **전제**: `inbox()` 플러그인이 등록된 엔진이 있다
- **행동**: `title: "  아이디어  "`, `body: { blocks: [] }`, `status: "archived"`로 `inbox.create`를 실행한다
- **결과**:
  - `INB-CRT-2.1` 반환값의 `title`이 `"아이디어"`, `status`가 `"archived"`, `has_body`가 `false`이다
  - `INB-CRT-2.2` 반환값에 `body` 키가 없다

</details>

<details>
<summary><strong><code>INB-CRT-3</code></strong> 조각 생성 시 태그 공백·중복과 글 연결 중복이 정리되어 저장된다</summary>

- **전제**: `inbox()` 플러그인이 등록된 엔진에 활성 글 하나가 있다
- **행동**: 유효한 `title`, 태그 `["  설계 ", "AI", "설계"]`, 같은 글(대문자·소문자 UUID 혼합)을 두 번 넣은 `entries`로 `inbox.create`를 실행한다
- **결과**:
  - `INB-CRT-3.1` 반환값의 `tags`가 `["설계", "AI"]`이다
  - `INB-CRT-3.2` 반환값의 `entries`에 소문자 UUID로 정규화된 글 연결 하나만 들어 있다
  - `INB-CRT-3.3` `inbox.item_entries` 테이블에 해당 연결 행이 한 건 저장된다

</details>

<details>
<summary><strong><code>INB-CRT-4</code></strong> 본문에 미디어를 담아 조각을 만들면 코어 미디어 사용처에 인박스 출처로 기록된다</summary>

- **전제**: `storage`가 설정된 엔진에 활성 미디어 하나가 있다
- **행동**: 그 미디어를 가리키는 `image` 블록이 담긴 `body`만으로 `inbox.create`를 실행한다
- **결과**:
  - `INB-CRT-4.1` 반환값의 `has_body`가 `true`이고 `preview_media_id`가 그 미디어 ID이다
  - `INB-CRT-4.2` `media.get`으로 그 미디어를 조회하면 `uses`에 `{ source_kind: "inbox", source_id: 반환 id, field_path: "body" }`가 포함된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>INB-CRT-5</code></strong> 제목·링크·본문이 모두 비어 있는 조각은 만들 수 없다</summary>

- **전제**: `inbox()` 플러그인이 등록된 엔진이 있다
- **행동**: 빈 객체 `{}`, 공백 `title: "   "`, 빈 본문 `body: { blocks: [] }`로 `inbox.create`를 호출한다
- **결과**:
  - `INB-CRT-5.1` 각 호출이 `BAD_REQUEST` 오류를 던진다
  - `INB-CRT-5.2` `inbox.items` 테이블이 비어 있다

</details>

<details>
<summary><strong><code>INB-CRT-6</code></strong> 허용되지 않은 주소 형식이나 제어 문자·길이 초과 주소로는 조각을 만들 수 없다</summary>

- **전제**: `inbox()` 플러그인이 등록된 엔진이 있다
- **행동**: `link.url`에 `javascript:`·상대 경로·제어 문자·2,049자 문자열을 주거나, 유효한 `link.url`과 함께 `link.image`에 같은 잘못된 주소를 주어 `inbox.create`를 호출한다
- **결과**:
  - `INB-CRT-6.1` 각 호출이 `BAD_REQUEST` 오류를 던진다
  - `INB-CRT-6.2` `inbox.items` 테이블이 비어 있다

</details>

<details>
<summary><strong><code>INB-CRT-7</code></strong> 빈 태그나 개수·길이 상한을 넘긴 태그로는 조각을 만들 수 없다</summary>

- **전제**: `inbox()` 플러그인이 등록된 엔진이 있다
- **행동**: 유효한 `title`과 함께 공백만 있는 태그, 51자 태그, 서로 다른 31개 태그로 `inbox.create`를 호출한다
- **결과**:
  - `INB-CRT-7.1` 각 호출이 `BAD_REQUEST` 오류를 던진다
  - `INB-CRT-7.2` `inbox.items` 테이블이 비어 있다

</details>

<details>
<summary><strong><code>INB-CRT-8</code></strong> 본문 구조 규칙이나 중첩 깊이 한도를 어긴 본문으로는 조각을 만들 수 없다</summary>

- **전제**: `inbox()` 플러그인이 등록된 엔진이 있다
- **행동**: 등록되지 않은 블록 유형, 잘못된 미디어 UUID 속성, 33단계 중첩 블록이 담긴 `body`로 `inbox.create`를 호출한다
- **결과**:
  - `INB-CRT-8.1` 각 호출이 `BAD_REQUEST` 오류를 던진다
  - `INB-CRT-8.2` `inbox.items` 테이블이 비어 있다

</details>

<details>
<summary><strong><code>INB-CRT-9</code></strong> 없거나 휴지통에 있는 미디어는 새 조각 본문에 넣을 수 없다</summary>

- **전제**: `storage`가 설정된 엔진에 휴지통 미디어 하나와 존재하지 않는 UUID 하나가 있다
- **행동**: 휴지통 미디어 또는 없는 UUID를 가리키는 `body`로 `inbox.create`를 호출한다
- **결과**:
  - `INB-CRT-9.1` 각 호출이 `BAD_REQUEST` 오류를 던진다
  - `INB-CRT-9.2` `inbox.items` 테이블이 비어 있다
  - `INB-CRT-9.3` `media_uses` 테이블이 비어 있다

</details>

<details>
<summary><strong><code>INB-CRT-10</code></strong> 없거나 휴지통에 있는 글이나 존재하지 않는 컬렉션은 새 조각에 연결할 수 없다</summary>

- **전제**: `inbox()` 플러그인이 등록된 엔진에 휴지통 글 하나와 존재하지 않는 UUID 하나가 있다
- **행동**: 유효한 `title`과 함께 휴지통 글, 없는 글 UUID, 없는 컬렉션 이름을 `entries`로 주어 `inbox.create`를 호출한다
- **결과**:
  - `INB-CRT-10.1` 각 호출이 `BAD_REQUEST` 오류를 던진다
  - `INB-CRT-10.2` `inbox.items` 테이블이 비어 있다
  - `INB-CRT-10.3` `inbox.item_entries` 테이블이 비어 있다

</details>

<details>
<summary><strong><code>INB-CRT-11</code></strong> 새 조각에 글을 연결하는 도중 그 글이 휴지통으로 이동하거나 영구 삭제되어도 고아 연결이 남지 않는다</summary>

- **전제**: `inbox()` 플러그인이 등록된 엔진에 활성 글 하나가 있다
- **행동**: 유효한 `title`과 그 글을 담은 `inbox.create`와 그 글의 `trash.move`(이어서 `trash.delete` 및 `monti.flushEvents()`)를 동시에 실행한다
- **결과**:
  - `INB-CRT-11.1` `inbox.create`는 휴지통 이동 전에 성공하거나 `BAD_REQUEST` 오류로 거절된다
  - `INB-CRT-11.2` `trash.delete`와 `flushEvents`가 끝난 뒤 `inbox.item_entries`에 삭제된 글의 연결 행이 없다

</details>

---

## 3. 조회 · 목록 · 태그 (`inbox.get` · `inbox.list` · `inbox.tags`)

### 핵심 요구사항

<details>
<summary><strong><code>INB-GET-1</code></strong> 단건 조회는 본문과 글 연결을 포함한 전체 조각을 돌려주고 본문이 없으면 키를 생략한다</summary>

- **전제**: 본문과 글 연결이 있는 조각(본문 조각)과 링크만 있는 조각(링크 조각)이 저장되어 있다
- **행동**: 대문자 UUID로 본문 조각을, 소문자 UUID로 링크 조각을 각각 `inbox.get`으로 조회한다
- **결과**:
  - `INB-GET-1.1` 본문 조각 조회는 `body`와 `entries`를 포함한 전체 `InboxItem`을 돌려준다
  - `INB-GET-1.2` 링크 조각 조회 결과에는 `body` 키가 없다

</details>

<details>
<summary><strong><code>INB-LST-1</code></strong> 목록 조회는 본문 대신 앞부분 200자 발췌문과 첫 첨부 이미지 ID만 담은 요약을 돌려준다</summary>

- **전제**: 250자 텍스트와 외부 `src` 이미지 뒤에 중첩 블록 안 `attrs.mediaId` 이미지가 들어 있는 조각과, 200자가 넘는 `link.url` 문단 뒤에 메모 문단이 있는 조각이 있다
- **행동**: 인자 없이 `inbox.list()`를 실행한다
- **결과**:
  - `INB-LST-1.1` 반환 항목에 `body` 키가 없고 `has_body`가 `true`이다
  - `INB-LST-1.2` 첫 조각의 `excerpt`가 본문 텍스트의 정확한 앞부분 200자이다
  - `INB-LST-1.3` `preview_media_id`가 외부 이미지를 건너뛴 중첩 블록의 `attrs.mediaId`이다
  - `INB-LST-1.4` 둘째 조각의 `excerpt`는 `link.url`을 뺀 메모이다

</details>

<details>
<summary><strong><code>INB-LST-2</code></strong> 목록 조회는 정렬 기준·방향·페이지 크기·오프셋과 동률 보조 정렬을 지켜 같은 스냅샷에서 돌려준다</summary>

- **전제**: 생성 시각과 수정 시각 순서가 서로 다른 조각 셋(첫 조각이 나중에 수정되어 `updated_at`이 가장 최신)이 있다
- **행동**: ① `limit: 2, offset: 0` 기본 정렬(`created_at desc`), ② `sort: "updated_at", order: "asc"`로 각각 `inbox.list`를 실행한다
- **결과**:
  - `INB-LST-2.1` ① 호출의 `total`이 `3`이고 최신 생성 2건이 `created_at` 내림차순으로 반환된다
  - `INB-LST-2.2` ② 호출의 `total`이 `3`이고 `updated_at` 오름차순(동률 시 `id` 오름차순)으로 반환된다

</details>

<details>
<summary><strong><code>INB-LST-3</code></strong> 상태·태그·링크 유무·미디어 유무·연결된 글 조건으로 조각을 걸러 조회할 수 있다</summary>

- **전제**: `"inbox"`·`"archived"` 상태, 태그, 링크 유무, 첨부 미디어(`image` `mediaId` · `file` · `mediaIds` · 외부 `src`만 있는 이미지), 특정 글 연결이 서로 다른 조각들이 저장되어 있다
- **행동**: `status`, `tag`, `has_link: true/false`, `has_media: true/false`, `{ collection, entry_id }` 조건으로 각각 `inbox.list`를 실행한다
- **결과**:
  - `INB-LST-3.1` 각 필터 호출이 조건에 맞는 조각만 돌려주고 `total`이 일치한다
  - `INB-LST-3.2` `has_media: true`에는 `image`·`file`·`mediaId`/`mediaIds` 조각이 포함되고 `has_media: false`에는 그 외 조각만 포함된다

</details>

<details>
<summary><strong><code>INB-LST-4</code></strong> 검색어는 제목·링크·태그와 본문 인라인 텍스트를 대소문자 무시로 찾고 특수 문자를 일반 문자로 다룬다</summary>

- **전제**: 제목, `link_url`, `link_title`, `link_description`, 태그, 서식으로 나뉜 본문 인라인 텍스트, 표 셀 텍스트, 특수 문자(`%`, `_`, `\`)를 각각 담은 조각들이 있다
- **행동**: 각 대상 문자열과 블록 구조 키(`"paragraph"`), 표 셀 전용 문자열로 `inbox.list({ search })`를 실행한다
- **결과**:
  - `INB-LST-4.1` 제목·링크·태그·서식으로 이어진 본문 텍스트·특수 문자(`%`, `_`, `\`) 검색은 해당 조각을 대소문자 무시로 찾는다
  - `INB-LST-4.2` 블록 구조 키(`"paragraph"`)와 표 셀 전용 문자열 검색은 본문에 매칭되지 않는다

</details>

<details>
<summary><strong><code>INB-TAG-1</code></strong> 태그 목록 조회는 전체 또는 상태별 태그 사용 횟수를 많은 순으로 돌려준다</summary>

- **전제**: `"inbox"` 조각 둘(태그 `["설계", "AI"]`, `["설계"]`)과 `"archived"` 조각 하나(태그 `["AI", "회고"]`)가 있다
- **행동**: 인자 없이 `inbox.tags()`를 호출하고, `{ status: "inbox" }`로도 호출한다
- **결과**:
  - `INB-TAG-1.1` 전체 호출은 `[{ tag: "AI", count: 2 }, { tag: "설계", count: 2 }, { tag: "회고", count: 1 }]`을 돌려준다
  - `INB-TAG-1.2` `status: "inbox"` 호출은 `[{ tag: "설계", count: 2 }, { tag: "AI", count: 1 }]`을 돌려준다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>INB-GET-2</code></strong> 없는 조각을 조회하거나 잘못된 ID 형식으로 조회할 수 없다</summary>

- **전제**: `inbox()` 플러그인이 등록된 엔진이 있다
- **행동**: 존재하지 않는 UUID와 UUID가 아닌 문자열로 각각 `inbox.get`을 실행한다
- **결과**:
  - `INB-GET-2.1` 없는 UUID 조회는 `NOT_FOUND` 오류를 던진다
  - `INB-GET-2.2` 잘못된 ID 형식 조회는 `BAD_REQUEST` 오류를 던진다

</details>

<details>
<summary><strong><code>INB-LST-5</code></strong> 잘못된 필터·정렬·페이지·검색 입력이나 글 연결의 한쪽 값만으로는 목록을 조회할 수 없다</summary>

- **전제**: `inbox()` 플러그인이 등록된 엔진이 있다
- **행동**: `collection`만 지정, `entry_id`만 지정, 잘못된 `status`·`sort`·`order`, `limit: 0`·`201`·`1.5`, `offset: -1`·`2147483648`·`1.5`, `search: ""`·201자 문자열로 `inbox.list`를 호출하고, 잘못된 `status`로 `inbox.tags`를 호출한다
- **결과**:
  - `INB-LST-5.1` 모든 호출이 `BAD_REQUEST` 오류를 던진다

</details>

---

## 4. 수정 (`inbox.update`)

### 핵심 요구사항

<details>
<summary><strong><code>INB-UPD-1</code></strong> 단건 수정은 보낸 항목만 바꾸고 실제 변경이 없으면 수정 시각을 유지한다</summary>

- **전제**: 제목, 링크, 태그, 연결 글 둘(첫 글, 둘째 글)이 있는 `"inbox"` 조각 하나가 있다
- **행동**: ① 같은 `title`만 보내는 무변경 `inbox.update`, ② `link: null`·`status: "archived"`·`entries: [둘째 글, 둘째 글]`로 바꾸는 `inbox.update`, ③ `entries: []`로 연결을 비우는 `inbox.update`를 차례로 실행한다
- **결과**:
  - `INB-UPD-1.1` ① 호출 뒤 `updated_at`이 원래 그대로이다
  - `INB-UPD-1.2` ② 호출 뒤 `link`가 `null`, `status`가 `"archived"`, `entries`가 `[둘째 글]`이고 `updated_at`이 이전보다 뒤 시각이다
  - `INB-UPD-1.3` ③ 호출 뒤 `entries`가 `[]`이고 `inbox.item_entries`에 해당 조각의 행이 없다

</details>

<details>
<summary><strong><code>INB-UPD-2</code></strong> 단건 수정에서 본문을 교체하거나 비우면 코어 미디어 사용처가 함께 동기화된다</summary>

- **전제**: 첫 미디어를 참조하는 본문과 제목이 있는 조각 하나와 둘째 활성 미디어 하나가 있다
- **행동**: ① `body`를 둘째 미디어 참조로 교체하는 `inbox.update`, ② `body: null`로 비우는 `inbox.update`를 차례로 실행한다
- **결과**:
  - `INB-UPD-2.1` ① 호출 뒤 첫 미디어의 `media_uses` 행이 사라지고 둘째 미디어의 `media_uses` 행이 기록된다
  - `INB-UPD-2.2` ② 호출 뒤 반환값에 `body` 키가 없고 둘째 미디어의 `media_uses` 행도 사라진다

</details>

<details>
<summary><strong><code>INB-UPD-3</code></strong> 다건 수정으로 여러 조각의 상태를 한 번에 바꾸면 바뀐 조각만 수정 시각이 갱신되고 요약 배열을 돌려준다</summary>

- **전제**: 본문이 있는 `"inbox"` 조각 둘과 이미 `"archived"`인 조각 하나가 있다
- **행동**: 세 조각의 `ids`(중복 ID 포함)와 `status: "archived"`로 `inbox.update`를 실행한다
- **결과**:
  - `INB-UPD-3.1` 반환 배열의 길이가 `3`이고 중복 없이 세 조각이 모두 `status: "archived"`이며 `body` 키가 없다
  - `INB-UPD-3.2` 원래 `"inbox"`였던 두 조각은 `updated_at`이 이전보다 뒤 시각으로 갱신된다
  - `INB-UPD-3.3` 이미 `"archived"`였던 조각은 `updated_at`이 원래 그대로이다

</details>

<details>
<summary><strong><code>INB-UPD-10</code></strong> 고정한 조각은 목록 맨 앞에 오고 보관하면 고정이 풀린다</summary>

- **전제**: 첫째부터 넷째까지 차례로 만든 `"inbox"` 조각 넷이 있다
- **행동**: ① `inbox.update({ id, pinned: true })`로 첫째, 둘째, 셋째를 차례로 고정하고, ② 이미 고정한 첫째를 다시 고정하고 둘째를 `pinned: false`로 푼 뒤 다시 고정하고, ③ 첫째는 단건 `inbox.update`, 둘째는 다건 `inbox.update`, 셋째는 `inbox.promote`로 보관하고, ④ 보관한 첫째에 `pinned: true`를 보낸다
- **결과**:
  - `INB-UPD-10.1` ① 뒤 `inbox.list`는 `order`가 `"desc"`든 `"asc"`든 셋째, 둘째, 첫째, 넷째 차례이다
  - `INB-UPD-10.2` ②에서 첫째의 `pinned_at`은 처음 고정한 시각 그대로이고, 푼 둘째의 `pinned_at`은 `null`이다
  - `INB-UPD-10.3` ③ 뒤 세 조각 모두 `status`가 `"archived"`이고 `pinned_at`이 `null`이다
  - `INB-UPD-10.4` ④ 호출은 `BAD_REQUEST` 오류를 던진다

</details>

<details>
<summary><strong><code>INB-UPD-11</code></strong> 글에 썼다는 표시는 글마다 따로 남고 생략하면 그대로이다</summary>

- **전제**: 글 셋이 있다
- **행동**: ① `entries: [{ ...첫 글, used: true }, 둘째 글]`로 조각을 만들고, ② 같은 두 글을 `used` 없이 보낸 뒤 저장된 값과 같은 `used`로 다시 보내고, ③ 첫 글을 `used: false`로 보내고, ④ 둘째 글을 `used: true`로 바꾸며 셋째 글을 `used: true`로 새로 잇는다
- **결과**:
  - `INB-UPD-11.1` ① 뒤 첫 글 연결의 `used_at`에 시각이 있고 둘째 글 연결의 `used_at`은 `null`이다
  - `INB-UPD-11.2` ② 두 호출 뒤 첫 글의 `used_at`과 조각의 `updated_at`이 ①과 같다
  - `INB-UPD-11.3` ③ 뒤 첫 글의 `used_at`이 `null`이고 `updated_at`이 이전보다 뒤 시각이다
  - `INB-UPD-11.4` ④ 뒤 첫 글의 `used_at`은 `null` 그대로이고 둘째와 셋째 글의 `used_at`에 시각이 있으며 `updated_at`이 이전보다 뒤 시각이다
  - `INB-UPD-11.5` `inbox.list`도 같은 `used_at`을 돌려준다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>INB-UPD-4</code></strong> 단건 수정에서 기대한 수정 시각이 다르거나 같은 시각으로 동시에 두 번 수정하면 하나만 성공한다</summary>

- **전제**: 조각 하나가 있고 그 현재 `updated_at`을 알고 있다
- **행동**: 같은 `expected_updated_at`을 담아 서로 다른 `title`로 `inbox.update` 두 개를 동시에 실행한다
- **결과**:
  - `INB-UPD-4.1` 두 호출 중 정확히 하나는 성공하고 나머지 하나는 `CONFLICT` 오류를 던진다
  - `INB-UPD-4.2` `inbox.items`에는 성공한 호출의 `title`이 저장되어 있다

</details>

<details>
<summary><strong><code>INB-UPD-5</code></strong> 수정 결과 내용이 모두 비거나 잘못된 URL·태그·본문·단다건 혼합 입력은 거절한다</summary>

- **전제**: 제목만 있는 조각 하나가 있다
- **행동**: `{ id, title: null }`, 잘못된 `link.url`/`link.image`, 잘못된 `tags`/`body`, `{ id, ids: [id], status: "archived" }`, `{ ids: [], status: "archived" }`, 101개 `ids`, 잘못된 UUID로 `inbox.update`를 호출한다
- **결과**:
  - `INB-UPD-5.1` 모든 호출이 `BAD_REQUEST` 오류를 던진다
  - `INB-UPD-5.2` `inbox.items`의 원래 조각이 바뀌지 않는다

</details>

<details>
<summary><strong><code>INB-UPD-6</code></strong> 없는 조각을 수정하려 하거나 다건 수정에 없는 ID가 섞여 있으면 아무것도 바뀌지 않는다</summary>

- **전제**: `"inbox"` 조각 하나와 존재하지 않는 UUID 하나가 있다
- **행동**: 없는 ID 단건 `{ id: 없는 ID, title: "새 제목" }`과 다건 `{ ids: [있는 ID, 없는 ID], status: "archived" }`로 각각 `inbox.update`를 실행한다
- **결과**:
  - `INB-UPD-6.1` 두 호출 모두 `NOT_FOUND` 오류를 던진다
  - `INB-UPD-6.2` 기존 조각의 `status`가 `"inbox"` 그대로이다

</details>

<details>
<summary><strong><code>INB-UPD-7</code></strong> 기존 본문에 있던 휴지통 미디어와 기존 글 연결은 유지할 수 있지만 새로 추가하는 비활성 대상은 거절한다</summary>

- **전제**: 저장된 뒤 휴지통으로 이동한 미디어(휴지통 미디어)와 휴지통 글(휴지통 글)을 참조 중인 조각 하나, 별도의 휴지통 미디어(새 휴지통 미디어)와 휴지통 글(새 휴지통 글)이 있다
- **행동**: ① 기존 휴지통 미디어가 든 `body`와 기존 `[휴지통 글]`을 `entries`에 그대로 보내며 `title`만 바꾸는 `inbox.update`, ② 새 휴지통 미디어를 `body`에 넣는 `inbox.update`, ③ 새 휴지통 글을 `entries`에 넣는 `inbox.update`를 각각 실행한다
- **결과**:
  - `INB-UPD-7.1` ① 호출은 성공하고 기존 `media_uses`와 `inbox.item_entries` 행이 유지된다
  - `INB-UPD-7.2` ②·③ 호출은 모두 `BAD_REQUEST` 오류를 던진다

</details>

<details>
<summary><strong><code>INB-UPD-8</code></strong> 첨부 미디어가 영구 삭제된 조각도 조회와 본문 외 수정은 되지만 삭제된 미디어를 담은 본문 재저장은 거절한다</summary>

- **전제**: 미디어를 본문에 담은 조각 하나가 있고, 그 미디어가 `trash.move` → `trash.delete`로 영구 삭제되었다
- **행동**: ① `inbox.get`과 `inbox.list`, ② `body`를 생략하고 `title`만 바꾸는 `inbox.update`, ③ 영구 삭제된 미디어가 그대로 남은 `body`를 보내는 `inbox.update`를 실행한다
- **결과**:
  - `INB-UPD-8.1` `media_uses`에 삭제된 미디어의 행이 없고 ①의 `inbox.get`·`inbox.list`가 오류 없이 조각을 돌려준다
  - `INB-UPD-8.2` ② 호출은 성공해 `title`이 바뀐다
  - `INB-UPD-8.3` ③ 호출은 `BAD_REQUEST` 오류를 던진다

</details>

<details>
<summary><strong><code>INB-UPD-9</code></strong> 여러 조각을 서로 반대 순서로 동시에 수정하고 삭제해도 교착 없이 일부만 처리되지 않는다</summary>

- **전제**: `"inbox"` 상태의 조각 둘(조각1, 조각2)이 있다
- **행동**: `{ ids: [조각1, 조각2], status: "archived" }`의 `inbox.update`와 `{ ids: [조각2, 조각1] }`의 `inbox.delete`를 동시에 실행한다
- **결과**:
  - `INB-UPD-9.1` `inbox.delete`가 교착 없이 성공한다
  - `INB-UPD-9.2` `inbox.update`는 삭제 전에 성공하거나 `NOT_FOUND`로 거절된다
  - `INB-UPD-9.3` 최종적으로 `inbox.items`에 두 조각이 모두 없다

</details>

---

## 5. 삭제 (`inbox.delete`)

### 핵심 요구사항

<details>
<summary><strong><code>INB-DEL-1</code></strong> 단건 또는 다건 삭제로 조각과 글 연결·미디어 사용처가 지워지고 미디어 파일은 그대로 남는다</summary>

- **전제**: `storage`가 설정된 엔진에 활성 미디어와 활성 글에 연결된 조각 셋(단건 대상, 다건 대상1, 다건 대상2)이 있다
- **행동**: `{ id: 단건 대상 }`과 중복 ID를 포함한 `{ ids: [다건 대상1, 다건 대상2, 다건 대상1] }`로 각각 `inbox.delete`를 실행한다
- **결과**:
  - `INB-DEL-1.1` 두 호출 모두 `undefined`를 돌려준다
  - `INB-DEL-1.2` `inbox.items`와 `inbox.item_entries`에 삭제한 세 조각의 행이 없다
  - `INB-DEL-1.3` `media_uses`에 세 조각(`source_kind = "inbox"`)의 행이 없다
  - `INB-DEL-1.4` `media` 테이블에 해당 미디어가 남아 있고 `storage.remove`가 호출되지 않으며 `loose_files`에도 추가되지 않는다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>INB-DEL-2</code></strong> 삭제 대상 중 없는 조각이 하나라도 있으면 아무것도 지우지 않는다</summary>

- **전제**: 조각 하나와 존재하지 않는 UUID 하나가 있다
- **행동**: `{ id: 없는 ID }`와 `{ ids: [있는 ID, 없는 ID] }`로 각각 `inbox.delete`를 실행한다
- **결과**:
  - `INB-DEL-2.1` 두 호출 모두 `NOT_FOUND` 오류를 던진다
  - `INB-DEL-2.2` `inbox.items`에 원래 조각이 그대로 남아 있다

</details>

<details>
<summary><strong><code>INB-DEL-3</code></strong> 빈 목록·상한 초과 목록·잘못된 ID·단다건 혼합 입력으로는 삭제할 수 없다</summary>

- **전제**: 조각 하나가 있다
- **행동**: `{ ids: [] }`, 101개 ID 목록, UUID가 아닌 `id`·`ids`, `{ id, ids: [id] }`로 `inbox.delete`를 호출한다
- **결과**:
  - `INB-DEL-3.1` 모든 호출이 `BAD_REQUEST` 오류를 던진다
  - `INB-DEL-3.2` `inbox.items`에 원래 조각이 그대로 남아 있다

</details>

<details>
<summary><strong><code>INB-DEL-4</code></strong> 같은 조각을 동시에 두 번 삭제하면 한쪽만 성공하고 나머지 한쪽은 없는 대상으로 거절한다</summary>

- **전제**: 조각 하나가 있다
- **행동**: 같은 `id`로 `inbox.delete` 두 개를 동시에 실행한다
- **결과**:
  - `INB-DEL-4.1` 두 호출 중 정확히 하나는 성공하고 나머지 하나는 `NOT_FOUND` 오류를 던진다
  - `INB-DEL-4.2` `inbox.items`에 그 조각이 없다

</details>

---

## 6. 이벤트 정리 및 헬퍼 (`onEvent` · `inboxOf`)

### 핵심 요구사항

<details>
<summary><strong><code>INB-EVT-1</code></strong> 글이 휴지통으로 이동해도 연결은 유지되고 글이나 폴더가 영구 삭제되면 사라진 글의 연결만 정리된다</summary>

- **전제**: 두 컬렉션의 활성 글 셋(직접 삭제할 글, 폴더 안에 들어 있는 글, 유지할 글)에 모두 연결된 조각 하나가 있다
- **행동**: 직접 삭제할 글과 폴더를 `trash.move`로 휴지통에 보낸 뒤 상태를 확인하고, 이어서 `trash.delete`로 영구 삭제하고 `monti.flushEvents()`를 실행한다
- **결과**:
  - `INB-EVT-1.1` `trash.move` 직후 `inbox.item_entries`에 세 글 연결이 모두 남아 있다
  - `INB-EVT-1.2` `trash.delete`와 `flushEvents` 뒤 직접 삭제된 글과 폴더 하위 글의 연결만 사라지고 유지할 글 연결은 남는다
  - `INB-EVT-1.3` 조각의 `updated_at`이 영구 삭제 전보다 뒤 시각으로 갱신된다

</details>

<details>
<summary><strong><code>INB-EVT-2</code></strong> 스키마에서 제거된 컬렉션의 연결은 정리되고 같은 이름으로 다시 만든 컬렉션의 새 글 연결은 보존된다</summary>

- **전제**: 개발 서버(`dev: true`) 엔진에 두 컬렉션(제거할 컬렉션, 유지할 컬렉션)의 글에 연결된 조각 하나가 있다
- **행동**: 제거할 컬렉션을 뺀 스키마로 `schema.update`를 실행하고 `monti.flushEvents()`를 호출한 뒤, 같은 이름의 컬렉션을 다시 추가해 새 글을 만들고 조각에 연결해 유지되는지 확인한다
- **결과**:
  - `INB-EVT-2.1` 첫 `schema.update` 뒤 제거된 컬렉션의 연결이 사라지고 유지할 컬렉션의 연결은 남는다
  - `INB-EVT-2.2` 조각의 `updated_at`이 스키마 변경 전보다 뒤 시각으로 갱신된다
  - `INB-EVT-2.3` 같은 이름으로 다시 만든 컬렉션에 연결한 새 글 행은 뒤이은 `schema.update`·`flushEvents` 뒤에도 `inbox.item_entries`에 그대로 남아 있다

</details>

<details>
<summary><strong><code>INB-HLP-1</code></strong> 헬퍼와 작업 명세는 인박스 작업과 단건·다건 분기 규칙을 실행 문맥에 맞게 노출한다</summary>

- **전제**: `inbox()` 플러그인이 등록된 엔진이 있다
- **행동**: `monti`, `monti.transaction`의 `tx`, `monti.dryRun`의 `tx`에서 `inboxOf` 결과를 확인하고 `monti.spec()`을 조회한다
- **결과**:
  - `INB-HLP-1.1` `monti`의 `inboxOf`는 인박스 작업 8종(`list`, `get`, `tags`, `create`, `update`, `delete`, `promote`, `fetchLink`)을, `transaction`은 `fetchLink`를 뺀 7종을, `dryRun`은 쓰기 4종(`create`, `update`, `delete`, `promote`)만 노출한다
  - `INB-HLP-1.2` `monti.spec()`의 `inbox.update`·`inbox.delete` 입력 스키마가 단건(`id`)과 다건(`ids`) 분기 및 필드 설명을 포함한다

</details>

<details>
<summary><strong><code>INB-HLP-2</code></strong> 시험 실행 안에서 조각을 만들어도 종료 후 DB에는 남지 않는다</summary>

- **전제**: `inbox()` 플러그인이 등록된 엔진이 있다
- **행동**: `monti.dryRun` 안에서 `inboxOf(tx).create({ title: "시험 조각" })`를 실행한다
- **결과**:
  - `INB-HLP-2.1` 반환값에 `title: "시험 조각"`과 UUID `id`가 담긴다
  - `INB-HLP-2.2` `dryRun` 종료 후 `inbox.items` 테이블이 비어 있다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>INB-HLP-3</code></strong> 인박스 플러그인이 등록되지 않은 엔진에서는 헬퍼를 사용할 수 없다</summary>

- **전제**: `inbox()` 플러그인 없이 생성된 엔진이 있다
- **행동**: 그 엔진으로 `inboxOf(monti)`를 호출한다
- **결과**:
  - `INB-HLP-3.1` `BAD_REQUEST` 오류를 던진다

</details>

<details>
<summary><strong><code>INB-EVT-3</code></strong> 이벤트 정리 중 오류가 나거나 오류 콜백이 없어도 코어 삭제와 후속 이벤트 처리가 계속된다</summary>

- **전제**: `onError` 콜백(자체 오류를 던지는 콜백 포함)과 콜백 미지정 엔진, 다른 `onEvent` 구독자가 준비되어 있고, `inbox.item_entries`가 누락되어 정리 쿼리가 실패하는 상태다
- **행동**: 글을 `trash.move` → `trash.delete`로 영구 삭제하고 `monti.flushEvents()`를 실행한 뒤, `inbox.item_entries`를 복구해 다음 글의 `trash.delete`를 실행한다
- **결과**:
  - `INB-EVT-3.1` `trash.delete`와 다른 `onEvent` 구독자가 오류 없이 정상 완료된다
  - `INB-EVT-3.2` `onError` 콜백이 오류와 `trash.delete` 이벤트로 호출되며, 콜백이 생략되거나 예외를 던져도 전파되지 않는다
  - `INB-EVT-3.3` 테이블 복구 뒤 실행한 후속 `trash.delete`의 고아 연결이 정상 정리된다

</details>
