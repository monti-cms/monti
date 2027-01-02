# `transfer()` 플러그인 Operation 인수 조건

| 영역 | 하는 일 | 주요 거절 · 경계 |
|---|---|---|
| `data.export` (`defineRead`) | 활성 폴더·미디어(메타데이터+`url`)·템플릿·글(다국어, 초안·발행본·변경본, 200건 초과 글·미디어 페이지네이션)을 `ctx.core` 공개 읽기로 수집해 JSON 번들로 반환한다 | 휴지통 항목·민감 정보(`admin`·`session`·`api_keys`·`storage`·`plugins`) 미포함, 스토리지 미설정 시 정상 완료, 빈·중복·없는 `collections` `BAD_REQUEST` |
| `data.import` (`defineWrite`) | JSON 번들과 선택 `mediaKeys`를 받아 새 ID로 매핑해 한 트랜잭션에 복원한다(순환·자기 관계, 변경본 슬러그 맞물림, 대문자 UUID 정규화, 동일 경로 폴더 재사용). 복원 발행은 대상 DB에서 같은 트랜잭션의 직전 저장 결과로 얻은 검토 버전을 쓴다 | 기존 템플릿 이름·글 슬러그 충돌 `CONFLICT` 및 전체 롤백, `mediaKeys` 없는 미디어 ID·빈 키·스토리지 미설정 `BAD_REQUEST` |
| 스키마 변화 · 본문 검사 건너뛰기 | 지워진 필드·조건부 분기·비활성 본문과 매핑 불가(`relation.to` 불일치·`mediaKeys` 미포함 미디어 포함) 참조를 정리하고 `warnings`에 기록하며, 필수 참조가 빠진 발행본은 초안으로 낮춰 보존한다. `validateDoc` 실패(32단계 초과 포함)·없는 컬렉션·없는 원문 언어만 `skipped`로 건너뛴다 | 남아 있는 필드의 타입·제약 불일치는 번들 글 ID를 밝혀 `BAD_REQUEST` 및 롤백 |
| 시험 실행 (`monti.dryRun`) · 명세 · 경계 · 동시성 | `data.import`가 `defineWrite`이므로 `monti.dryRun`에서 DB 변경과 이벤트 없이 실제와 같이 검증하고 롤백하며(`mediaKeys` 포함 시 `loose_files` 티켓 유지), `specOf([transfer()])`·`monti.spec()` JSON Schema로 정상 노출된다 | 폴더 순환·고아·범위 불일치·중복 ID·NUL 문자·깊이 초과(64단계)·발행본 전용 본문 `BAD_REQUEST`, 같은 슬러그 동시 `data.import` 중 하나만 커밋 |

---

## 1. 내보내기 (`data.export`)

### 핵심 요구사항

<details>
<summary><strong><code>TRF-OP-1</code></strong> `data.export`가 활성 폴더, 미디어 메타데이터, 템플릿, 다국어 글의 초안·발행본·변경본을 JSON 번들로 반환한다</summary>

- **전제**: 로컬 HTTP 스토리지 서버와 `transfer()` 플러그인이 등록된 DB에 컬렉션 둘(`posts`, `authors`), 언어 둘(`ko`, `en`), 중첩 폴더(미디어·컬렉션), 미디어 1건, 템플릿 1건, 그리고 초안 글·발행 글·변경 글(번역본이 원문과 다른 필드·본문·발행 시각을 가짐)이 들어 있다
- **행동**: `dataOf(monti).export()`를 호출한다
- **결과**:
  - `TRF-OP-1.1` `version: 1`, `site.name`, `schema`, 모든 활성 폴더·미디어(`url` 포함)·템플릿·글이 반환된다
  - `TRF-OP-1.2` 초안 언어는 `published`가 없고, 발행 언어는 `published.published_at`만 있으며 `published.copy`가 없다
  - `TRF-OP-1.3` 변경 언어는 `draft`에 최신 작업본, `published.copy`에 기존 발행본, `published.published_at`에 그 언어의 발행 시각이 각각 보존된다
  - `TRF-OP-1.4` 번역 언어의 서로 다른 필드·본문·발행 시각과 중첩 폴더 `parent_id`, 템플릿 `content`가 그대로 담긴다

