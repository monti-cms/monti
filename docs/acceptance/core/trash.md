# `resources/trash/` 인수 조건

[`docs/refactor/core.md`](../../refactor/core.md) 6.4절(참조, 휴지통, 영구 삭제), 7절(`trash` 리소스)의 인수 조건이다.

| 액션 | 하는 일 | 주요 거절 |
|---|---|---|
| `trash.move` | 활성 글·폴더(하위 항목 동시 이동, 먼저 따로 버린 하위 항목 시각 보존, 폴더 이동 중 들어온 새 항목의 활성 잔존 방지)·미디어를 휴지통으로 보내고 DB 참조·`media_uses`는 복원을 위해 유지한다 | 이미 휴지통·미존재 `NOT_FOUND`, 이전 스키마 `CONFLICT` |
| `trash.list` · `get` | 폴더와 함께 들어간 항목을 묶어 최신순으로 조회(`kind`, `id`, `scope`, `name`, `trashed_at`; 미디어는 `mime_type`·`url` 포함, 글 이름은 원문 작업본 대표 `text` 필드 우선→`slug`) | 휴지통 항목 아님 `NOT_FOUND`, 이전 스키마 `CONFLICT` |
| `trash.restore` | 휴지통 항목 복원(글은 발행본 삭제 후 초안 복귀, 동시 복원 시 1건만 성공, 휴지통 상위 폴더 재생성/재사용 및 동시 복원 시 대체 폴더 공유, 이름·슬러그 충돌 시 `-2` 부여) | 휴지통 항목 아님 `NOT_FOUND`, 이전 스키마 `CONFLICT` |
| `trash.delete` | `{ id }`·`{ ids }`·`{ before }`·`{ all: true }` 영구 삭제(외래 키·사용처 정리, 미디어 파일 키는 `loose_files` 즉시 등록, 영구 삭제와 복원이 겹쳐도 되살아난 활성 항목 보호) | 대상 중 비휴지통 항목 포함 시 전체 롤백 `NOT_FOUND`, 이전 스키마 `CONFLICT` |

---

## 1. 휴지통에 보내기 (`move`)

### 핵심 요구사항

<details>
<summary><strong><code>TRH-MOVE-1</code></strong> 글을 휴지통에 보내면 모든 언어 작업본과 발행본이 그 글과 함께 휴지통에 들어가고 내용은 그대로 유지된다</summary>

- **전제**: `ko` 원문과 `en` 번역 언어 작업본이 있고 발행된 활성 글이 있다
- **행동**: 해당 글의 `id`로 `trash.move`를 실행한다
- **결과**:
  - `TRH-MOVE-1.1` `<collection>` 테이블에서 해당 글의 `trashed_at`이 설정된다
  - `TRH-MOVE-1.2` `<collection>_data` 테이블의 해당 글의 작업본(`draft`)과 발행본(`published`) 행들이 원래 그대로이다
  - `TRH-MOVE-1.3` 반환값이 `kind: "entry"`와 해당 글의 `id` 한 개이다

</details>

<details>
<summary><strong><code>TRH-MOVE-2</code></strong> 글을 휴지통에 보내도 그 글을 가리키던 다른 글의 DB 참조 값은 복원을 위해 그대로 남는다</summary>

- **전제**: 다른 컬렉션에서 단건과 다건 `relation` 필드로 대상 글을 가리키는 활성 글이 있다
- **행동**: 대상 글의 `id`로 `trash.move`를 실행한다
- **결과**:
  - `TRH-MOVE-2.1` 가리키던 글의 `<collection>_data` 단건 참조 열과 `<collection>_rels` 다건 참조 행이 원래 그대로이다

</details>

<details>
<summary><strong><code>TRH-MOVE-3</code></strong> 글이 쓰는 미디어를 휴지통에 보내도 DB 참조 값과 사용처 기록은 그대로 남는다</summary>

- **전제**: `storage`가 설정되어 있고, 활성 글의 미디어 필드와 본문이 쓰는 활성 미디어가 하나 있다
- **행동**: 해당 미디어의 `id`로 `trash.move`를 실행한다
- **결과**:
  - `TRH-MOVE-3.1` `media` 테이블에서 해당 미디어의 `trashed_at`이 설정된다
  - `TRH-MOVE-3.2` `media_uses` 테이블의 행들과 글의 미디어 참조 열이 원래 그대로이다

</details>

<details>
<summary><strong><code>TRH-MOVE-4</code></strong> 폴더를 휴지통에 보내면 그 아래 하위 폴더와 글이 같은 시각으로 함께 들어간다</summary>

