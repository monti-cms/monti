# `resources/media/` 인수 조건

[`docs/refactor/core.md`](../../refactor/core.md) 3.5절(`StorageAdapter`), 6절(`media`, `loose_files`, 6.5절 `media_uses`), 7절(`media` 리소스)의 인수 조건이다. 글·템플릿의 내부 `uses.ts` 동작은 `templates`·`entries` 단계에서, 플러그인 공개 도우미는 6절에서 다룬다.

| 액션 / 함수 | 하는 일 | 주요 거절 |
|---|---|---|
| `media.startUpload` | 새 UUID `key`로 `storage.ticket` 발급 및 `loose_files` 24시간 만료 등록(`effect` · `sensitive`, `onEvent` 미통지) | `storage` 미설정·크기 범위 초과 시 `BAD_REQUEST`, `transaction`·`dryRun` 미노출 |
| `media.create` | `storage.stat` 확인 후 미디어 등록(`filename` 생략 시 `key`) 및 `loose_files` 제거(폴더의 휴지통 이동과 겹쳐도 휴지통 폴더 아래 활성 미디어를 남기지 않음) | `storage` 없음·미발급/삭제 대기 키·없는 파일·크기 범위 초과·빈 `filename`·잘못된 폴더 `BAD_REQUEST`, 중복 `key`(동시 등록 포함) `CONFLICT` |
| `media.list` · `get` | 활성 미디어를 `url`·`created_at`·`updated_at`과 함께 조회(`list`는 `{ items, total }` 반환, `folder_id`·`search`·`kind`·`sort`·`order`·`limit`·`offset` 지원, `get`은 `uses` 포함) | 잘못된 검색·종류·정렬·페이지 입력 `BAD_REQUEST`, 휴지통·미존재 `NOT_FOUND` |
| `media.update` | 단건 메타 수정·폴더 이동·파일 교체(동시 교체 시에도 바뀌기 전 `key`를 모두 24시간 삭제 대기로 등록), 다건 폴더 일괄 이동(폴더의 휴지통 이동이 먼저 적용되면 미디어는 폴더와 함께 휴지통에 들어감) | 미발급/삭제 대기 키·빈 `filename`·잘못된 폴더 `BAD_REQUEST`, 휴지통 포함 시 전체 롤백 `NOT_FOUND` |
| `removeLooseFiles` | 만료된 `loose_files`만 동시 등록과 충돌하지 않게 `storage.remove`로 정리하고 `{ removed, failed }`를 돌려준다 | Operation 아님(`transaction`·`dryRun` 밖에서 호출) |
| `replacePluginMediaUses` · `removePluginMediaUses` | 플러그인이 쓰기 트랜잭션 안에서 출처 정규화·본문 검증·출처/미디어 잠금 아래 `media_uses`를 교체(기존 휴지통 참조 유지)하거나 삭제한다(`media.get`의 `uses`에 포함) | 예약 `source_kind`(`"entry"`·`"template"`)·빈 값·앞뒤 공백·잘못된 UUID·잘못된 본문·없거나 영구 삭제된 미디어·새로 추가한 휴지통 미디어 `BAD_REQUEST` |

---

## 1. 업로드 시작 (`startUpload`)

### 핵심 요구사항

<details>
<summary><strong><code>MED-UPL-1</code></strong> 새 키로 업로드 티켓을 발급하고 임시 파일 목록에 24시간 뒤 만료로 기록한다</summary>

- **전제**: `storage`가 설정되어 있고 `loose_files`가 비어 있다
- **행동**: `mime_type`과 `size`로 `media.startUpload`를 실행한다
- **결과**:
  - `MED-UPL-1.1` 반환값의 `key`가 UUID 형식이다
  - `MED-UPL-1.2` `storage.ticket`이 반환된 `key`와 `{ mime, size }`로 호출된다
  - `MED-UPL-1.3` 반환값의 `url`과 `headers`가 `storage.ticket`의 결과와 같다
  - `MED-UPL-1.4` `loose_files`에 해당 `key`의 행이 생긴다
  - `MED-UPL-1.5` 실행 시각과 해당 행의 `remove_after` 차이가 24시간이다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>MED-UPL-2</code></strong> 스토리지가 설정되지 않은 엔진에서는 업로드를 시작할 수 없다</summary>

- **전제**: `storage` 없이 엔진이 생성되어 있고 `loose_files`가 비어 있다
- **행동**: `mime_type`과 `size`로 `media.startUpload`를 실행한다
- **결과**:
  - `MED-UPL-2.1` `BAD_REQUEST` 오류를 던진다
  - `MED-UPL-2.2` `loose_files`가 비어 있다

</details>

<details>
<summary><strong><code>MED-UPL-3</code></strong> 업로드 시작은 트랜잭션과 시험 실행 안에서 부를 수 없고, 등록 시험 실행은 DB에 남지 않는다</summary>

- **전제**: `storage`가 설정되어 있고 `media.startUpload`로 발급해 올린 파일 하나가 있으며 `media`가 비어 있다
- **행동**: `monti.transaction`과 `monti.dryRun` 콜백의 `tx`를 확인하고, `monti.dryRun` 안에서 발급해 올린 파일로 `media.create`를 실행한다
- **결과**:
  - `MED-UPL-3.1` `transaction`과 `dryRun`의 `tx.media` 모두에 `startUpload`가 노출되지 않는다
  - `MED-UPL-3.2` `media.create`는 `storage.stat`·`url`로 계산한 결과를 돌려주고 `media` 테이블은 비어 있다