</details>

<details>
<summary><strong><code>TRF-OP-2</code></strong> `data.export`는 활성 글이 한 페이지 상한인 200건을 넘어도 끝까지 빠짐없이 반환한다</summary>

- **전제**: `transfer()` 플러그인이 등록된 DB에 활성 글 205건이 들어 있다
- **행동**: `dataOf(monti).export()`를 호출한다
- **결과**:
  - `TRF-OP-2.1` 반환된 `entries` 배열에 205건의 고유한 글이 모두 들어 있다

</details>

<details>
<summary><strong><code>TRF-OP-3</code></strong> `data.export`는 활성 미디어가 한 페이지 상한인 200건을 넘어도 끝까지 빠짐없이 반환한다</summary>

- **전제**: 스토리지와 `transfer()` 플러그인이 등록된 DB에 활성 미디어 205건이 등록되어 있다
- **행동**: `dataOf(monti).export()`를 호출한다
- **결과**:
  - `TRF-OP-3.1` 반환된 `media` 배열에 205건의 고유한 미디어가 모두 들어 있다

</details>

<details>
<summary><strong><code>TRF-OP-4</code></strong> `data.export`에 `collections`를 지정하면 해당 컬렉션의 스키마·폴더·템플릿·글만 추려 반환한다</summary>

- **전제**: `posts`와 `authors` 두 컬렉션 각각에 폴더, 템플릿, 글이 들어 있다
- **행동**: `dataOf(monti).export({ collections: ["posts"] })`를 호출한다
- **결과**:
  - `TRF-OP-4.1` 반환된 `schema.collections`에 `posts`만 들어 있고 `authors`는 없다
  - `TRF-OP-4.2` 반환된 컬렉션 폴더·템플릿·글에 `posts` 항목만 들어 있고 `authors` 항목은 없다

</details>

<details>
<summary><strong><code>TRF-OP-5</code></strong> `data.export`에 `includeMedia: false`를 주면 미디어 목록과 미디어 폴더를 생략한다</summary>

- **전제**: 스토리지가 설정된 DB에 미디어 폴더, 미디어 1건, 글 1건이 들어 있다
- **행동**: `dataOf(monti).export({ includeMedia: false })`를 호출한다
- **결과**:
  - `TRF-OP-5.1` 반환된 `media`가 빈 배열이고 `folders`에 `scope: "media"` 폴더가 없다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>TRF-OP-6</code></strong> `data.export`는 휴지통 항목과 관리자·세션·API 키·설정 비밀값을 반환하지 않는다</summary>

- **전제**: DB에 활성 글 1건과 휴지통으로 보낸 글·폴더·미디어 각 1건, 관리자 계정, 활성 세션, 저장된 API 키가 들어 있다
- **행동**: `dataOf(monti).export()`를 호출하고 반환 객체를 JSON 문자열로 검사한다
- **결과**:
  - `TRF-OP-6.1` 반환 번들에 휴지통 글·폴더·미디어가 포함되지 않는다
  - `TRF-OP-6.2` 직렬화된 결과에 관리자 이메일·비밀번호 해시·세션 토큰·API 키 원문이나 암호문·`storage`·`plugins` 정보가 포함되지 않는다

</details>

<details>
<summary><strong><code>TRF-OP-7</code></strong> 스토리지가 설정되지 않은 사이트에서도 `data.export`는 미디어 없이 정상 반환한다</summary>

- **전제**: `config.storage`가 `undefined`인 엔진의 DB에 글 1건이 들어 있다
- **행동**: `dataOf(monti).export()`를 호출한다
- **결과**:
  - `TRF-OP-7.1` 오류 없이 완료되고 `media`가 빈 배열, `entries`가 1건이다

</details>