- **전제**: 컬렉션 `scope`에 상위 폴더와 그 아래 하위 폴더가 있고 두 폴더에 활성 글이 하나씩 있다
- **행동**: 상위 폴더의 `id`로 `trash.move`를 실행한다
- **결과**:
  - `TRH-MOVE-4.1` 두 폴더와 두 글의 `trashed_at`이 모두 설정되고 서로 같은 시각이다
  - `TRH-MOVE-4.2` 반환값이 `kind: "folder"`와 상위 폴더의 `id` 한 개이다

</details>

<details>
<summary><strong><code>TRH-MOVE-5</code></strong> 미디어 폴더를 휴지통에 보내면 그 아래 하위 폴더와 미디어가 같은 시각으로 함께 들어간다</summary>

- **전제**: `storage`가 설정되어 있고 `"media"` `scope`에 상위 폴더와 그 아래 하위 폴더가 있으며 두 폴더에 활성 미디어가 하나씩 있다
- **행동**: 상위 폴더의 `id`로 `trash.move`를 실행한다
- **결과**:
  - `TRH-MOVE-5.1` 두 폴더와 두 미디어의 `trashed_at`이 모두 설정되고 서로 같은 시각이다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>TRH-MOVE-6</code></strong> 이미 휴지통에 있는 항목은 다시 휴지통에 보낼 수 없다</summary>

- **전제**: 이미 휴지통에 있는(`trashed_at` 설정) 글이 하나 있다
- **행동**: 해당 글의 `id`로 `trash.move`를 실행한다
- **결과**:
  - `TRH-MOVE-6.1` `NOT_FOUND` 오류를 던진다
  - `TRH-MOVE-6.2` `<collection>` 테이블에서 해당 글의 `trashed_at`이 원래 그대로이다

</details>

<details>
<summary><strong><code>TRH-MOVE-7</code></strong> 상위 폴더를 휴지통에 보내는 동안 안의 글을 먼저 따로 보내도 그 글의 휴지통 시각은 덮어씌워지지 않는다</summary>

- **전제**: 컬렉션 `scope`의 활성 폴더 안에 활성 글 둘(따로 버릴 글, 함께 버릴 글)이 있다
- **행동**: 상위 폴더의 `trash.move`가 하위 항목을 읽은 뒤 쓰기 전에, 따로 버릴 글의 `trash.move`가 별도 연결에서 커밋되도록 실행한다
- **결과**:
  - `TRH-MOVE-7.1` 두 호출 모두 성공하고, 따로 버릴 글의 `trashed_at`이 상위 폴더의 `trashed_at`과 다르다
  - `TRH-MOVE-7.2` 함께 버릴 글의 `trashed_at`이 상위 폴더의 `trashed_at`과 같다
  - `TRH-MOVE-7.3` `trash.list`에 상위 폴더 줄과 따로 버릴 글 줄이 별도로 나타난다

</details>

<details>
<summary><strong><code>TRH-MOVE-8</code></strong> 폴더를 휴지통에 보내는 동안 그 폴더에 새 글을 넣어도 휴지통 폴더 아래 활성 글이 남지 않는다</summary>

- **전제**: 컬렉션 `scope`의 활성 폴더가 하나 있다
- **행동**: 그 폴더의 `trash.move`가 하위 항목을 읽은 뒤 커밋하기 전에, 해당 폴더를 `folder_id`로 지정한 `entries.create`가 별도 연결에서 겹쳐 실행된다
- **결과**:
  - `TRH-MOVE-8.1` 두 호출이 끝난 뒤 휴지통에 들어간 폴더를 `folder_id`로 두고 `trashed_at`이 `null`인 글이 `<collection>` 테이블에 없다

</details>

## 2. 보기 (`list` · `get`)

### 핵심 요구사항

<details>
<summary><strong><code>TRH-READ-1</code></strong> 휴지통의 글·폴더·미디어만 최근에 버린 것부터 돌려준다</summary>

- **전제**: 서로 다른 시각에 휴지통에 들어간 글(원문 `ko`를 발행한 뒤 원문 작업본 제목을 바꾸고 `en` 번역본도 추가한 글), 폴더, 미디어가 하나씩 있고 활성 글도 하나 있다
- **행동**: 입력 없이 `trash.list`를 실행한다
- **결과**:
  - `TRH-READ-1.1` 휴지통의 글, 폴더, 미디어 세 항목만 돌려주고 활성 글은 돌려주지 않는다
  - `TRH-READ-1.2` 가장 최근에 버린 항목부터 순서대로이다
  - `TRH-READ-1.3` 각 항목이 `kind`, `id`, `scope`, `name`, `trashed_at`을 가지고(글은 컬렉션 키와 원문 언어 작업본의 대표 `text` 필드 값, 폴더는 `folders.scope`와 `name`, 미디어는 `"media"`와 `filename`), 미디어만 `mime_type`과 `url`(`storage.url(key)`)을 함께 가진다