</details>

<details>
<summary><strong><code>MED-UPL-4</code></strong> 업로드 티켓 발급은 이벤트 구독자에게 통지하지 않는다</summary>

- **전제**: `storage`가 설정된 엔진에 `onEvent` 구독자가 등록되어 있다
- **행동**: 유효한 `mime_type`과 `size`로 `media.startUpload`를 실행한다
- **결과**:
  - `MED-UPL-4.1` `onEvent` 구독자가 호출되지 않는다

</details>

## 2. 생성 (`create`)

### 핵심 요구사항

<details>
<summary><strong><code>MED-CRT-1</code></strong> 스토리지 파일을 확인해 미디어로 등록하고 임시 목록에서 해당 키만 지운다</summary>

- **전제**: `storage`에 파일이 올라가 있고, 그 `key`와 다른 `key` 하나가 `loose_files`에 들어 있다
- **행동**: 올라간 `key`와 `width`, `height`로 `media.create`를 실행한다
- **결과**:
  - `MED-CRT-1.1` 반환값의 `key`, `filename`(`key`), `mime_type`(`storage.stat`의 `mime`), `size`(`storage.stat`의 `size`), `folder_id`(`null`), `width`, `height`가 일치한다
  - `MED-CRT-1.2` 반환값의 `url`이 `storage.url(key)`이다
  - `MED-CRT-1.3` `media` 테이블에 해당 `id`, `key`, `filename`, `mime_type`, `size`, `folder_id`, `width`, `height`를 가진 행이 저장된다
  - `MED-CRT-1.4` `loose_files`에서 등록한 `key`는 삭제된다
  - `MED-CRT-1.5` `loose_files`에 원래 있던 다른 `key`는 남아 있다
  - `MED-CRT-1.6` 반환값의 `created_at`과 `updated_at`이 실행 전후 시각 사이이다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>MED-CRT-3</code></strong> 스토리지에 파일이 없는 키로는 미디어를 등록할 수 없다</summary>

- **전제**: `storage`가 설정되어 있고 `media.startUpload`로 발급했지만 파일이 올라가지 않은 `key`가 있으며 `media`가 비어 있다
- **행동**: 파일이 없는 그 `key`로 `media.create`를 실행한다
- **결과**:
  - `MED-CRT-3.1` `BAD_REQUEST` 오류를 던진다
  - `MED-CRT-3.2` `media` 테이블이 비어 있다

</details>

<details>
<summary><strong><code>MED-CRT-4</code></strong> 이미 등록된 키로는 미디어를 다시 등록할 수 없다</summary>

- **전제**: `storage`에 파일이 있고, 같은 `key`를 가진 휴지통(`trashed_at` 설정) `media` 행이 하나 있다
- **행동**: 해당 `key`로 `media.create`를 실행한다
- **결과**:
  - `MED-CRT-4.1` `CONFLICT` 오류를 던진다
  - `MED-CRT-4.2` `media` 테이블의 행은 원래 하나 그대로이다

</details>

<details>
<summary><strong><code>MED-CRT-5</code></strong> 미디어 범위가 아닌 폴더에는 미디어를 등록할 수 없다</summary>

- **전제**: `media.startUpload`로 발급해 `storage`에 올린 파일이 있고, 컬렉션 `scope`의 폴더가 하나 있으며 `media`가 비어 있다
- **행동**: 해당 컬렉션 폴더의 `id`를 `folder_id`로 주어 `media.create`를 실행한다
- **결과**:
  - `MED-CRT-5.1` `BAD_REQUEST` 오류를 던진다
  - `MED-CRT-5.2` `media` 테이블이 비어 있다

</details>

<details>
<summary><strong><code>MED-CRT-6</code></strong> 빈 파일 이름으로는 미디어를 등록할 수 없다</summary>

- **전제**: `media.startUpload`로 발급해 `storage`에 올린 파일이 있고 `media`가 비어 있다
- **행동**: 올라간 `key`와 빈 문자열 `filename: ""`로 `media.create`를 실행한다
- **결과**:
  - `MED-CRT-6.1` `BAD_REQUEST` 오류를 던진다
  - `MED-CRT-6.2` `media` 테이블이 비어 있다

</details>

<details>
<summary><strong><code>MED-CRT-7</code></strong> 같은 파일 키로 동시에 미디어를 등록하면 한 건만 성공하고 나머지는 충돌로 거절된다</summary>

- **전제**: `media.startUpload`로 발급해 `storage`에 올린 파일이 있고 `media`가 비어 있다
- **행동**: 같은 `key`로 `media.create` 두 건을 동시에 실행한다
- **결과**:
  - `MED-CRT-7.1` 한 건은 성공하고 나머지 한 건은 `CONFLICT` 오류를 던진다
  - `MED-CRT-7.2` `media` 테이블에 해당 `key`의 행이 정확히 하나만 저장된다

</details>

<details>
<summary><strong><code>MED-CRT-8</code></strong> 파일 크기가 DB 허용 범위를 벗어나면 업로드를 시작하거나 미디어를 등록할 수 없다</summary>