<details>
<summary><strong><code>TRF-OP-8</code></strong> `data.export`에 빈 `collections`나 중복·없는 컬렉션 이름을 넘기면 거절한다</summary>

- **전제**: `posts` 컬렉션만 있는 DB가 준비되어 있다
- **행동**: `collections: []`, `collections: ["posts", "posts"]`, `collections: ["missing"]`으로 각각 `dataOf(monti).export(...)`를 호출한다
- **결과**:
  - `TRF-OP-8.1` 세 호출 모두 `BAD_REQUEST` 오류를 던진다

</details>

---

## 2. 가져오기 (`data.import`)

### 핵심 요구사항

<details>
<summary><strong><code>TRF-IMP-1</code></strong> `data.import`가 폴더, `mediaKeys`로 올린 미디어, 템플릿, 다국어·발행 상태 글을 새 ID로 매핑해 복원한다</summary>

- **전제**: 원본 DB에서 `data.export`로 얻은 번들(중첩 폴더, 미디어 1건, 미디어 참조 템플릿 1건, 미디어 필드·본문 이미지·조건부 필드가 있는 초안·발행본·변경본 다국어 글)이 있고, 빈 대상 DB에 미디어 파일을 `media.startUpload` + `PUT`으로 미리 올려 `mediaKeys`를 준비했고, 대상 DB 성공 쓰기 이벤트를 기록한다
- **행동**: 대상 DB에서 `dataOf(monti).import({ bundle, mediaKeys })`를 호출하고 `monti.flushEvents()`를 실행한다
- **결과**:
  - `TRF-IMP-1.1` `counts`의 생성 폴더·미디어·템플릿·글 수가 원본과 일치하고 `skipped`·`warnings`가 비어 있다
  - `TRF-IMP-1.2` `idMap`의 모든 새 ID가 대상 DB에 존재하며 폴더 계층·미디어·템플릿 본문 참조가 새 ID로 연결되어 있다
  - `TRF-IMP-1.3` 초안, 발행본(`published_at` 일치), 변경본(발행본과 최신 작업본 모두 보존) 상태와 모든 번역 언어가 원본과 같은 내용으로 조회된다
  - `TRF-IMP-1.4` 각 복원 발행 성공 이벤트 입력의 `id`·`locale`은 새 대상 글·언어, `expected_updated_at`은 그 발행 직전 같은 대상 글·언어에 대한 `entries.update` 성공 이벤트 출력의 작업본 `updated_at`을 ISO 8601로 바꾼 값, `expected_published`는 `null`, `published_at`은 번들의 기존 발행 시각과 같다

</details>

<details>
<summary><strong><code>TRF-IMP-2</code></strong> 서로 가리키는 순환 관계와 자기 자신 관계, 조건부 하위 관계 필드를 가진 글들을 한 트랜잭션에 복원한다</summary>

- **전제**: `posts` 컬렉션에 단건 관계, 다건 관계, 조건부 하위 관계 필드가 있고, 첫째 글과 둘째 글이 서로를 참조하며 첫째 글이 자기 자신도 참조하는 번들이 있다
- **행동**: 빈 대상 DB에서 `dataOf(monti).import({ bundle })`를 호출한다
- **결과**:
  - `TRF-IMP-2.1` 두 글이 모두 오류 없이 생성되고 `idMap.entries`에 두 글의 새 ID가 매핑된다
  - `TRF-IMP-2.2` 대상 DB에서 조회한 두 글의 단건·다건·조건부 하위 관계 필드가 모두 새 ID로 연결되어 있다

</details>

<details>
<summary><strong><code>TRF-IMP-3</code></strong> 한 글의 발행본 슬러그가 다른 글의 작업본 슬러그와 맞물린 변경본 번들도 충돌 없이 복원한다</summary>