</details>

<details>
<summary><strong><code>TRH-READ-2</code></strong> 폴더와 함께 들어간 항목은 목록에 따로 나오지 않고 먼저 따로 버린 항목은 자기 줄로 나온다</summary>

- **전제**: 폴더 안의 글 하나를 먼저 따로 휴지통에 보냈고, 그 뒤 `trash.move`로 그 폴더(하위 폴더와 다른 글 하나 포함)를 보냈다
- **행동**: 입력 없이 `trash.list`를 실행한다
- **결과**:
  - `TRH-READ-2.1` 폴더 한 줄과 먼저 따로 버린 글 한 줄, 두 줄만 돌려준다

</details>

<details>
<summary><strong><code>TRH-READ-3</code></strong> 휴지통의 항목 하나를 조회한다</summary>

- **전제**: 휴지통에 글이 하나 있다
- **행동**: 해당 글의 `id`로 `trash.get`을 실행한다
- **결과**:
  - `TRH-READ-3.1` 반환값의 `kind`가 `"entry"`, `id`가 그 글의 `id`, `scope`가 컬렉션 키, `name`이 원문 언어 작업본의 대표 `text` 필드 값, `trashed_at`이 `<collection>`의 `trashed_at`이다

</details>

<details>
<summary><strong><code>TRH-READ-5</code></strong> 글의 이름은 스키마의 제목·이름·첫 텍스트 필드 순으로 고른다</summary>

- **전제**: 서로 다른 컬렉션에 `slug`가 `null`인 휴지통 글이 하나씩 있다(`title`과 `name`이 모두 `text`인 컬렉션, `title`이 `number`이고 `name`이 `text`인 컬렉션, `name`이 `number`이고 `headline`이 첫 최상위 `text` 필드인 컬렉션)
- **행동**: 입력 없이 `trash.list`를 실행한다
- **결과**:
  - `TRH-READ-5.1` 각 글의 `name`이 차례대로 `title`, `name`, `headline`의 원문 언어 작업본 값이고 `scope`가 각 컬렉션 키이다

</details>

<details>
<summary><strong><code>TRH-READ-6</code></strong> 글의 대표 텍스트 필드가 비어 있거나 없으면 슬러그를 이름으로 쓴다</summary>

- **전제**: 휴지통에 글 둘이 있다(대표 `text` 필드가 빈 문자열 `""`이고 `slug`가 있는 글, 최상위 `text` 필드가 없는 컬렉션의 `slug`가 있는 글)
- **행동**: 입력 없이 `trash.list`를 실행한다
- **결과**:
  - `TRH-READ-6.1` 두 글의 `name`이 모두 원문 언어 작업본의 `slug`이고 `scope`가 각 컬렉션 키이다

</details>

<details>
<summary><strong><code>TRH-READ-8</code></strong> 글의 대표 텍스트 필드와 슬러그가 모두 없으면 이름이 비어 있다</summary>

- **전제**: 휴지통에 대표 `text` 필드와 `slug`가 모두 없는 글이 하나 있다
- **행동**: 해당 글의 `id`로 `trash.get`을 실행한다
- **결과**:
  - `TRH-READ-8.1` 반환값의 `name`이 `null`이고 `scope`가 컬렉션 키이다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>TRH-READ-4</code></strong> 휴지통에 있지 않은 항목은 휴지통에서 조회할 수 없다</summary>

- **전제**: 휴지통에 들어가 있지 않은 활성 글(`trashed_at`이 `null`)이 하나 있다
- **행동**: 해당 글의 `id`로 `trash.get`을 실행한다
- **결과**:
  - `TRH-READ-4.1` `NOT_FOUND` 오류를 던진다

</details>

<details>
<summary><strong><code>TRH-READ-7</code></strong> 저장소 설정이 없으면 휴지통 미디어의 파일 주소가 비어 있다</summary>