- **전제**: 정상 크기로 `media.startUpload` 발급을 받았지만 실제 `storage`에 `size`가 `2_147_483_648`인 파일이 올라간 `key`가 있고 `media`가 비어 있다
- **행동**: `size: 2_147_483_648`로 `media.startUpload`를 실행하고, 해당 `key`로 `media.create`를 실행한다
- **결과**:
  - `MED-CRT-8.1` 두 호출 모두 `BAD_REQUEST` 오류를 던진다
  - `MED-CRT-8.2` `media` 테이블이 비어 있고 `startUpload` 실패로 `loose_files` 행이 늘지 않는다

</details>

<details>
<summary><strong><code>MED-CRT-9</code></strong> 업로드 시작을 통해 발급받지 않은 키나 삭제 대기 중인 이전 키로는 미디어를 등록할 수 없다</summary>

- **전제**: `storage`에 파일이 올라가 있지만 `media.startUpload`로 발급받지 않은 `key`나, 이전 파일 교체로 삭제 대기 상태가 된 `key`가 있다
- **행동**: 그 `key`로 `media.create`를 실행한다
- **결과**:
  - `MED-CRT-9.1` `BAD_REQUEST` 오류를 던진다
  - `MED-CRT-9.2` `media` 테이블에 새 행이 생기지 않는다

</details>

<details>
<summary><strong><code>MED-CRT-11</code></strong> 미디어 폴더를 휴지통에 보내는 동안 그 폴더에 새 미디어를 등록해도 휴지통 폴더 아래 활성 미디어가 남지 않는다</summary>

- **전제**: `"media"` `scope`의 활성 폴더가 하나 있고, `media.startUpload`로 발급해 `storage`에 올린 파일이 있다
- **행동**: 그 폴더의 `trash.move`가 함께 옮길 항목을 정한 뒤, 그 처리가 끝나기 전에 그 폴더를 `folder_id`로 지정한 `media.create`를 실행한다
- **결과**:
  - `MED-CRT-11.1` `folders` 테이블에서 그 폴더에 `trashed_at`이 설정된다
  - `MED-CRT-11.2` `media` 테이블에 그 폴더를 `folder_id`로 두고 `trashed_at`이 `null`인 행이 없다

</details>

## 3. 조회 (`list` · `get`)

### 핵심 요구사항

<details>
<summary><strong><code>MED-READ-1</code></strong> 지정한 폴더 직속의 미디어만 돌려준다</summary>

- **전제**: 대상 폴더 직속의 미디어, 그 하위 폴더의 미디어, `folder_id`가 `null`인 미디어가 있다
- **행동**: `folder_id`로 대상 폴더의 `id`를 주어 `media.list`를 실행한다
- **결과**:
  - `MED-READ-1.1` 반환값의 `items`에 대상 폴더 직속의 미디어 하나만 있고 `total`이 `1`이다

</details>

<details>
<summary><strong><code>MED-READ-2</code></strong> 폴더를 비워 조회하면 루트 미디어만 돌려준다</summary>

- **전제**: `folder_id`가 `null`인 미디어와 폴더에 속한 미디어가 있다
- **행동**: `folder_id: null`로 `media.list`를 실행한다
- **결과**:
  - `MED-READ-2.1` 반환값의 `items`에 `folder_id`가 `null`인 미디어 하나만 있고 `total`이 `1`이다

</details>

<details>
<summary><strong><code>MED-READ-3</code></strong> 조건 없이 조회하면 모든 활성 미디어를 최근 올린 순으로 URL과 함께 돌려준다</summary>

- **전제**: `storage`가 설정되어 있고, 먼저 올린 루트 미디어, 나중에 올린 폴더 소속 미디어, 휴지통에 들어가 있는(`trashed_at` 설정) 미디어가 있다
- **행동**: 인자 없이 `media.list`를 실행한다
- **결과**:
  - `MED-READ-3.1` 반환값의 `items`에 `trashed_at`이 `null`인 미디어 두 개만 담기고 `total`이 `2`이다
  - `MED-READ-3.2` 반환된 각 항목의 `url`이 `storage.url(key)`이다
  - `MED-READ-3.3` `items`가 나중에 올린 미디어, 먼저 올린 미디어 순서(`created_at` 내림차순)이다

</details>

<details>
<summary><strong><code>MED-READ-4</code></strong> 활성 미디어 1건을 URL 및 사용처 목록과 함께 돌려준다</summary>

- **전제**: `storage`가 설정되어 있고 활성 미디어가 하나 있으며 `media_uses`에 그 미디어를 가리키는 행이 하나 있다
- **행동**: 해당 미디어의 `id`로 `media.get`을 실행한다
- **결과**:
  - `MED-READ-4.1` 반환값의 `id`가 해당 미디어의 `id`이다
  - `MED-READ-4.2` 반환값의 `url`이 `storage.url(key)`이다
  - `MED-READ-4.3` 반환값의 `uses`가 `media_uses`에 기록된 `{ source_kind, source_id, field_path }` 목록이다

</details>

<details>
<summary><strong><code>MED-READ-6</code></strong> 파일 이름 검색어로 대소문자 구분 없이 일치하는 미디어만 찾고 특수 기호는 글자 그대로 비교한다</summary>

- **전제**: 이름이 `"Hero_Banner.png"`, `"HeroXBanner.png"`, `"100%_sale.png"`, `"1000_sale.png"`인 활성 미디어 넷이 있다
- **행동**: `search: "hero_b"`와 `search: "100%"`로 `media.list`를 실행한다
- **결과**:
  - `MED-READ-6.1` `search: "hero_b"`의 `items`에 `"Hero_Banner.png"` 하나만 있고(`"HeroXBanner.png"` 제외) `total`이 `1`이다
  - `MED-READ-6.2` `search: "100%"`의 `items`에 `"100%_sale.png"` 하나만 있고(`"1000_sale.png"` 제외) `total`이 `1`이다