- **전제**: 같은 컬렉션·언어에 변경본 첫째 글(발행본 슬러그 `"alpha"`, 작업본 슬러그 `"beta"`)과 초안 둘째 글(작업본 슬러그 `"alpha"`)이 함께 담긴 번들이 있다
- **행동**: 빈 대상 DB에서 `dataOf(monti).import({ bundle })`를 호출한다
- **결과**:
  - `TRF-IMP-3.1` 두 글이 모두 복원된다
  - `TRF-IMP-3.2` 대상 DB에서 첫째 글의 발행본 슬러그가 `"alpha"`, 작업본 슬러그가 `"beta"`, 둘째 글의 작업본 슬러그가 `"alpha"`로 조회된다

</details>

<details>
<summary><strong><code>TRF-IMP-4</code></strong> 대상 DB에 같은 범위·부모·이름의 활성 폴더가 이미 있으면 새로 만들지 않고 재사용한다</summary>

- **전제**: 대상 DB의 `posts` 컬렉션 루트에 `"News"` 폴더가 이미 있고, 번들에도 `posts` 루트의 `"News"` 폴더와 그 아래 `"2026"` 폴더 및 글 1건이 들어 있다
- **행동**: `dataOf(monti).import({ bundle })`를 호출한다
- **결과**:
  - `TRF-IMP-4.1` `counts.foldersReused`가 `1`, `counts.foldersCreated`가 `1`이다
  - `TRF-IMP-4.2` `idMap.folders`에서 `"News"` ID가 기존 폴더 ID로 매핑되고 `"2026"` 폴더와 글이 그 아래에 놓인다

</details>

<details>
<summary><strong><code>TRF-IMP-5</code></strong> 번들과 `mediaKeys`에 대문자 UUID가 섞여 있어도 소문자로 정규화해 새 ID로 매핑한다</summary>

- **전제**: 미디어 1건이 업로드되어 `mediaKeys`에 대문자 UUID로 매핑되어 있고, 번들 글의 미디어 필드와 본문 이미지 블록도 대문자 UUID를 참조한다
- **행동**: 빈 대상 DB에서 `dataOf(monti).import({ bundle, mediaKeys })`를 호출한다
- **결과**:
  - `TRF-IMP-5.1` 글의 미디어 필드와 본문 이미지 블록의 `mediaId`가 새 미디어 ID로 연결되고 `warnings`가 비어 있다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>TRF-IMP-6</code></strong> 대상 DB에 같은 이름의 템플릿이 이미 있으면 트랜잭션 전체를 롤백한다</summary>

- **전제**: 대상 DB의 `posts` 컬렉션에 `"기본"` 템플릿이 이미 있고, 번들에는 새 폴더·`"기본"` 템플릿·새 글이 함께 들어 있다
- **행동**: `dataOf(monti).import({ bundle })`를 호출한다
- **결과**:
  - `TRF-IMP-6.1` `CONFLICT` 오류를 던진다
  - `TRF-IMP-6.2` 롤백되어 번들의 새 폴더와 새 글이 대상 DB에 하나도 남지 않는다

</details>

<details>
<summary><strong><code>TRF-IMP-7</code></strong> 대상 DB에 같은 슬러그의 글이 이미 있으면 트랜잭션 전체를 롤백한다</summary>

- **전제**: 대상 DB의 `posts` 컬렉션에 `"hello"` 슬러그 글이 이미 있고, 번들에는 새 폴더·`"hello"` 슬러그 글·다른 글이 함께 들어 있다
- **행동**: `dataOf(monti).import({ bundle })`를 호출한다
- **결과**:
  - `TRF-IMP-7.1` `CONFLICT` 오류를 던진다
  - `TRF-IMP-7.2` 롤백되어 번들의 새 폴더와 다른 글이 대상 DB에 하나도 남지 않는다

</details>

<details>
<summary><strong><code>TRF-IMP-8</code></strong> `mediaKeys`에 번들에 없는 미디어 ID나 빈 키가 있거나 스토리지가 미설정이면 거절한다</summary>

