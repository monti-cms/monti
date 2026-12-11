# 저장소 · JSON 형식 인수 조건

| 영역 | 하는 일 | 주요 거절 · 경계 |
|---|---|---|
| 저장소 (`memoryStore`, `dirTarget`, `dirSource`) | 메모리와 디스크 디렉터리에 상대 경로로 문자열·바이너리 파일을 쓰고 읽으며 사전순 목록을 돌려준다 | 경로 탈출(`..`, 절대 경로, 역슬래시, NUL, 빈·중복 구분자) `BAD_REQUEST`, 심볼릭 링크 이탈 목록·읽기·쓰기 각각 차단 `BAD_REQUEST`, `maxBytes` 초과·비정상 상한 `BAD_REQUEST`, 버퍼 복사 격리, 없는 파일 읽기 `null` |
| JSON 형식 (`jsonFormat`) | `TransferBundle`을 `manifest.json`(`entryFiles` 포함)·`folders.json`·`media.json`·`templates.json`·`entries/*.json`으로 직렬화·역직렬화하며, 재내보내기 시 기존 잔여 글 파일을 무시하고 특수 문자·대소문자 컬렉션 이름도 안전하게 왕복한다 | 필수 파일 누락·손상 JSON·지원하지 않는 버전/형식·`entryFiles` 경로/컬렉션 불일치·NUL 문자·`source_locale` 누락·발행본에만 본문이 있는 조합 `BAD_REQUEST` |

---

## 1. 저장소 (`memoryStore`, `dirTarget`, `dirSource`)

### 핵심 요구사항

<details>
<summary><strong><code>TRF-STR-1</code></strong> 메모리 저장소에 문자열과 바이너리 파일을 쓰고 사전순 목록과 내용으로 되돌려 받는다</summary>

- **전제**: `manifest.json` 초기 파일 하나를 담은 `memoryStore`에 `entries/posts.json`(문자열)과 `media/sample.bin`(바이너리)을 기록해 두었다
- **행동**: `store.list()`와 `store.read()`를 각 경로 및 없는 경로로 호출한다
- **결과**:
  - `TRF-STR-1.1` `list()`가 `["entries/posts.json", "manifest.json", "media/sample.bin"]`을 사전순으로 반환한다
  - `TRF-STR-1.2` `read("entries/posts.json")`의 UTF-8 문자열이 쓴 내용과 일치한다
  - `TRF-STR-1.3` `read("media/sample.bin")`의 바이트가 쓴 `Uint8Array`와 일치한다
  - `TRF-STR-1.4` 없는 경로를 `read`하면 `null`을 반환한다

</details>

<details>
<summary><strong><code>TRF-STR-2</code></strong> 디렉터리 저장소가 중첩 폴더를 자동으로 만들어 파일을 쓰고 사전순 목록과 내용을 읽는다</summary>

- **전제**: 빈 임시 디렉터리에 연결된 `dirTarget(root)`으로 `entries/posts.json`과 `media/photo.png`를 기록해 두었다
- **행동**: `dirSource(root)`의 `list()`와 각 경로·없는 경로의 `read()`를 호출한다
- **결과**:
  - `TRF-STR-2.1` `list()`가 `["entries/posts.json", "media/photo.png"]`를 사전순으로 반환한다
  - `TRF-STR-2.2` `read("entries/posts.json")`과 `read("media/photo.png")`가 쓴 내용과 일치한다
  - `TRF-STR-2.3` 없는 경로를 `read`하면 `null`을 반환한다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>TRF-STR-3</code></strong> 상위 폴더 이동이나 절대 경로, 역슬래시, 빈 세그먼트가 섞인 경로는 저장소 쓰기와 읽기를 거절한다</summary>

- **전제**: `memoryStore`, `dirTarget(root)`, `dirSource(root)`가 준비되어 있고, 잘못된 경로 목록(`""`, `"/etc/passwd"`, `"../secret"`, `"a/../b"`, `"./a"`, `"a//b"`, `"a/"`, `"a\\b"`, `"a\0b"`)이 있다
- **행동**: 각 경로에 대해 쓰기와 읽기를 호출한다
- **결과**:
  - `TRF-STR-3.1` 모든 잘못된 경로에서 `memoryStore`·`dirTarget`·`dirSource`가 `BAD_REQUEST` 오류를 던진다
  - `TRF-STR-3.2` 기준 디렉터리 안과 밖에 새 파일이 생성되지 않는다

</details>

<details>
<summary><strong><code>TRF-STR-4</code></strong> 기준 디렉터리 밖을 가리키는 심볼릭 링크가 있으면 디렉터리 목록 조회를 거절한다</summary>

- **전제**: 기준 디렉터리 밖에 비밀 파일이 있고, 기준 디렉터리 안에 그 바깥 디렉터리를 가리키는 심볼릭 링크가 놓여 있다
- **행동**: `dirSource(root).list()`를 호출한다
- **결과**:
  - `TRF-STR-4.1` `BAD_REQUEST` 오류를 던진다