</details>

<details>
<summary><strong><code>MED-READ-7</code></strong> 파일 종류를 지정하면 이미지·동영상·오디오·일반 파일 미디어만 골라 돌려준다</summary>

- **전제**: `mime_type`이 각각 `"image/png"`, `"video/mp4"`, `"audio/mpeg"`, `"application/pdf"`인 활성 미디어 넷이 있다
- **행동**: `kind`를 `"image"`, `"video"`, `"audio"`, `"file"`로 주어 `media.list`를 조회한다
- **결과**:
  - `MED-READ-7.1` `kind: "image"`의 `items`에 `"image/png"` 미디어 하나만 있고 `total`이 `1`이다
  - `MED-READ-7.2` `kind: "video"`의 `items`에 `"video/mp4"` 미디어 하나만 있고 `total`이 `1`이다
  - `MED-READ-7.3` `kind: "audio"`의 `items`에 `"audio/mpeg"` 미디어 하나만 있고 `total`이 `1`이다
  - `MED-READ-7.4` `kind: "file"`의 `items`에 `"application/pdf"` 미디어 하나만 있고 `total`이 `1`이다

</details>

<details>
<summary><strong><code>MED-READ-8</code></strong> 정렬 기준과 방향, 개수와 시작 위치를 지정하면 순서대로 잘라 전체 개수와 함께 돌려준다</summary>

- **전제**: 크기가 작은 미디어(`100`), 중간 미디어(`200`), 큰 미디어(`300`) 셋이 있다
- **행동**: `sort: "size"`, `order: "asc"`, `limit: 2`, `offset: 1`로 `media.list`를 실행한다
- **결과**:
  - `MED-READ-8.1` 반환값의 `items`가 중간 미디어(`200`), 큰 미디어(`300`) 순서의 두 개이다
  - `MED-READ-8.2` 반환값의 `total`이 `3`이다

</details>

<details>
<summary><strong><code>MED-READ-10</code></strong> 글의 모든 언어 작업본과 발행본이 참조하는 미디어를 함께 사용처로 기록한다</summary>

- **전제**: 두 활성 미디어 A·B와 두 언어가 있는 발행 글이 있다. 원문은 단건·다건 미디어 필드, 선택한 조건부 분기의 단건·다건 미디어 필드, 중첩 본문 블록에서 A를 참조한다. 번역도 원문의 단건 필드와 같은 경로로 A를 참조한다
- **행동**: 두 언어의 작업본에서 A를 B로 바꾸되 발행본은 유지한 다음, 원문을 다시 발행하고 마지막으로 번역의 발행을 취소한다. 각 단계마다 A·B의 `media.get`을 조회한다
- **결과**:
  - `MED-READ-10.1` 작업본 수정 뒤 A는 발행본의 모든 해당 경로, B는 작업본의 모든 해당 경로에 사용처가 있다. 같은 글·미디어·경로는 언어와 사본 수에 관계없이 한 번만 기록된다
  - `MED-READ-10.2` 원문 재발행 뒤 A의 사용처는 번역 발행본에 남은 단건 필드 경로 하나뿐이고 B의 사용처는 유지된다
  - `MED-READ-10.3` 번역 발행 취소 뒤 A의 사용처가 비고 B의 작업본·발행본 사용처는 유지된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>MED-READ-5</code></strong> 휴지통에 있는 미디어는 조회할 수 없다</summary>

- **전제**: 휴지통에 들어가 있는(`trashed_at` 설정) 미디어가 하나 있다
- **행동**: 해당 미디어의 `id`로 `media.get`을 실행한다
- **결과**:
  - `MED-READ-5.1` `NOT_FOUND` 오류를 던진다

</details>

<details>
<summary><strong><code>MED-READ-9</code></strong> 빈 검색어나 허용되지 않은 종류·정렬·페이지 값으로는 미디어를 조회할 수 없다</summary>

- **전제**: `storage`가 설정되어 있고 활성 미디어가 하나 있다
- **행동**: 빈 `search`, 잘못된 `kind`, `limit: 0`, 상한을 넘는 `limit: 201`, `offset: -1`로 `media.list`를 실행한다
- **결과**:
  - `MED-READ-9.1` 빈 `search` 호출은 `BAD_REQUEST` 오류를 던진다
  - `MED-READ-9.2` 잘못된 `kind` 호출은 `BAD_REQUEST` 오류를 던진다
  - `MED-READ-9.3` `limit: 0`과 `limit: 201` 호출은 모두 `BAD_REQUEST` 오류를 던진다
  - `MED-READ-9.4` `offset: -1` 호출은 `BAD_REQUEST` 오류를 던진다

</details>

<details>
<summary><strong><code>MED-READ-11</code></strong> 기존 사용처 교정이 끝나기 전에는 불완전한 사용처를 돌려주지 않는다</summary>