- **전제**: 번들에 없는 UUID를 담은 `mediaKeys`, 빈 문자열 키를 담은 `mediaKeys`, 그리고 `config.storage`가 없는 엔진에 정상 `mediaKeys`를 넘기는 세 가지 경우가 준비되어 있다
- **행동**: 각 경우에 `dataOf(monti).import({ bundle, mediaKeys })`를 호출한다
- **결과**:
  - `TRF-IMP-8.1` 세 경우 모두 `BAD_REQUEST` 오류를 던진다
  - `TRF-IMP-8.2` 대상 DB에 어떤 행도 저장되지 않는다

</details>

---

## 3. 스키마 변화 · 본문 검사 건너뛰기

### 핵심 요구사항

<details>
<summary><strong><code>TRF-SCH-1</code></strong> 대상 스키마에서 지워진 필드, 사라진 조건부 분기·하위 필드, 꺼진 본문은 제거하고 경고로 남긴 뒤 저장한다</summary>

- **전제**: `body: false`인 `posts` 컬렉션에 첫째 글(삭제된 최상위 필드 `legacy`, 사라진 조건부 분기, 비활성 `body` 보유)과 둘째 글(유지된 조건부 분기 안에 삭제된 하위 필드 보유)이 담긴 번들이 있다
- **행동**: `dataOf(monti).import({ bundle })`를 호출한다
- **결과**:
  - `TRF-SCH-1.1` 두 글이 오류 없이 대상 DB에 저장되고 유효한 필드만 남는다
  - `TRF-SCH-1.2` `warnings`에 제거된 최상위 필드·조건부 분기·하위 필드의 `dropped_field`와 비활성 본문의 `dropped_body`가 기록된다

</details>

<details>
<summary><strong><code>TRF-SCH-2</code></strong> 본문 검사에 걸린 글과 템플릿만 건너뛰고 나머지 유효한 글·템플릿은 정상 저장한다</summary>

- **전제**: 번들에 정상 글 1건, 번역 언어 하나에 미등록 블록이 있는 글 1건, 33단계로 중첩된 본문 글 1건, 정상 템플릿 1건, 잘못된 본문 템플릿 1건이 함께 들어 있다
- **행동**: `dataOf(monti).import({ bundle })`를 호출한다
- **결과**:
  - `TRF-SCH-2.1` 정상 글 1건과 정상 템플릿 1건만 대상 DB에 저장되고 잘못된 두 글의 어떤 언어도 저장되지 않는다
  - `TRF-SCH-2.2` `skipped`에 잘못된 글 2건과 템플릿 1건이 각각 `reason: "invalid_body"`와 비어 있지 않은 `issues` 배열과 함께 기록된다

</details>

<details>
<summary><strong><code>TRF-SCH-3</code></strong> 건너뛴 글, 다른 컬렉션의 글, `mediaKeys`에 없는 미디어를 가리키는 참조는 제거하고 경고로 남긴 뒤 저장한다</summary>

- **전제**: `posts`의 `author` 관계가 `authors`를 가리키는 대상 스키마에 대해, 번들에는 본문 오류로 건너뛰어질 글, `posts` 컬렉션의 다른 글, 그리고 정상 글 1건(건너뛴 글 참조, `author` 필드에 `posts` 글 ID 참조, `mediaKeys`에 없는 미디어 ID를 미디어 필드·본문 이미지 블록에 보유)이 들어 있다
- **행동**: `dataOf(monti).import({ bundle })`를 호출한다
- **결과**:
  - `TRF-SCH-3.1` 정상 글이 대상 DB에 저장되며 건너뛴 글·다른 컬렉션 글·미등록 미디어 참조가 모두 제거되어 있다
  - `TRF-SCH-3.2` `warnings`에 제거된 각 참조마다 `dropped_reference`가 기록된다

</details>

<details>
<summary><strong><code>TRF-SCH-4</code></strong> 참조 정리로 필수 필드가 비게 된 발행 글은 전체 롤백 대신 초안으로 낮춰 저장하고 경고로 남긴다</summary>