- **전제**: `storage`가 설정된 상태에서 등록해 휴지통에 보낸 미디어가 하나 있고, 이후 `storage` 설정을 뺀 엔진이 있다
- **행동**: 해당 미디어의 `id`로 `trash.get`을 실행한다
- **결과**:
  - `TRH-READ-7.1` 반환값이 `kind: "media"`, `scope: "media"`, `name`이 `filename`, `mime_type`이 `media.mime_type`, `url: null`, `trashed_at`이 `media`의 `trashed_at`이다

</details>

## 3. 되살리기 (`restore`)

### 핵심 요구사항

<details>
<summary><strong><code>TRH-RST-1</code></strong> 글을 되살리면 발행본은 비워지고 초안 상태로 돌아온다</summary>

- **전제**: `ko` 원문과 `en` 번역 언어가 모두 발행된 글이 휴지통에 있다
- **행동**: 해당 글의 `id`로 `trash.restore`를 실행한다
- **결과**:
  - `TRH-RST-1.1` `<collection>` 테이블에서 해당 글의 `trashed_at`이 `null`이다
  - `TRH-RST-1.2` `<collection>_data` 테이블에 해당 글의 `status = 'published'` 행이 없다
  - `TRH-RST-1.3` `<collection>_data` 테이블의 해당 글의 `status = 'draft'` 행들이 원래 그대로이다
  - `TRH-RST-1.4` 반환값이 `kind: "entry"`와 해당 글의 `id` 한 개이다

</details>

<details>
<summary><strong><code>TRH-RST-2</code></strong> 폴더를 되살리면 함께 들어갔던 항목은 돌아오고 먼저 따로 버린 항목은 휴지통에 남는다</summary>

- **전제**: 컬렉션 `scope`의 폴더(하위 폴더 하나와 발행된 직속 글 하나 포함)와, 폴더를 보내기 전에 따로 휴지통에 보낸 직속 글이 있고 그 뒤 폴더를 `trash.move`로 보냈다
- **행동**: 폴더의 `id`로 `trash.restore`를 실행한다
- **결과**:
  - `TRH-RST-2.1` 폴더, 하위 폴더, 함께 들어갔던 글의 `trashed_at`이 `null`이다
  - `TRH-RST-2.2` 함께 돌아온 글의 `<collection>_data`에 `status = 'published'` 행이 없다
  - `TRH-RST-2.3` 먼저 따로 버린 글의 `trashed_at`이 원래 그대로이다
  - `TRH-RST-2.4` 반환값이 `kind: "folder"`와 폴더의 `id` 한 개이다

</details>

<details>
<summary><strong><code>TRH-RST-3</code></strong> 글의 상위 폴더가 휴지통에 있을 때 그 글을 되살리면 같은 이름의 새 폴더를 만들어 그 안에 되살리고 휴지통의 폴더는 그대로 둔다</summary>

- **전제**: 상위 폴더 아래 하위 폴더 안의 글을 먼저 따로 휴지통에 보냈고, 그 뒤 상위 폴더를 `trash.move`로 보냈다. 상위 폴더에는 함께 들어간 다른 글도 하나 있다
- **행동**: 먼저 따로 버린 글의 `id`로 `trash.restore`를 실행한다
- **결과**:
  - `TRH-RST-3.1` `folders` 테이블에 휴지통의 두 폴더와 같은 `scope`·`name`인 활성 폴더가 새 `id`로 하나씩 생긴다
  - `TRH-RST-3.2` 새 하위 폴더의 `parent_id`가 새 상위 폴더의 `id`이다
  - `TRH-RST-3.3` 글의 `trashed_at`이 `null`이고 `folder_id`가 새 하위 폴더의 `id`이다
  - `TRH-RST-3.4` 휴지통의 두 폴더와 함께 들어갔던 다른 글의 `trashed_at`이 원래 그대로이다

</details>

<details>
<summary><strong><code>TRH-RST-4</code></strong> 글의 상위 폴더가 휴지통에 있어도 같은 위치에 같은 이름의 활성 폴더가 있으면 새로 만들지 않고 그 폴더 안에 되살린다</summary>

- **전제**: 폴더 안의 글을 먼저 따로 휴지통에 보내고 그 폴더를 `trash.move`로 보낸 뒤, 같은 `scope`·부모·`name`의 활성 폴더를 새로 만들어 두었다
- **행동**: 먼저 따로 버린 글의 `id`로 `trash.restore`를 실행한다
- **결과**:
  - `TRH-RST-4.1` `folders` 테이블에 그 `scope`·부모·`name`의 활성 폴더가 새로 늘지 않는다
  - `TRH-RST-4.2` 글의 `trashed_at`이 `null`이고 `folder_id`가 이미 있던 활성 폴더의 `id`이다

</details>