- **전제**: 내장 0002까지 적용되었고 발행본에만 쓰인 미디어 사용처가 누락된 DB와, 0003 적용 후 기존 글이 있는 컬렉션의 저장 의미가 등록되었지만 사용처 교정이 아직 완료되지 않은 DB가 있다. 각 DB에 작업본, 발행본, 활성 미디어가 있다
- **행동**: 사용처 교정 전에 글 작업본을 저장하고 발행·발행 취소하며 `entries.get`, `media.list`, `media.get`을 호출한다. 그 뒤 마이그레이션으로 교정하고 다시 `media.get`을 호출한다
- **결과**:
  - `MED-READ-11.1` 글 저장·발행·발행 취소와 글 조회·미디어 목록 조회는 기존 계약대로 성공한다
  - `MED-READ-11.2` 교정 전 활성 미디어의 `media.get`은 사용처 대신 마이그레이션 실행이 필요하다고 알리는 `CONFLICT`로 거절하며 읽기 호출 자체는 DB를 바꾸지 않는다
  - `MED-READ-11.3` 교정이 끝나면 `media.get`은 현재 실제 사본의 정확한 사용처를 돌려준다

</details>

## 4. 수정 (`update`)

### 핵심 요구사항

<details>
<summary><strong><code>MED-UPD-1</code></strong> 단건 수정에서 파일 정보만 주면 지정한 열을 바꾸고 폴더와 파일 키는 유지한다</summary>

- **전제**: 폴더에 속하고 `filename`, `width`, `height`가 들어 있는 미디어가 하나 있다
- **행동**: `id`와 새 `filename`, `width`, `height`만으로 `media.update`를 실행한다
- **결과**:
  - `MED-UPD-1.1` 반환값의 `filename`, `width`, `height`가 새 값이다
  - `MED-UPD-1.2` 반환값의 `folder_id`가 원래 그대로이다
  - `MED-UPD-1.3` 반환값의 `key`가 원래 그대로이다
  - `MED-UPD-1.4` `media` 테이블에서 해당 행의 `filename`, `width`, `height`가 새 값이다

</details>

<details>
<summary><strong><code>MED-UPD-2</code></strong> 단건 수정에서 새 파일 키로 교체하면 MIME·용량·URL을 갱신하고 이전 키를 임시 목록에 넣는다</summary>

- **전제**: `storage`에 다른 `mime`과 `size`의 새 `key`가 올라가 있고 `loose_files`에 들어 있으며, 기존 미디어가 하나 있다
- **행동**: `id`와 새 `key`로 `media.update`를 실행한다
- **결과**:
  - `MED-UPD-2.1` 반환값의 `key`, `mime_type`, `size`(새 파일의 `storage.stat` `mime`·`size`)가 갱신된다
  - `MED-UPD-2.2` 반환값의 `url`이 새 `key`의 `storage.url`이다
  - `MED-UPD-2.3` `media` 테이블에서 해당 행의 `key`, `mime_type`, `size`가 새 값으로 바뀐다
  - `MED-UPD-2.4` `loose_files`에서 새 `key`는 삭제된다
  - `MED-UPD-2.5` `loose_files`에 이전 `key`의 행이 생긴다
  - `MED-UPD-2.6` 실행 시각과 이전 `key` 행의 `remove_after` 차이가 24시간이다

</details>

<details>
<summary><strong><code>MED-UPD-3</code></strong> 다건 수정은 지정한 미디어들을 한 폴더로 일괄 이동한다</summary>

- **전제**: 폴더에 속하지 않은 미디어 두 개와 `"media"` `scope`의 폴더가 하나 있다
- **행동**: 두 미디어의 `ids`와 해당 `folder_id`로 `media.update`를 실행한다
- **결과**:
  - `MED-UPD-3.1` 반환 목록이 요청한 두 미디어의 `{ id, folder_id: 새 folder_id }`로 이루어진다
  - `MED-UPD-3.2` `media` 테이블에서 두 행 모두 `folder_id`가 새 `folder_id`이다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>MED-UPD-4</code></strong> 다건 수정 대상 중 하나라도 휴지통에 있으면 전체 이동을 취소한다</summary>

- **전제**: 폴더에 속하지 않은 활성 미디어 하나, 휴지통에 들어가 있는(`trashed_at` 설정) 미디어 하나, `"media"` `scope`의 폴더가 하나 있다
- **행동**: 두 미디어의 `ids`와 해당 `folder_id`로 `media.update`를 실행한다
- **결과**:
  - `MED-UPD-4.1` `NOT_FOUND` 오류를 던진다
  - `MED-UPD-4.2` `media` 테이블에서 활성 미디어의 `folder_id`가 `null` 그대로이다

</details>

<details>
<summary><strong><code>MED-UPD-5</code></strong> 단건 수정에서 파일 이름을 빈 문자열로 바꿀 수 없다</summary>

- **전제**: 활성 미디어가 하나 있다
- **행동**: 해당 미디어의 `id`와 빈 문자열 `filename: ""`로 `media.update`를 실행한다
- **결과**:
  - `MED-UPD-5.1` `BAD_REQUEST` 오류를 던진다
  - `MED-UPD-5.2` `media` 테이블에서 해당 미디어의 `filename`이 원래 그대로이다

</details>

<details>
<summary><strong><code>MED-UPD-6</code></strong> 단건 수정에서 바꿀 항목이 없거나 같은 파일 키를 다시 주면 기존 미디어를 그대로 돌려준다</summary>