- **전제**: `cover` 미디어 필드가 `required: true`인 `posts` 컬렉션에 대해, 번들에는 `cover`를 참조하는 발행 글 1건이 들어 있고 `mediaKeys`는 넘기지 않았다
- **행동**: `dataOf(monti).import({ bundle })`를 호출한다
- **결과**:
  - `TRF-SCH-4.1` 글이 대상 DB에 초안(`draft`) 상태로 저장된다
  - `TRF-SCH-4.2` `warnings`에 `dropped_reference`와 함께 `missing: ["fields.cover"]`를 담은 `downgraded_to_draft`가 기록된다

</details>

<details>
<summary><strong><code>TRF-SCH-5</code></strong> 대상 스키마에 없는 컬렉션의 폴더·템플릿·글은 건너뛰고 보고한다</summary>

- **전제**: 대상 스키마에 `posts`만 있는데 번들에는 없는 컬렉션 `legacy`의 폴더·템플릿·글 각 1건과 `posts` 글 1건이 들어 있다
- **행동**: `dataOf(monti).import({ bundle })`를 호출한다
- **결과**:
  - `TRF-SCH-5.1` `posts` 글 1건만 대상 DB에 저장된다
  - `TRF-SCH-5.2` `skipped`에 `legacy`의 폴더·템플릿·글 3건이 모두 `reason: "unknown_collection"`으로 기록된다

</details>

<details>
<summary><strong><code>TRF-SCH-6</code></strong> 대상 스키마에 없는 원문 언어 글은 건너뛰고, 추가 번역 언어만 없는 경우는 그 언어만 제외하고 저장한다</summary>

- **전제**: 대상 스키마는 `locales: ["ko"]`뿐인데 번들에는 원문 언어가 `"ja"`인 글 1건과, 원문 언어가 `"ko"`이고 `"en"` 번역이 붙은 글 1건이 들어 있다
- **행동**: `dataOf(monti).import({ bundle })`를 호출한다
- **결과**:
  - `TRF-SCH-6.1` `"ja"` 글은 저장되지 않고 `skipped`에 `reason: "unknown_locale"`로 기록된다
  - `TRF-SCH-6.2` `"ko"` 글은 `"ko"` 언어만 저장되고 `"en"` 제외가 `warnings`에 `dropped_locale`로 기록된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>TRF-SCH-7</code></strong> 남아 있는 필드의 값이 대상 스키마의 타입이나 제약에 맞지 않으면 문제 글 ID를 밝혀 전체를 롤백한다</summary>

- **전제**: 대상 스키마의 `count` 필드가 `type: "number"`인데 번들의 글 하나에 `count: "not-a-number"`가 들어 있고 다른 정상 글도 함께 들어 있다
- **행동**: `dataOf(monti).import({ bundle })`를 호출한다
- **결과**:
  - `TRF-SCH-7.1` `BAD_REQUEST` 오류를 던지고 오류 메시지에 문제 글의 번들 `id`가 포함된다
  - `TRF-SCH-7.2` 롤백되어 정상 글도 대상 DB에 저장되지 않는다

</details>

---

## 4. 시험 실행 (`monti.dryRun`) · 경계 · 동시성

### 핵심 요구사항

<details>
<summary><strong><code>TRF-DRY-1</code></strong> `monti.dryRun`으로 `data.import`를 실행하면 `mediaKeys` 검증까지 수행한 뒤 전부 롤백하고 업로드 티켓도 보존한다</summary>

- **전제**: `cover` 미디어 필드가 `required: true`인 컬렉션에 미디어 1건을 미리 업로드해 `mediaKeys`를 준비했고, 폴더·미디어·템플릿·발행 글이 담긴 번들과 `onEvent` 구독자가 있다
- **행동**: `monti.dryRun((tx) => dataOf(tx).import({ bundle, mediaKeys }))`를 호출한다
- **결과**:
  - `TRF-DRY-1.1` 반환값 `counts`의 폴더·미디어·템플릿·글 수가 모두 `1`이다
  - `TRF-DRY-1.2` 호출 뒤 DB의 `folders`·`media`·`media_uses`·`templates`·글·글 데이터 테이블이 모두 비어 있고 `onEvent` 구독자가 호출되지 않는다
  - `TRF-DRY-1.3` DB `loose_files`에 업로드 티켓(`kind = "upload"`)이 그대로 남아 있어 이후 실제 `data.import`에 재사용할 수 있다