</details>

<details>
<summary><strong><code>TRF-STR-5</code></strong> 기준 디렉터리 밖을 가리키는 심볼릭 링크를 통한 파일 읽기를 거절한다</summary>

- **전제**: 기준 디렉터리 밖에 비밀 파일이 있고, 기준 디렉터리 안에 그 바깥 파일을 가리키는 심볼릭 링크 `escape.txt`가 놓여 있다
- **행동**: `dirSource(root).read("escape.txt")`를 호출한다
- **결과**:
  - `TRF-STR-5.1` `BAD_REQUEST` 오류를 던진다

</details>

<details>
<summary><strong><code>TRF-STR-6</code></strong> 기준 디렉터리 밖을 가리키는 심볼릭 링크 아래로의 파일 쓰기를 거절한다</summary>

- **전제**: 기준 디렉터리 밖에 빈 디렉터리가 있고, 기준 디렉터리 안에 그 바깥 디렉터리를 가리키는 심볼릭 링크 `link`가 놓여 있다
- **행동**: `dirTarget(root).write("link/pwn.txt", "x")`를 호출한다
- **결과**:
  - `TRF-STR-6.1` `BAD_REQUEST` 오류를 던진다
  - `TRF-STR-6.2` 기준 디렉터리 밖 디렉터리에 `pwn.txt` 파일이 생성되지 않는다

</details>

<details>
<summary><strong><code>TRF-STR-7</code></strong> 파일 크기가 `maxBytes` 상한을 넘거나 상한 값이 양의 정수가 아니면 읽기를 거절한다</summary>

- **전제**: `memoryStore`와 `dirSource(root)` 각각에 16바이트 파일 `blob.bin`이 저장되어 있다
- **행동**: `read("blob.bin", { maxBytes: 8 })`와 `read("blob.bin", { maxBytes: 0 })`을 각각 호출한다
- **결과**:
  - `TRF-STR-7.1` 두 저장소 모두 `maxBytes: 8`에서 `BAD_REQUEST` 오류를 던진다
  - `TRF-STR-7.2` 두 저장소 모두 `maxBytes: 0`에서 `BAD_REQUEST` 오류를 던진다

</details>

<details>
<summary><strong><code>TRF-STR-8</code></strong> 메모리 저장소에 쓴 버퍼나 읽어 간 버퍼를 바깥에서 고쳐도 저장소 안의 바이트는 바뀌지 않는다</summary>

- **전제**: `memoryStore`에 바이너리 버퍼를 기록해 두고, 원래 넘긴 `Uint8Array`와 `read()`로 돌려받은 `Uint8Array`의 첫 바이트를 수정했다
- **행동**: 같은 경로로 `store.read()`를 다시 호출한다
- **결과**:
  - `TRF-STR-8.1` 다시 읽은 바이트가 처음 저장한 원래 값 그대로이다

</details>

---

## 2. JSON 형식 (`jsonFormat`)

### 핵심 요구사항

<details>
<summary><strong><code>TRF-JSN-1</code></strong> 폴더, 미디어, 템플릿, 다국어·발행 상태가 섞인 번들을 JSON 파일 묶음으로 쓰고 다시 읽으면 그대로 복원된다</summary>

- **전제**: 폴더, 미디어 메타데이터, 템플릿, 그리고 초안·발행본·변경본(`published.copy`)과 다국어 번역본이 들어 있는 `TransferBundle`과 빈 `memoryStore`가 있다
- **행동**: `jsonFormat.write(bundle, store, { docOptions: {} })` 후 `jsonFormat.read(store, { schema, docOptions: {} })`를 호출한다
- **결과**:
  - `TRF-JSN-1.1` 저장소에 `manifest.json`, `folders.json`, `media.json`, `templates.json`, 컬렉션별 `entries/<collection>.json` 파일이 생성된다
  - `TRF-JSN-1.2` `manifest.json`에 `version: 1`, `format: "json"`, `entryFiles` 목록이 기록된다
  - `TRF-JSN-1.3` `jsonFormat.read`가 반환한 번들이 원래 `TransferBundle`과 동등하다

</details>

<details>
<summary><strong><code>TRF-JSN-2</code></strong> 글이 하나도 없는 번들은 글 파일 없이 기록하고 다시 읽어도 빈 글 목록으로 복원된다</summary>

- **전제**: `folders`, `media`, `templates`, `entries`가 모두 빈 배열인 `TransferBundle`과 빈 `memoryStore`가 있다
- **행동**: `jsonFormat.write(bundle, store, { docOptions: {} })` 후 `jsonFormat.read(store, { schema, docOptions: {} })`를 호출한다
- **결과**:
  - `TRF-JSN-2.1` `entries/` 아래 파일이 생성되지 않고 `manifest.json`의 `entryFiles`가 빈 배열이다
  - `TRF-JSN-2.2` `jsonFormat.read`가 빈 `folders`·`media`·`templates`·`entries` 배열을 포함한 번들을 반환한다