<details>
<summary><strong><code>TRH-RST-5</code></strong> 폴더를 되살릴 때 같은 위치에 같은 이름의 활성 폴더가 있으면 번호를 붙여 되살린다</summary>

- **전제**: 휴지통에 폴더(직속 글 하나 포함)가 있고, 같은 `scope`·부모·`name`의 활성 폴더가 있다
- **행동**: 휴지통 폴더의 `id`로 `trash.restore`를 실행한다
- **결과**:
  - `TRH-RST-5.1` 휴지통 폴더의 `name`이 원래 `name`에 `-2`를 붙인 값이고 `trashed_at`이 `null`이다
  - `TRH-RST-5.2` 함께 들어갔던 글의 `trashed_at`이 `null`이고 `folder_id`가 그 폴더의 `id`이다
  - `TRH-RST-5.3` 활성 폴더의 `name`은 원래 그대로이다

</details>

<details>
<summary><strong><code>TRH-RST-6</code></strong> 슬러그가 활성 글과 겹치는 글은 번호를 붙여 되살린다</summary>

- **전제**: 휴지통에 있는 글의 작업본과 같은 컬렉션·같은 언어·같은 `slug`의 작업본을 가진 활성 글이 있다
- **행동**: 휴지통 글의 `id`로 `trash.restore`를 실행한다
- **결과**:
  - `TRH-RST-6.1` 휴지통 글의 해당 언어 작업본 `slug`가 원래 `slug`에 `-2`를 붙인 값이고 `trashed_at`이 `null`이다
  - `TRH-RST-6.2` 활성 글의 `slug`는 원래 그대로이다
  - `TRH-RST-6.3` `slug`가 바뀐 작업본의 `updated_at`은 복원 전 시각보다 늦다(최소 1ms).

</details>

<details>
<summary><strong><code>TRH-RST-7</code></strong> 미디어를 되살리면 휴지통에서 나온다</summary>

- **전제**: `storage`가 설정되어 있고 휴지통에 미디어가 하나 있다
- **행동**: 해당 미디어의 `id`로 `trash.restore`를 실행한다
- **결과**:
  - `TRH-RST-7.1` `media` 테이블에서 해당 미디어의 `trashed_at`이 `null`이다
  - `TRH-RST-7.2` 반환값이 `kind: "media"`와 해당 미디어의 `id` 한 개이다

</details>

<details>
<summary><strong><code>TRH-RST-9</code></strong> 미디어 폴더를 되살리면 함께 들어갔던 하위 폴더와 미디어가 함께 돌아온다</summary>

- **전제**: `storage`가 설정되어 있고 `"media"` `scope`의 상위 폴더(하위 폴더와 미디어 각 하나 포함)를 `trash.move`로 보냈다
- **행동**: 상위 폴더의 `id`로 `trash.restore`를 실행한다
- **결과**:
  - `TRH-RST-9.1` 상위 폴더, 하위 폴더, 두 미디어의 `trashed_at`이 모두 `null`이다
  - `TRH-RST-9.2` 반환값이 `kind: "folder"`와 상위 폴더의 `id` 한 개이다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>TRH-RST-8</code></strong> 휴지통에 있지 않은 항목은 되살릴 수 없다</summary>

- **전제**: 휴지통에 들어가 있지 않은 활성 글(`trashed_at`이 `null`)이 하나 있다
- **행동**: 해당 글의 `id`로 `trash.restore`를 실행한다
- **결과**:
  - `TRH-RST-8.1` `NOT_FOUND` 오류를 던진다

</details>

<details>
<summary><strong><code>TRH-RST-10</code></strong> 같은 휴지통 폴더에 있던 글 두 개를 동시에 되살려도 대체 활성 폴더는 하나만 생긴다</summary>

- **전제**: 컬렉션 `scope`의 폴더 안의 글 둘을 각각 먼저 따로 휴지통에 보낸 뒤, 그 폴더를 `trash.move`로 보냈다
- **행동**: 두 글의 `id`로 `trash.restore` 두 건을, 두 호출이 모두 대체 활성 폴더를 찾기 전에 겹치도록 실행한다
- **결과**:
  - `TRH-RST-10.1` 두 호출 모두 오류 없이 끝나고 휴지통 폴더의 `trashed_at`은 원래 그대로이다
  - `TRH-RST-10.2` `folders` 테이블에 그 `scope`·이름의 새 활성 폴더(휴지통 폴더와 다른 `id`)가 정확히 하나만 생긴다
  - `TRH-RST-10.3` 두 글의 `folder_id`가 모두 그 새 활성 폴더의 `id`이다