</details>

<details>
<summary><strong><code>TRF-DRY-3</code></strong> `transfer()` 플러그인의 `data.export`와 `data.import`는 `specOf`와 `monti.spec()`에서 유효한 JSON Schema 명세로 노출된다</summary>

- **전제**: `plugins: [transfer()]`로 조립한 `monti` 엔진이 있다
- **행동**: `specOf([transfer()])`와 `monti.spec()`을 호출한다
- **결과**:
  - `TRF-DRY-3.1` 두 결과 모두 `data.export`(`kind: "read"`)와 `data.import`(`kind: "write"`)를 오류 없이 반환한다
  - `TRF-DRY-3.2` 두 작업의 `input`이 유효한 JSON Schema 객체이다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>TRF-DRY-2</code></strong> `monti.dryRun`에서도 대상 DB와의 슬러그·템플릿 충돌을 동일하게 거절한다</summary>

- **전제**: 대상 DB에 `"hello"` 슬러그 글과 `"기본"` 템플릿이 각각 이미 있는 두 환경에 충돌하는 번들이 준비되어 있다
- **행동**: 각 환경에서 `monti.dryRun((tx) => dataOf(tx).import({ bundle }))`를 호출한다
- **결과**:
  - `TRF-DRY-2.1` 슬러그 충돌과 템플릿 충돌 모두 `CONFLICT` 오류를 던진다

</details>

<details>
<summary><strong><code>TRF-SEC-1</code></strong> 폴더 부모 순환·없는 부모·다른 범위 폴더 참조나 중복 ID가 들어 있는 번들은 거절한다</summary>

- **전제**: 폴더 순환 번들, 없는 부모 번들, 글의 `folder_id`가 `"media"` 폴더인 번들, 중복 글 ID 번들 네 가지가 있다
- **행동**: 각 번들로 `dataOf(monti).import({ bundle })`를 호출한다
- **결과**:
  - `TRF-SEC-1.1` 네 번들 모두 `BAD_REQUEST` 오류를 던진다
  - `TRF-SEC-1.2` 대상 DB의 폴더·미디어·템플릿·글 테이블에 행이 하나도 생기지 않는다

</details>

<details>
<summary><strong><code>TRF-SEC-3</code></strong> NUL 문자, 발행본 전용 본문, 또는 64단계를 넘는 깊은 JSON이 들어 있는 번들은 거절한다</summary>

- **전제**: 텍스트 필드에 `\u0000`이 든 번들, `published.copy.body`만 있고 `draft.body`가 없는 번들, 그리고 70단계로 중첩된 객체가 들어 있는 번들 세 가지가 있다
- **행동**: 각 번들로 `dataOf(monti).import({ bundle })`를 호출한다
- **결과**:
  - `TRF-SEC-3.1` 세 번들 모두 `BAD_REQUEST` 오류를 던진다
  - `TRF-SEC-3.2` 대상 DB에 행이 하나도 생기지 않는다

</details>

<details>
<summary><strong><code>TRF-SEC-2</code></strong> 같은 슬러그 글이 담긴 번들을 동시에 두 번 `data.import`하면 하나만 성공하고 다른 하나는 롤백된다</summary>

- **전제**: `"same-slug"` 슬러그 글 1건과 다른 고유 글 1건이 담긴 번들과 빈 대상 DB가 있다
- **행동**: `Promise.allSettled([dataOf(monti).import({ bundle }), dataOf(monti).import({ bundle })])`로 동시에 두 번 실행한다
- **결과**:
  - `TRF-SEC-2.1` 둘 중 정확히 하나만 성공하고 다른 하나는 `CONFLICT` 오류로 실패한다
  - `TRF-SEC-2.2` 대상 DB에 `"same-slug"` 글 1건과 다른 글 1건만 남아 패자 트랜잭션의 행이 하나도 남지 않는다

</details>