</details>

<details>
<summary><strong><code>TRF-JSN-3</code></strong> 이미 다른 번들이 들어 있는 디렉터리에 다시 내보내도 이전 글 파일이 섞여 읽히지 않는다</summary>

- **전제**: 같은 디렉터리에 먼저 `posts`와 `authors` 글이 담긴 번들을 쓰고, 이어서 `posts` 글만 담긴 새 번들을 덮어썼다
- **행동**: `jsonFormat.read(dirSource(root), { schema, docOptions: {} })`를 호출한다
- **결과**:
  - `TRF-JSN-3.1` 반환된 `entries`에 새 번들의 `posts` 글만 들어 있고 이전 `authors` 글은 포함되지 않는다

</details>

<details>
<summary><strong><code>TRF-JSN-4</code></strong> 이름에 슬래시나 대소문자 차이, 해시 문자열과 같은 이름이 섞인 컬렉션도 충돌 없는 파일로 쓰고 다시 읽으면 원래 컬렉션 이름으로 복원된다</summary>

- **전제**: 컬렉션 이름이 `"blog/posts"`, `"Posts"`, `"posts"`, 그리고 `"blog/posts"`의 해시 앞부분과 동일한 일반 이름 컬렉션 네 건이 담긴 `TransferBundle`과 빈 임시 디렉터리가 있다
- **행동**: `jsonFormat.write(bundle, dirTarget(root), { docOptions: {} })` 후 `jsonFormat.read(dirSource(root), { schema, docOptions: {} })`를 호출한다
- **결과**:
  - `TRF-JSN-4.1` 네 컬렉션의 글이 서로 다른 파일에 기록되고 `manifest.json`의 `entryFiles`에 4건이 등록된다
  - `TRF-JSN-4.2` 다시 읽은 번들에 네 글이 원래 컬렉션 이름 그대로 복원된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>TRF-JSN-5</code></strong> 필수 메타데이터 파일 네 개 중 하나라도 빠져 있으면 읽기를 거절한다</summary>

- **전제**: 정상 JSON 번들에서 `manifest.json`, `folders.json`, `media.json`, `templates.json`을 각각 하나씩 지운 저장소 네 개가 있다
- **행동**: 네 저장소 각각에 대해 `jsonFormat.read(store, { schema, docOptions: {} })`를 호출한다
- **결과**:
  - `TRF-JSN-5.1` 네 저장소 모두 `BAD_REQUEST` 오류를 던진다

</details>

<details>
<summary><strong><code>TRF-JSN-6</code></strong> 깨진 JSON이나 지원하지 않는 번들 버전·형식 이름이면 읽기를 거절한다</summary>

- **전제**: `manifest.json` 문법이 깨진 저장소, `version: 2`인 저장소, `format: "mdx"`인 저장소 세 개가 있다
- **행동**: 세 저장소 각각에 대해 `jsonFormat.read(store, { schema, docOptions: {} })`를 호출한다
- **결과**:
  - `TRF-JSN-6.1` 세 저장소 모두 `BAD_REQUEST` 오류를 던진다

</details>

<details>
<summary><strong><code>TRF-JSN-7</code></strong> `manifest.json`의 글 파일 목록과 실제 파일 위치·안의 컬렉션 이름이 어긋나면 거절한다</summary>

- **전제**: `entryFiles`가 `entries/` 밖 경로를 가리키는 저장소, `entryFiles`에 적힌 글 파일이 없는 저장소, `entryFiles`는 `posts`인데 파일 안 글의 `collection`이 `authors`인 저장소 세 개가 있다
- **행동**: 세 저장소 각각에 대해 `jsonFormat.read(store, { schema, docOptions: {} })`를 호출한다
- **결과**:
  - `TRF-JSN-7.1` 세 저장소 모두 `BAD_REQUEST` 오류를 던진다

</details>

<details>
<summary><strong><code>TRF-JSN-8</code></strong> 번들 JSON 문자열에 NUL 문자가 들어 있으면 거절한다</summary>

- **전제**: 글의 텍스트 필드에 `\u0000`이 포함된 JSON 번들 저장소가 있다
- **행동**: `jsonFormat.read(store, { schema, docOptions: {} })`를 호출한다
- **결과**:
  - `TRF-JSN-8.1` `BAD_REQUEST` 오류를 던진다

</details>

<details>
<summary><strong><code>TRF-JSN-9</code></strong> 원문 언어가 언어 목록에 없거나 변경본에서 발행본에만 본문이 있고 작업본에 본문이 없으면 거절한다</summary>

- **전제**: `source_locale`이 `locales`에 없는 번들 저장소와, `published.copy.body`는 있는데 `draft.body`가 없는 번들 저장소 두 개가 있다
- **행동**: 두 저장소 각각에 대해 `jsonFormat.read(store, { schema, docOptions: {} })`를 호출한다
- **결과**:
  - `TRF-JSN-9.1` 두 저장소 모두 `BAD_REQUEST` 오류를 던진다

</details>