</details>

<details>
<summary><strong><code>TRH-RST-11</code></strong> 같은 글을 동시에 두 번 되살리면 한 건만 성공하고 슬러그에 불필요한 번호가 붙지 않는다</summary>

- **전제**: 작업본 `slug`가 `"hello"`인 글이 휴지통에 있고, 같은 슬러그의 활성 글은 없다
- **행동**: 해당 글의 `id`로 `trash.restore` 두 건을 동시에 실행한다
- **결과**:
  - `TRH-RST-11.1` 한 건은 성공하고 나머지 한 건은 `NOT_FOUND` 오류를 던진다
  - `TRH-RST-11.2` 되살아난 글의 작업본 `slug`가 원래 `"hello"` 그대로이다

</details>

<details>
<summary><strong><code>TRH-RST-12</code></strong> 글을 되살릴 때 삭제한 발행본만 사용하던 미디어의 사용처를 정리한다</summary>

- **전제**: 작업본에서 B를, 발행본에서 A를 참조하는 글 하나 및 같은 상태의 글들이 들어 있는 폴더가 있다. 폴더 안에 먼저 따로 버린 글도 있다
- **행동**: 글과 폴더를 휴지통에 보낸 뒤 각각 복원한다
- **결과**:
  - `TRH-RST-12.1` 휴지통 이동 동안 작업본·발행본의 사용처는 보존된다
  - `TRH-RST-12.2` 단건 복원 뒤 기존 정책대로 작업본이 남고, 삭제한 발행본에서만 쓰던 A의 그 글 사용처만 사라져 B의 작업본 사용처가 남는다
  - `TRH-RST-12.3` 폴더 복원 뒤 함께 되살린 모든 글에도 같은 결과가 적용되고 먼저 따로 버린 글의 사용처는 원래대로 남는다

</details>

## 4. 영구 삭제 (`delete`)

### 핵심 요구사항

<details>
<summary><strong><code>TRH-DEL-1</code></strong> 글을 영구 삭제하면 그 글의 모든 데이터와 다른 글이 그 글을 가리키던 참조가 함께 정리된다</summary>

- **전제**: `ko` 원문과 `en` 번역 언어 작업본·발행본이 있고 미디어를 쓰는 글이 휴지통에 있으며, 다른 활성 글이 단건과 다건 `relation` 필드로 그 휴지통 글을 가리키고 있다
- **행동**: 휴지통 글의 `id`로 `trash.delete`를 실행한다
- **결과**:
  - `TRH-DEL-1.1` `<collection>`, `<collection>_data`, `<collection>_rels` 테이블에 삭제된 글의 행이 없다
  - `TRH-DEL-1.2` `media_uses` 테이블에 삭제된 글의 사용처 행이 없다
  - `TRH-DEL-1.3` 다른 활성 글의 단건 참조 열이 `null`로 비워지고 `<collection>_rels`에서 삭제된 글을 가리키던 다건 참조 행이 사라진다
  - `TRH-DEL-1.4` 반환값이 배열이 아닌 `{ kind: "entry", id: 삭제된 글 id }` 한 개이다

</details>

<details>
<summary><strong><code>TRH-DEL-2</code></strong> 미디어를 영구 삭제하면 DB와 다른 글의 미디어 참조에서 완전히 정리되고 파일은 임시 파일 목록에 올라간다</summary>

- **전제**: `storage`가 설정되어 있고, 활성 글이 단건·다건 미디어 필드로 가리키던 미디어가 휴지통에 있다
- **행동**: 해당 미디어의 `id`로 `trash.delete`를 실행한다
- **결과**:
  - `TRH-DEL-2.1` `media` 테이블과 `media_uses` 테이블에 해당 미디어의 행이 없다
  - `TRH-DEL-2.2` 활성 글의 단건 미디어 참조 열이 `null`로 비워지고 `<collection>_rels`에서 해당 미디어의 다건 참조 행이 사라진다
  - `TRH-DEL-2.3` `loose_files` 테이블에 미디어의 `key` 행이 있고 `remove_after`가 실행을 마친 시각보다 늦지 않다
  - `TRH-DEL-2.4` 스토리지의 `remove`를 호출하지 않는다

</details>

<details>
<summary><strong><code>TRH-DEL-3</code></strong> 컬렉션 폴더를 영구 삭제하면 함께 들어간 하위 폴더와 글이 지워지고 먼저 따로 버린 글은 휴지통에 남는다</summary>