- **전제**: 활성 미디어가 하나 있다
- **행동**: 해당 미디어의 `id`만으로 `media.update`를 실행하고, 이어서 같은 `key`로 `media.update`를 실행한다
- **결과**:
  - `MED-UPD-6.1` 두 호출 모두 기존 미디어와 같은 `id`, `key`, `filename`을 돌려주고 `loose_files`에 행이 생기지 않는다

</details>

<details>
<summary><strong><code>MED-UPD-7</code></strong> 미디어 수정에서 미디어 범위가 아닌 폴더로 옮길 수 없고, 다건 수정에서는 폴더를 비워 루트로 옮길 수 있다</summary>

- **전제**: `"media"` 폴더에 속한 활성 미디어 둘과 컬렉션 `scope`의 폴더가 하나 있다
- **행동**: `media.update`로 미디어를 컬렉션 폴더에 옮긴 뒤, 다건 `media.update`에 `folder_id: null`을 준다
- **결과**:
  - `MED-UPD-7.1` 컬렉션 폴더로 옮기는 호출은 `BAD_REQUEST` 오류를 던진다
  - `MED-UPD-7.2` `folder_id: null` 다건 호출은 두 미디어의 `folder_id`를 모두 `null`로 바꾼다

</details>

<details>
<summary><strong><code>MED-UPD-8</code></strong> 같은 미디어의 파일을 동시에 두 번 교체해도 바뀌기 전 파일들은 모두 삭제 대기 목록에 들어간다</summary>

- **전제**: 기존 키를 가진 활성 미디어가 하나 있고, `media.startUpload`로 발급해 `storage`에 올린 새 키 둘(첫 번째 새 키, 두 번째 새 키)이 있다
- **행동**: 먼저 시작한 첫 번째 새 키의 `media.update`가 끝나기 전에, 같은 미디어에 두 번째 새 키로 `media.update`를 실행한다
- **결과**:
  - `MED-UPD-8.1` 두 호출 모두 성공하고 최종 `media` 행의 `key`가 두 번째 새 키이다
  - `MED-UPD-8.2` `loose_files` 테이블에서 원래 키와 첫 번째 새 키의 행이 각각 `kind`가 `"cleanup"`이고 `remove_after`가 그 키가 교체된 시각의 24시간 뒤이다
  - `MED-UPD-8.3` `loose_files` 테이블에 두 번째 새 키의 행은 없다

</details>

<details>
<summary><strong><code>MED-UPD-9</code></strong> 업로드 시작을 통해 발급받지 않은 키나 삭제 대기 중인 이전 키로는 미디어 파일을 교체할 수 없다</summary>

- **전제**: 기존 활성 미디어가 하나 있고, `storage`에 올라가 있지만 `media.startUpload`로 발급받지 않은 `key`나 이전 파일 교체로 삭제 대기 상태가 된 `key`가 있다
- **행동**: 그 `key`로 기존 미디어의 `media.update`를 실행한다
- **결과**:
  - `MED-UPD-9.1` `BAD_REQUEST` 오류를 던진다
  - `MED-UPD-9.2` 기존 미디어의 `key`가 원래 그대로이다

</details>

<details>
<summary><strong><code>MED-UPD-11</code></strong> 미디어 폴더를 휴지통에 보내는 동안 그 안의 미디어를 폴더 밖으로 옮기려 해도 미디어는 폴더와 함께 휴지통에 들어간다</summary>

- **전제**: `"media"` `scope`의 활성 폴더 안에 활성 미디어가 하나 있다
- **행동**: 그 폴더의 `trash.move`가 함께 옮길 항목을 정한 뒤, 그 처리가 끝나기 전에 그 미디어의 `ids`와 `folder_id: null`로 `media.update`를 실행한다
- **결과**:
  - `MED-UPD-11.1` `folders` 테이블에서 그 폴더에 `trashed_at`이 설정된다
  - `MED-UPD-11.2` `media` 테이블에서 그 미디어의 `folder_id`가 그 폴더이고 `trashed_at`이 그 폴더의 `trashed_at`과 같다

</details>

## 5. 임시 파일 정리 (`removeLooseFiles`)

### 핵심 요구사항

<details>
<summary><strong><code>MED-CLN-1</code></strong> 임시 파일 정리는 삭제 대기 시각이 지난 임시 파일만 스토리지에서 지우고 목록에서 뺀다</summary>

- **전제**: `storage`가 설정되어 있고, 삭제 대기 시각(`remove_after`)이 지금보다 앞선 `loose_files` 행과 뒤인 행이 하나씩 있다
- **행동**: `removeLooseFiles({ db, storage })`를 실행한다
- **결과**:
  - `MED-CLN-1.1` 앞선 행의 `key`로 스토리지의 `remove`를 호출하고 `loose_files` 테이블에서 그 행이 없으며 반환값의 `removed`에 포함된다
  - `MED-CLN-1.2` 뒤인 행은 `loose_files` 테이블에 원래 그대로 있고 그 `key`로는 `remove`를 호출하지 않으며 반환값의 `failed`가 비어 있다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>MED-CLN-2</code></strong> 스토리지에서 지우지 못한 임시 파일은 목록에 남기고 실패 정보를 돌려주며 나머지는 계속 지운다</summary>