- **전제**: 휴지통에 컬렉션 `scope`의 폴더(하위 폴더 하나와 미디어를 쓰는 직속 글 하나 포함)가 있고, 같은 폴더 안에서 폴더보다 먼저 따로 휴지통에 보낸 글이 하나 더 있다
- **행동**: 폴더의 `id`로 `trash.delete`를 실행한다
- **결과**:
  - `TRH-DEL-3.1` `folders` 테이블에 폴더와 하위 폴더의 행이 없다
  - `TRH-DEL-3.2` `<collection>` 테이블에 함께 들어갔던 글의 행이 없고 `media_uses` 테이블에 그 글의 사용처 행이 없다
  - `TRH-DEL-3.3` 먼저 따로 버린 글은 `<collection>` 테이블에 `trashed_at`이 원래 그대로이고 `folder_id`가 `null`인 행으로 남는다

</details>

<details>
<summary><strong><code>TRH-DEL-4</code></strong> 미디어 폴더를 영구 삭제하면 하위 폴더와 안의 미디어가 지워지고 미디어의 파일은 임시 파일 목록에 올라간다</summary>

- **전제**: `storage`가 설정되어 있고, 휴지통에 `"media"` `scope`의 폴더(하위 폴더 하나와 활성 글이 쓰던 직속 미디어 하나 포함)가 있다
- **행동**: 폴더의 `id`로 `trash.delete`를 실행한다
- **결과**:
  - `TRH-DEL-4.1` `folders` 테이블에 폴더와 하위 폴더의 행이 없고 `media` 테이블에 미디어의 행이 없다
  - `TRH-DEL-4.2` `media_uses` 테이블에 해당 미디어의 사용처 행이 없다
  - `TRH-DEL-4.3` `loose_files` 테이블에 미디어의 `key` 행이 있고 `remove_after`가 실행을 마친 시각보다 늦지 않다

</details>

<details>
<summary><strong><code>TRH-DEL-5</code></strong> 여러 항목을 한 번에 영구 삭제한다</summary>

- **전제**: 휴지통에 글 하나와 폴더 하나가 있다
- **행동**: 두 항목의 `id`를 `ids`로 넣어 `trash.delete`를 실행한다
- **결과**:
  - `TRH-DEL-5.1` `<collection>` 테이블에 글의 행이 없고 `folders` 테이블에 폴더의 행이 없다
  - `TRH-DEL-5.2` 반환값이 두 항목의 `kind`와 `id`이다

</details>

<details>
<summary><strong><code>TRH-DEL-6</code></strong> 휴지통을 모두 비우고 활성 항목은 그대로 둔다</summary>

- **전제**: 휴지통에 글, 폴더가 하나씩 있고 활성 글이 하나 있다
- **행동**: `all: true`로 `trash.delete`를 실행한다
- **결과**:
  - `TRH-DEL-6.1` 휴지통 글과 폴더의 행이 없다
  - `TRH-DEL-6.2` 활성 글의 행이 원래 그대로이다

</details>

<details>
<summary><strong><code>TRH-DEL-7</code></strong> 기준 시각보다 먼저 휴지통에 들어간 항목만 영구 삭제한다</summary>

- **전제**: 기준 시각보다 먼저 휴지통에 들어간 글과 그 뒤에 들어간 글이 하나씩 있다
- **행동**: 기준 시각을 `before`로 넣어 `trash.delete`를 실행한다
- **결과**:
  - `TRH-DEL-7.1` 먼저 들어간 글의 행이 없다
  - `TRH-DEL-7.2` 그 뒤에 들어간 글의 행이 원래 그대로이다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>TRH-DEL-8</code></strong> 대상 중 휴지통에 있지 않은 항목이 하나라도 있으면 아무것도 지우지 않고 거절한다</summary>

- **전제**: 휴지통에 글 하나와 활성 글 하나가 있다
- **행동**: 두 글의 `id`를 `ids`로 넣어 `trash.delete`를 실행한다
- **결과**:
  - `TRH-DEL-8.1` `NOT_FOUND` 오류를 던진다
  - `TRH-DEL-8.2` `<collection>` 테이블에서 두 글의 행이 원래 그대로이다

</details>

<details>
<summary><strong><code>TRH-DEL-9</code></strong> 휴지통 폴더를 되살리는 동안 전체 영구 삭제가 동시에 실행되어도 되살아난 폴더와 글은 지워지지 않는다</summary>