- **전제**: `storage`가 설정되어 있고, 삭제 대기 시각이 지금보다 앞선 `loose_files` 행이 둘 있으며 스토리지가 그중 한 `key`를 지울 때만 오류를 던진다
- **행동**: `removeLooseFiles({ db, storage })`를 실행한다
- **결과**:
  - `MED-CLN-2.1` 지울 수 있었던 `key`의 행은 `loose_files` 테이블에서 없어진다
  - `MED-CLN-2.2` 지우지 못한 `key`의 행은 `loose_files` 테이블에 그대로 남는다
  - `MED-CLN-2.3` 오류를 던지지 않고 반환값의 `removed`에 성공 키, `failed`에 실패 키가 담긴다

</details>

<details>
<summary><strong><code>MED-CLN-3</code></strong> 임시 파일 정리와 미디어 등록이 같은 키로 동시에 실행되어도 등록에 성공한 파일이 스토리지에서 지워지지 않는다</summary>

- **전제**: 스토리지에 두 파일(`keyA`, `keyB`)이 올라가 있고 둘 다 삭제 대기 시각이 지난 `loose_files` 행이 있다. `keyA`는 정리가 `storage.remove`를 실행하는 도중 `media.create`가 시작되고, `keyB`는 `media.create`가 `storage.stat`을 실행하는 도중 정리가 시작된다
- **행동**: `keyA`와 `keyB` 각각에 대해 `removeLooseFiles({ db, storage })`와 `media.create`를 동시에 실행한다
- **결과**:
  - `MED-CLN-3.1` 정리가 먼저 잡은 `keyA`는 정리가 완료되어 `removed`에 포함되고 `loose_files`에서 삭제되며, 동시 실행된 `media.create`는 `BAD_REQUEST`로 거절되어 `media`에 저장되지 않는다
  - `MED-CLN-3.2` 등록이 먼저 잡은 `keyB`는 정리가 건너뛰어 `storage.remove`를 호출하지 않고, `media.create`가 성공해 파일이 스토리지에 남고 `media`에 저장되며 `loose_files`에서 삭제된다

</details>

## 6. 플러그인 미디어 사용처 (`replacePluginMediaUses` · `removePluginMediaUses`)

### 핵심 요구사항

<details>
<summary><strong><code>MED-USE-1</code></strong> 플러그인이 본문의 미디어 사용처를 등록하면 출처 ID가 소문자로 정규화되어 미디어 조회에 반영된다</summary>

- **전제**: `storage`가 설정되어 있고 활성 미디어 하나가 있다
- **행동**: 플러그인 쓰기 작업 안에서 그 미디어를 참조하는 본문과 `source_kind: "inbox"`, 대문자 UUID `source_id`, `field_path: "body"`로 `replacePluginMediaUses`를 호출한 뒤 `media.get`을 실행한다
- **결과**:
  - `MED-USE-1.1` `media.get`의 `uses`에 `{ source_kind: "inbox", source_id: 소문자 UUID, field_path: "body" }`가 들어 있다

</details>

<details>
<summary><strong><code>MED-USE-2</code></strong> 플러그인이 미디어 사용처를 교체하면 같은 출처의 이전 기록은 모두 바뀌고 다른 출처의 기록은 유지된다</summary>

- **전제**: 활성 미디어 둘(첫 미디어, 둘째 미디어)이 있고, 첫 미디어는 `(source_kind: "inbox", source_id: 출처 ID)`의 `"old_path"`와 같은 UUID를 쓰는 다른 출처 `(source_kind: "notes", source_id: 출처 ID)`에 함께 등록되어 있다
- **행동**: 플러그인 쓰기 작업 안에서 `(source_kind: "inbox", source_id: 출처 ID)`에 대해 둘째 미디어만 참조하는 본문과 `field_path: "body"`로 `replacePluginMediaUses`를 호출한다
- **결과**:
  - `MED-USE-2.1` `media_uses`에 `(source_kind: "inbox", source_id: 출처 ID)`의 첫 미디어 행이 없다
  - `MED-USE-2.2` `media_uses`에 `(source_kind: "inbox", source_id: 출처 ID, field_path: "body")`의 둘째 미디어 행이 있다
  - `MED-USE-2.3` `media_uses`에 `(source_kind: "notes", source_id: 출처 ID)`의 첫 미디어 행이 그대로 남아 있다

</details>

<details>
<summary><strong><code>MED-USE-3</code></strong> 미디어 참조가 없는 본문으로 교체하면 해당 출처의 사용처가 모두 비워진다</summary>

- **전제**: 활성 미디어 하나가 `(source_kind: "inbox", source_id: 출처 ID)`에 등록되어 있다
- **행동**: 플러그인 쓰기 작업 안에서 텍스트 단락만 있는 본문으로 `replacePluginMediaUses`를 호출한다
- **결과**:
  - `MED-USE-3.1` `media_uses`에 `(source_kind: "inbox", source_id: 출처 ID)`의 행이 없다

</details>

<details>
<summary><strong><code>MED-USE-4</code></strong> 플러그인이 미디어 사용처를 지우면 해당 출처의 기록만 사라지고 다른 출처는 남는다</summary>

- **전제**: 활성 미디어 하나가 플러그인 출처 셋(지울 `"inbox"` 항목, 같은 UUID의 `"notes"` 항목, 다른 UUID의 `"inbox"` 항목)과 글 하나에 함께 등록되어 있다
- **행동**: 플러그인 쓰기 작업 안에서 지울 `"inbox"` 항목에 대해 `removePluginMediaUses`를 호출한다
- **결과**:
  - `MED-USE-4.1` `media_uses`에 지울 `"inbox"` 항목의 행이 없다
  - `MED-USE-4.2` `media_uses`에 같은 UUID의 `"notes"` 항목, 다른 UUID의 `"inbox"` 항목, 글의 행이 그대로 남아 있다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>MED-USE-5</code></strong> 예약된 출처 이름이나 잘못된 출처·경로·본문으로는 플러그인 미디어 사용처를 기록할 수 없다</summary>