- **전제**: 함께 버린 글이 들어 있는 휴지통 폴더 하나와 별도의 휴지통 글 하나가 있다
- **행동**: `trash.delete({ all: true })`가 삭제 대상을 읽은 뒤 삭제를 실행하기 전에, 휴지통 폴더의 `trash.restore`가 별도 연결에서 커밋되도록 실행한다
- **결과**:
  - `TRH-DEL-9.1` 되살아난 폴더와 그 안의 글이 `folders`와 `<collection>` 테이블에 활성(`trashed_at`이 `null`) 상태로 남아 있고, 글의 `folder_id`도 원래 폴더 그대로이다
  - `TRH-DEL-9.2` `trash.delete`는 별도의 휴지통 글만 삭제하고, 반환 목록에 되살아난 폴더와 그 안의 글이 포함되지 않는다

</details>

<details>
<summary><strong><code>TRH-DEL-10</code></strong> 미디어 사용처 교정 전에 미디어를 영구 삭제하지 않는다</summary>

- **전제**: 사용처 교정 마이그레이션이 아직 적용되지 않았거나 기존 등록 컬렉션의 교정이 남아 있는 DB에, 휴지통의 미디어·미디어 폴더·글이 있다
- **행동**: 미디어 단건, 미디어 폴더, 미디어를 포함한 여러 항목 및 전체 휴지통을 각각 영구 삭제해 본다. 글만 영구 삭제하고, 그 뒤 사용처 교정을 마친 후 미디어를 영구 삭제한다
- **결과**:
  - `TRH-DEL-10.1` 교정 전 미디어를 포함한 모든 영구 삭제는 마이그레이션 실행이 필요하다고 알리는 `CONFLICT`로 거절되며 어떤 항목도 제거되거나 파일 삭제 대기 목록에 올라가지 않는다
  - `TRH-DEL-10.2` 미디어와 관계없는 글만의 영구 삭제는 기존 계약대로 성공한다
  - `TRH-DEL-10.3` 사용처 교정 뒤 미디어의 영구 삭제는 기존 계약대로 성공한다

</details>

## 5. 컬렉션 구조 변경

### 경계 · 방어 검증

<details>
<summary><strong><code>TRH-SCH-1</code></strong> 오래된 구조를 사용하는 휴지통 요청은 글과 미디어를 일부만 처리하지 않고 다시 읽도록 안내한다</summary>

- **전제**: 같은 DB를 사용하는 두 엔진과 활성·휴지통 글, 폴더, 미디어가 있다. 한 엔진에서 컬렉션 추가·삭제, 대표 필드 제거 및 호환 필드 추가·검증 규칙 변경을 각각 적용한다.
- **행동**: 변경을 반영하지 않은 엔진에서 `trash.list/get`, `trash.move/restore`, `trash.delete({ id })`/`{ ids }`/`{ before }`/`{ all: true }`를 직접 호출 및 트랜잭션 안에서 각각 실행하고, 변경을 반영한 엔진에서 같은 유효한 요청을 실행한다.
- **결과**:
  - `TRH-SCH-1.1` 이전 엔진의 모든 요청은 대상의 종류와 상관없이 `CONFLICT`로 거절된다(빈 목록과 존재하지 않는 유효한 ID도 포함하며 동적 테이블·열 DB 오류를 노출하지 않는다).
  - `TRH-SCH-1.2` 거절 뒤 글·사본·관계·폴더·미디어·사용처·파일 삭제 대기 행과 컬렉션 버전 기록이 원래 그대로이다.
  - `TRH-SCH-1.3` 최신 엔진의 같은 유효한 요청은 정상적으로 동작한다.

</details>

<details>
<summary><strong><code>TRH-SCH-2</code></strong> 휴지통 쓰기 도중 컬렉션 구조가 바뀌어 일부만 처리되는 일이 없다</summary>

- **전제**: 같은 DB를 사용하는 두 엔진과 휴지통 글, 폴더, 미디어가 있다.
- **행동**: 한 엔진의 `trash.delete({ all: true })`와 다른 엔진의 컬렉션 추가/삭제 운영 마이그레이션을 각각 먼저 시작하여 실제 DB 작업이 겹치게 실행한다.
- **결과**:
  - `TRH-SCH-2.1` 휴지통 쓰기가 먼저 처리 대상을 확정한 경우 스키마 변경은 그 쓰기 커밋 이후 적용되고 기존 대상이 정상적으로 처리된다.
  - `TRH-SCH-2.2` 스키마 변경이 먼저 시작돼 완료되지 않은 경우 이전 엔진 쓰기는 `CONFLICT`로 거절되고 휴지통 행과 관련 파일 삭제 대기 행은 그대로이다.

</details>