- **전제**: 활성 미디어 하나와 유효한 UUID 하나가 있다
- **행동**: 플러그인 쓰기 작업 안에서 `replacePluginMediaUses`를 ① `source_kind`가 `"entry"`·`"template"`·`""`·`" inbox "`인 경우, ② `source_id`가 UUID가 아닌 경우, ③ `field_path`가 `""`·`" body "`인 경우, ④ `validateDoc`에 어긋나는 `doc`인 경우로 호출한다
- **결과**:
  - `MED-USE-5.1` 각 호출이 `BAD_REQUEST` 오류를 던진다
  - `MED-USE-5.2` `media_uses` 테이블이 비어 있다

</details>

<details>
<summary><strong><code>MED-USE-6</code></strong> 예약된 출처 이름이나 잘못된 출처로는 플러그인 미디어 사용처를 지울 수 없다</summary>

- **전제**: 글 하나가 `media_uses`에 등록되어 있다
- **행동**: 플러그인 쓰기 작업 안에서 `removePluginMediaUses`를 `source_kind`가 `"entry"`·`"template"`·`""`·`" inbox "`이거나 `source_id`가 UUID가 아닌 경우로 호출한다
- **결과**:
  - `MED-USE-6.1` 각 호출이 `BAD_REQUEST` 오류를 던진다
  - `MED-USE-6.2` 글의 `media_uses` 행이 그대로 남아 있다

</details>

<details>
<summary><strong><code>MED-USE-7</code></strong> 없거나 휴지통에 있는 미디어는 새로 등록할 수 없고 영구 삭제된 미디어는 기존 본문에 있었어도 등록할 수 없다</summary>

- **전제**: 휴지통에 있는 미디어(휴지통 미디어), 영구 삭제된 미디어의 UUID(삭제된 미디어), 존재하지 않는 UUID가 있다
- **행동**: 플러그인 쓰기 작업 안에서 ① `kept` 없이 휴지통 미디어와 없는 UUID를, ② `kept`에 삭제된 미디어를 담은 기존 본문을 넘겨 삭제된 미디어를 포함한 본문으로 각각 `replacePluginMediaUses`를 호출한다
- **결과**:
  - `MED-USE-7.1` 각 호출이 `BAD_REQUEST` 오류를 던진다
  - `MED-USE-7.2` `media_uses` 테이블이 비어 있다

</details>

<details>
<summary><strong><code>MED-USE-8</code></strong> 기존 본문에 이미 있던 휴지통 미디어는 그대로 둔 채 사용처를 갱신할 수 있다</summary>

- **전제**: 휴지통 미디어 하나가 있고, 플러그인 항목 하나는 휴지통 이동 전에 그 미디어를 본문에 저장해 두었다
- **행동**: 플러그인 쓰기 작업 안에서 기존 본문을 `kept`로 넘기고 같은 휴지통 미디어를 포함한 새 본문으로 `replacePluginMediaUses`를 호출한다
- **결과**:
  - `MED-USE-8.1` `media_uses`에 그 플러그인 항목과 휴지통 미디어의 행이 유지된다

</details>

<details>
<summary><strong><code>MED-USE-9</code></strong> 플러그인 미디어 사용처 교체와 미디어 영구 삭제가 동시에 실행되어도 삭제된 미디어의 고아 사용처나 DB 오류가 남지 않는다</summary>

- **전제**: 휴지통에 있는 미디어 하나와 기존 본문에 그 미디어를 담고 있던 플러그인 항목이 있다
- **행동**: 그 미디어의 `trash.delete`와 기존 본문을 `kept`로 넘긴 플러그인 `replacePluginMediaUses`를 동시에 실행한다
- **결과**:
  - `MED-USE-9.1` `trash.delete`가 성공한다
  - `MED-USE-9.2` `replacePluginMediaUses`는 삭제 전에 성공하거나 `BAD_REQUEST` 오류로 거절되며 외래 키·교착 오류가 나지 않는다
  - `MED-USE-9.3` `media` 테이블에 그 미디어가 없다
  - `MED-USE-9.4` `media_uses` 테이블에 그 미디어의 행이 없다

</details>

<details>
<summary><strong><code>MED-USE-10</code></strong> 같은 출처의 사용처를 서로 다른 본문으로 동시에 교체해도 두 본문의 기록이 섞이지 않는다</summary>

- **전제**: 활성 미디어 둘(첫 미디어, 둘째 미디어)이 있고, 플러그인 출처 하나는 아직 `media_uses` 행이 없다
- **행동**: 같은 `(source_kind: "inbox", source_id)`에 대해 첫 미디어만 담은 본문과 둘째 미디어만 담은 본문으로 `replacePluginMediaUses`를 동시에 실행한다
- **결과**:
  - `MED-USE-10.1` 두 호출 모두 오류 없이 성공한다
  - `MED-USE-10.2` `media_uses`에 해당 출처의 행이 정확히 하나만 남아 있고 첫 미디어 또는 둘째 미디어 중 한쪽의 기록이다

</details>
