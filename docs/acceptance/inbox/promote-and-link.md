# `promote-and-link` 인수 조건 (2단계)

[`docs/refactor/inbox.md`](../../refactor/inbox.md) 2절(전체 `inboxOf`), 5.4절(`inbox.promote`), 5.5절(`inbox.fetchLink`)의 인수 조건이다. `inboxOf`의 8 / 7 / 4 작업 노출은 [`storage-and-crud.md`](storage-and-crud.md)의 `INB-HLP-1`과 함께 검증한다.

로컬 HTTP·TLS 서버를 쓰는 링크 미리보기 테스트는 프로덕션 코드에 사설망 예외를 두지 않고, 내부 테스트 진입점에서 공개 IP를 돌려주는 통제된 DNS 리졸버와 검증된 연결 대상 IP를 기록하며 로컬 테스트 서버로 연결하는 테스트 커넥터를 사용한다.

| 기능 | 하는 일 | 주요 거절 |
|---|---|---|
| 초안 승격 (`inbox.promote`) | 선택한 조각 1~50개를 전달 순서대로 조각별 검증·병합(블록 ID 재발급·각주 ID 재매핑·비활성 미디어 제거)해 대상 컬렉션 초안을 만들고 글 연결·수정 시각 갱신·선택적 보관(`archive`, 기본 `true`)을 한 트랜잭션으로 처리한다(`dryRun` 지원) | 빈 목록·중복 ID·50개 초과·없는 컬렉션/언어·본문 꺼진 컬렉션에 명시적 `body` 전달·잘못된 직접 `body` `BAD_REQUEST`, 없는 조각 포함 `NOT_FOUND`, 슬러그 중복 `CONFLICT` |
| 링크 미리보기 (`inbox.fetchLink`) | DB 트랜잭션 밖(`effect`)에서 외부 URL을 SSRF·DNS 재바인딩 IP 고정 연결과 리다이렉트(상대 주소 포함 최대 3회)·전체 시간(5초)·`<head>` 조기 중단 및 압축 해제 후 크기(2 MiB) 제한 아래 조회해 HTML `<head>` 메타데이터를 추출한다 | 잘못된 URL·자격 증명·사설/루프백/예약 IP(혼합 DNS 포함)·4회 이상 리다이렉트·`Location` 누락·비-`2xx`·시간/크기 초과·연결/TLS 실패 `BAD_REQUEST`(내부 정보 비노출), `transaction`·`dryRun` 미노출 |

---

## 1. 초안 승격 (`inbox.promote`)

### 핵심 요구사항

<details>
<summary><strong><code>INB-PRM-1</code></strong> 선택한 조각들을 전달 순서대로 합쳐 새 초안을 만들고 원본 조각을 연결·보관한다</summary>

- **전제**: `inbox()` 플러그인이 등록된 엔진에 본문이 켜진(`body: true`) 컬렉션과 `"inbox"` 상태 조각 둘(첫 조각: 제목·링크 제목이 있는 링크·본문, 둘째 조각: 링크 제목 없는 URL·본문)이 있다
- **행동**: `[둘째 조각, 첫 조각]` 순서의 `ids`와 대상 `collection`·`locale`로 `inbox.promote`를 실행한다
- **결과**:
  - `INB-PRM-1.1` 대상 컬렉션에 작업본(`draft`) 글이 새로 생성되고 반환값 `entry`와 일치한다
  - `INB-PRM-1.2` 생성된 글의 `body`에 둘째 조각 내용 뒤에 첫 조각 내용이 순서대로 합쳐지며, 조각 `title`은 `heading`(`attrs: { level: 2 }`), `link`는 `link` 마크가 붙은 `paragraph`(텍스트 `link.title ?? link.url`), `body`는 새 UUID 블록 ID로 들어간다
  - `INB-PRM-1.3` `inbox.item_entries`에 두 조각 모두 새 글과의 연결 행이 저장된다
  - `INB-PRM-1.4` 두 조각 모두 `status`가 `"archived"`로 바뀌고 `updated_at`이 승격 전보다 뒤 시각으로 갱신된다
  - `INB-PRM-1.5` 반환값 `items`가 갱신된 두 조각 요약과 일치하고 `warnings`가 `[]`이다

</details>

<details>
<summary><strong><code>INB-PRM-2</code></strong> 직접 작성한 본문과 필드·슬러그·폴더를 넘겨 승격하면 그 내용으로 초안이 만들어진다</summary>

- **전제**: `inbox()` 플러그인이 등록된 엔진에 본문이 켜진(`body: true`) 컬렉션과 그 컬렉션의 활성 폴더 하나, `"inbox"` 조각 하나가 있다
- **행동**: `fields`, `slug`, `folder_id`, 직접 작성한 `body`, `archive: false`를 넣어 `inbox.promote`를 실행한다
- **결과**:
  - `INB-PRM-2.1` 생성된 초안의 `fields`, `slug`, `folder_id`, `body`가 넘긴 값과 일치한다
  - `INB-PRM-2.2` 조각의 `status`가 `"inbox"` 그대로 유지된다
  - `INB-PRM-2.3` `inbox.item_entries`에 그 조각과 새 글의 연결 행이 저장된다

</details>

<details>
<summary><strong><code>INB-PRM-3</code></strong> 보관을 끄거나 이미 보관된 조각을 승격해도 연결이 추가된 조각의 수정 시각이 갱신된다</summary>

- **전제**: `"inbox"` 조각(인박스 조각)과 이미 `"archived"` 상태인 조각(보관 조각)이 있다
- **행동**: 인박스 조각은 `archive: false`로, 보관 조각은 기본 옵션(`archive` 생략)으로 각각 `inbox.promote`를 실행한다
- **결과**:
  - `INB-PRM-3.1` 인박스 조각의 `status`는 `"inbox"`로 남고 `updated_at`이 승격 전보다 뒤 시각으로 갱신된다
  - `INB-PRM-3.2` 보관 조각의 `status`는 `"archived"`로 남고 `updated_at`이 승격 전보다 뒤 시각으로 갱신된다

</details>

<details>
<summary><strong><code>INB-PRM-4</code></strong> 승격 시 블록 ID가 새로 발급되어도 각주 참조가 같은 조각의 각주 블록을 계속 가리킨다</summary>

- **전제**: 본문이 켜진(`body: true`) 컬렉션과, 중첩 블록·표 셀(`attrs.rows`의 `[[[{ type: "footnoteRef", id }]]]`) 안 `footnoteRef` 및 같은 조각의 `footnote` 블록을 가진 조각 둘(두 조각 모두 동일한 기존 블록 ID 사용)이 있다
- **행동**: 두 조각의 `ids`로 `inbox.promote`를 실행한다
- **결과**:
  - `INB-PRM-4.1` 생성된 글의 `body` 안 모든 블록 ID가 서로 겹치지 않는 새 UUID이다
  - `INB-PRM-4.2` 중첩 블록과 표 셀 안의 각 `footnoteRef.id`가 원래 같은 조각의 새 `footnote` 블록 ID와 일치한다

</details>

<details>
<summary><strong><code>INB-PRM-5</code></strong> 승격 시험 실행은 결과를 미리 계산해 돌려주고 DB에는 아무것도 남기지 않는다</summary>

- **전제**: 본문이 켜진(`body: true`) 컬렉션과 `"inbox"` 조각 하나가 있다
- **행동**: `monti.dryRun` 안에서 `inboxOf(tx).promote`를 실행한다
- **결과**:
  - `INB-PRM-5.1` 반환값에 생성될 `entry`, `items`, `warnings`가 담긴다
  - `INB-PRM-5.2` `dryRun` 종료 후 대상 컬렉션에 글이 없다
  - `INB-PRM-5.3` `dryRun` 종료 후 `inbox.item_entries`가 비어 있고 조각 `status`가 `"inbox"` 그대로이다

</details>

<details>
<summary><strong><code>INB-PRM-17</code></strong> 본문에 이미 같은 주소의 링크가 있는 조각은 초안에 그 링크를 한 번만 넣는다</summary>

- **전제**: 본문이 켜진(`body: true`) 컬렉션과, 본문 문단에 `link.url`로 가는 링크가 있는 조각, 본문 표 셀에 그 링크가 있는 조각, 본문에 다른 주소의 링크만 있는 조각이 있다
- **행동**: 세 조각의 `ids`로 `inbox.promote`를 실행한다
- **결과**:
  - `INB-PRM-17.1` 생성된 글의 `body`에서 앞의 두 조각은 본문 블록만 들어가고, 셋째 조각만 `link` 문단이 본문 앞에 더해진다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>INB-PRM-6</code></strong> 본문이 꺼진 컬렉션으로 승격하면 본문과 제목·링크 본문화를 건너뛰고 경고를 돌려준다</summary>

- **전제**: 본문이 꺼진(`body: false`) 컬렉션과 제목·링크만 있는 `"inbox"` 조각 하나가 있다
- **행동**: `body`를 생략하고 그 컬렉션으로 `inbox.promote`를 실행한다
- **결과**:
  - `INB-PRM-6.1` 대상 컬렉션에 `body` 키가 없는 초안이 생성된다
  - `INB-PRM-6.2` 반환값 `warnings`에 `{ kind: "dropped_body" }`가 포함된다
  - `INB-PRM-6.3` 조각이 새 글에 연결되고 `status`가 `"archived"`로 바뀐다

</details>

<details>
<summary><strong><code>INB-PRM-7</code></strong> 본문이 꺼진 컬렉션에 직접 본문을 넘기거나 잘못된 본문을 직접 넘기면 승격할 수 없다</summary>

- **전제**: 본문이 꺼진(`body: false`) 컬렉션, 본문이 켜진(`body: true`) 컬렉션, `"inbox"` 조각 하나가 있다
- **행동**: ① `body: false` 컬렉션에 유효한 `body`를 넘기는 `inbox.promote`, ② `body: true` 컬렉션에 `validateDoc`에 어긋나는 `body`를 직접 넘기는 `inbox.promote`를 실행한다
- **결과**:
  - `INB-PRM-7.1` 두 호출 모두 `BAD_REQUEST` 오류를 던진다
  - `INB-PRM-7.2` 두 컬렉션 모두 글이 생성되지 않는다
  - `INB-PRM-7.3` `inbox.item_entries`가 비어 있고 조각 `status`가 `"inbox"` 그대로이다

</details>

<details>
<summary><strong><code>INB-PRM-8</code></strong> 승격할 조각에 휴지통 이동이나 영구 삭제된 미디어가 있으면 해당 참조만 제거하고 활성 미디어는 새 글에도 기록한다</summary>

- **전제**: 본문이 켜진(`body: true`) 컬렉션과 활성 미디어 셋(유지 미디어, 휴지통 보낼 미디어, 영구 삭제할 미디어)을 참조하는 `"inbox"` 조각 하나를 먼저 저장한 뒤, 휴지통 보낼 미디어는 `trash.move`로, 영구 삭제할 미디어는 `trash.move` → `trash.delete`로 정리했다(`attrs.mediaId`와 `attrs.mediaIds` 모두 포함)
- **행동**: 그 조각으로 `inbox.promote`를 실행한다
- **결과**:
  - `INB-PRM-8.1` 생성된 초안의 블록에서 휴지통·삭제된 미디어 ID만 제거되고 유지 미디어 ID와 블록 나머지 속성은 유지된다
  - `INB-PRM-8.2` `warnings`에 제거된 두 미디어에 대한 `{ kind: "dropped_reference", item_id, path: "body", refId }` 항목이 담긴다
  - `INB-PRM-8.3` `media_uses`에 유지 미디어에 대한 새 글 행(`source_kind: "entry", source_id: entry.id, field_path: "body"`)이 추가되고 기존 인박스 사용처 행도 유지된다

</details>

<details>
<summary><strong><code>INB-PRM-9</code></strong> 여러 조각 중 일부만 현재 블록 규칙과 맞지 않으면 그 조각 본문만 건너뛰고 자동 보관하지 않는다</summary>

- **전제**: 커스텀 블록이 등록된 엔진에서 저장한 조각(비호환 조각)과 일반 단락 본문을 담은 조각(정상 조각)이 모두 `"inbox"` 상태로 있고, 엔진은 그 커스텀 블록 정의 없이 다시 시작되었다
- **행동**: `[비호환 조각, 정상 조각]`으로 본문이 켜진 컬렉션에 `inbox.promote`를 실행한다
- **결과**:
  - `INB-PRM-9.1` 생성된 초안의 `body`에 정상 조각의 본문만 포함된다
  - `INB-PRM-9.2` `warnings`에 비호환 조각의 `item_id`와 `issues`가 담긴 `{ kind: "incompatible_body", item_id, issues }`가 포함된다
  - `INB-PRM-9.3` 정상 조각은 `"archived"`로 바뀌고 비호환 조각은 `"inbox"` 상태를 유지한다
  - `INB-PRM-9.4` 두 조각 모두 `inbox.item_entries`에 새 글과 연결되고 `updated_at`이 갱신된다

</details>

<details>
<summary><strong><code>INB-PRM-10</code></strong> 승격할 조각 본문이 모두 현재 블록 규칙과 맞지 않으면 본문 없는 초안을 만들고 자동 보관하지 않는다</summary>

- **전제**: 커스텀 블록이 등록된 엔진에서 저장한 본문만 있는 `"inbox"` 조각 하나가 있고, 엔진은 그 커스텀 블록 정의 없이 다시 시작되었다
- **행동**: 그 조각으로 본문이 켜진(`body: true`) 컬렉션에 `inbox.promote`를 실행한다
- **결과**:
  - `INB-PRM-10.1` 생성된 초안에 `body` 키가 없다
  - `INB-PRM-10.2` `warnings`에 `{ kind: "incompatible_body", item_id, issues }`가 포함된다
  - `INB-PRM-10.3` 조각은 새 글에 연결되고 `updated_at`이 갱신되며 `status`는 `"inbox"` 그대로이다

</details>

<details>
<summary><strong><code>INB-PRM-11</code></strong> 최대 50개까지 승격할 수 있고 빈 목록·중복 ID·50개 초과·없는 컬렉션이나 언어는 거절한다</summary>

- **전제**: `"inbox"` 조각 51개가 저장되어 있다
- **행동**: 50개 조각으로 `inbox.promote`를 실행하고, 이어서 `ids: []`, 대소문자만 다른 동일 UUID 중복 `[id, id.toUpperCase()]`, 51개 ID 목록, 없는 `collection`, 스키마에 없는 `locale`로 각각 `inbox.promote`를 호출한다
- **결과**:
  - `INB-PRM-11.1` 50개 조각 승격은 성공한다
  - `INB-PRM-11.2` 나머지 다섯 잘못된 호출은 모두 `BAD_REQUEST` 오류를 던지고 추가 글이나 연결을 만들지 않는다

</details>

<details>
<summary><strong><code>INB-PRM-12</code></strong> 승격 대상 중 없는 조각이 하나라도 있으면 초안을 만들지 않고 전체를 거절한다</summary>

- **전제**: `"inbox"` 조각 하나와 존재하지 않는 UUID 하나가 있다
- **행동**: `[있는 ID, 없는 ID]`로 `inbox.promote`를 실행한다
- **결과**:
  - `INB-PRM-12.1` `NOT_FOUND` 오류를 던진다
  - `INB-PRM-12.2` 대상 컬렉션에 글이 없다
  - `INB-PRM-12.3` `inbox.item_entries`가 비어 있고 기존 조각 `status`가 `"inbox"` 그대로이다

</details>

<details>
<summary><strong><code>INB-PRM-13</code></strong> 같은 컬렉션·언어에 같은 슬러그의 활성 초안이 이미 있으면 승격이 충돌로 거절되고 조각도 바뀌지 않는다</summary>

- **전제**: 대상 컬렉션과 언어에 슬러그 `"dup-slug"`의 활성 작업본 글 하나와 `"inbox"` 조각 하나가 있다
- **행동**: 같은 컬렉션·언어와 `slug: "dup-slug"`로 `inbox.promote`를 실행한다
- **결과**:
  - `INB-PRM-13.1` `CONFLICT` 오류를 던진다
  - `INB-PRM-13.2` `inbox.item_entries`가 비어 있고 조각 `status`가 `"inbox"` 그대로이다

</details>

<details>
<summary><strong><code>INB-PRM-14</code></strong> 같은 조각을 동시에 두 번 승격할 때 슬러그가 없으면 두 초안이 모두 연결되고 같은 슬러그면 한쪽만 성공한다</summary>

- **전제**: `"inbox"` 조각 둘(슬러그 없음 대상, 같은 슬러그 대상)이 있다
- **행동**: ① 슬러그 없이 같은 조각으로 `inbox.promote` 둘을 동시에 실행하고, ② 같은 `slug`로 같은 조각의 `inbox.promote` 둘을 동시에 실행한다
- **결과**:
  - `INB-PRM-14.1` ①은 두 호출 모두 성공해 서로 다른 초안 2개가 생성되고 `inbox.item_entries`에 두 연결이 모두 저장된다
  - `INB-PRM-14.2` ②는 정확히 하나만 성공하고 나머지 하나는 `CONFLICT` 오류를 던지며 초안과 연결이 각 1건만 남는다

</details>

<details>
<summary><strong><code>INB-PRM-15</code></strong> 같은 조각 묶음에 서로 반대 순서의 승격과 다건 삭제가 동시에 들어와도 교착 없이 원자적으로 처리된다</summary>

- **전제**: `"inbox"` 조각 둘(조각1, 조각2)이 있다
- **행동**: `ids: [조각1, 조각2]`의 `inbox.promote`와 `ids: [조각2, 조각1]`의 `inbox.delete`를 동시에 실행한다
- **결과**:
  - `INB-PRM-15.1` `inbox.delete`가 교착 없이 성공하고 두 조각이 모두 `inbox.items`에서 삭제된다
  - `INB-PRM-15.2` `inbox.promote`가 먼저 성공하면 대상 컬렉션에 글 1개가 남고, 뒤늦게 `NOT_FOUND`로 거절되면 글이 0개이다
  - `INB-PRM-15.3` `inbox.item_entries`에 삭제된 조각의 행이 없다

</details>

<details>
<summary><strong><code>INB-PRM-16</code></strong> 승격과 대상 폴더의 휴지통 이동이 겹쳐 글 생성이 거절되면 조각의 연결과 상태도 바뀌지 않는다</summary>

- **전제**: 대상 컬렉션의 활성 폴더 하나와 `"inbox"` 조각 하나가 있다
- **행동**: 그 폴더의 `trash.move`와 그 `folder_id`로 지정한 `inbox.promote`를 동시에 실행한다
- **결과**:
  - `INB-PRM-16.1` `inbox.promote`가 `BAD_REQUEST`로 거절되면 대상 컬렉션에 글이 없고 `inbox.item_entries`가 비어 있으며 조각 `status`가 `"inbox"` 그대로이다
  - `INB-PRM-16.2` `inbox.promote`가 먼저 성공하면 생성된 글이 폴더와 함께 휴지통에 들어가고 조각과 연결된다

</details>

---

## 2. 링크 미리보기 (`inbox.fetchLink`)

### 핵심 요구사항

<details>
<summary><strong><code>INB-LNK-1</code></strong> HTML과 XHTML 페이지의 head에서 Open Graph 메타를 우선 추출하고 body 안 가짜 메타는 무시한다</summary>

- **전제**: 로컬 HTTP 서버가 `text/html` 페이지(`og:title`·`og:description`·상대 경로 `og:image`·`og:site_name` 및 `<body>` 안 가짜 `<meta property="og:description">`)와 `application/xhtml+xml` 페이지(`<body>`에만 `<title>`·`<meta>`가 있고 `<head>`에는 `<title>`만 있음)를 응답한다
- **행동**: 두 페이지에 대해 링크 미리보기 조회를 실행한다
- **결과**:
  - `INB-LNK-1.1` `text/html` 응답에서 `og:title`, `og:description`, 절대화된 `og:image`, `og:site_name`을 돌려준다
  - `INB-LNK-1.2` `application/xhtml+xml` 응답에서 `<head>`의 `<title>`만 채우고 `<body>` 안 가짜 메타는 `null`로 무시한다

</details>

<details>
<summary><strong><code>INB-LNK-2</code></strong> Open Graph가 없으면 Twitter 카드와 기본 head 메타 순으로 제목·설명·이미지·사이트명을 채운다</summary>

- **전제**: 로컬 HTTP 서버가 `twitter:*` 메타만 있는 페이지와 `<title>`·`<meta name="description">`만 있는 페이지를 각각 응답한다
- **행동**: 두 페이지에 대해 링크 미리보기 조회를 실행한다
- **결과**:
  - `INB-LNK-2.1` Twitter 페이지는 `twitter:title`, `twitter:description`, `twitter:image`, 호스트명 `site_name`을 돌려준다
  - `INB-LNK-2.2` 기본 페이지는 `<title>`, `<meta name="description">`, `image: null`, 호스트명 `site_name`을 돌려준다

</details>

<details>
<summary><strong><code>INB-LNK-3</code></strong> 리다이렉트는 상대 주소를 포함해 최대 3회까지 따라가고 최종 주소 기준으로 이미지와 사이트명을 계산한다</summary>

- **전제**: 로컬 HTTP 서버가 상대 `Location`을 포함한 3회 연속 `302` 리다이렉트 끝에 다른 호스트의 최종 HTML 페이지(상대 경로 `og:image`, `og:site_name` 없음)를 응답한다
- **행동**: 시작 주소로 링크 미리보기 조회를 실행한다
- **결과**:
  - `INB-LNK-3.1` 반환값 `url`이 3회 리다이렉트 뒤 최종 주소이다
  - `INB-LNK-3.2` 반환값 `image`가 최종 주소 기준으로 절대화된 URL이고 `site_name`이 최종 호스트명이며 `title`이 최종 페이지의 제목이다

</details>

<details>
<summary><strong><code>INB-LNK-4</code></strong> HTML이 아닌 응답은 본문을 파싱하지 않고 최종 주소와 호스트명만 돌려준다</summary>

- **전제**: 로컬 HTTP 서버가 `Content-Type: application/json` 본문에 `<title>가짜</title>`을 담아 응답한다
- **행동**: 그 주소로 링크 미리보기 조회를 실행한다
- **결과**:
  - `INB-LNK-4.1` 반환값이 `{ url, title: null, description: null, image: null, site_name: 호스트명 }`과 일치한다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>INB-LNK-5</code></strong> 허용되지 않은 스킴·자격 증명 포함·제어 문자·길이 초과 주소는 요청을 보내지 않고 거절한다</summary>

- **전제**: `inbox()` 플러그인이 등록된 엔진이 있다
- **행동**: `javascript:alert(1)`, `file:///etc/passwd`, `ftp://example.com`, `http://user:pass@example.com`, 제어 문자 포함 URL, 2,049자 URL로 `inbox.fetchLink`를 호출한다
- **결과**:
  - `INB-LNK-5.1` 각 호출이 `BAD_REQUEST` 오류를 던진다

</details>

<details>
<summary><strong><code>INB-LNK-6</code></strong> 루프백·사설망·링크 로컬·CGNAT·미지정·멀티캐스트·예약 IP와 사설 IP가 섞인 DNS 응답은 연결 전에 차단한다</summary>

- **전제**: `inbox()` 플러그인이 등록된 엔진과 연결 시도를 세는 로컬 서버, 그리고 공개 IP와 사설 IP(`10.0.0.1`)를 함께 돌려주거나 Node에서 연결 주소로 해석할 수 없는 scope 포함 IPv6(예: `2606:4700:abcd:abcd:abcd:abcd:12.12.12.12%scope0` 또는 `2606:4700:abcd:abcd:abcd:abcd:123.123.123.123%scope0`)를 돌려주는 테스트 리졸버가 있다
- **행동**: 로컬 루프백 주소, `http://localhost/`, `http://10.0.0.1/`, `http://172.16.0.1/`, `http://192.168.1.1/`, `http://169.254.169.254/latest/meta-data/`, `http://100.64.0.1/`, `http://0.0.0.0/`, `http://224.0.0.1/`, `http://[::]/`, `http://[::1]/`, `http://[fc00::1]/`, `http://[fe80::1]/`, `http://[ff02::1]/`, `http://[::ffff:127.0.0.1]/`, `http://[::ffff:93.184.216.34]/`로 `inbox.fetchLink`를 호출하고, 혼합 DNS 및 연결 주소로 해석할 수 없는 DNS 호스트도 조회한다
- **결과**:
  - `INB-LNK-6.1` 모든 호출이 `BAD_REQUEST` 오류를 던진다
  - `INB-LNK-6.2` 로컬 서버와 커넥터에 단 한 번의 연결 시도도 발생하지 않는다

</details>

<details>
<summary><strong><code>INB-LNK-7</code></strong> 사설망 리다이렉트와 DNS 재바인딩을 막고 각 홉에서 검증된 IP로 원래 Host와 TLS SNI를 유지해 연결한다</summary>

- **전제**: ① 공개 주소 첫 홉이 `http://127.0.0.1/?secret=tok`로 `302` 리다이렉트하는 서버, ② 첫 DNS 조회에서는 공개 IP를 돌려주고 두 번째 조회에서는 `127.0.0.1`을 돌려주는 리졸버와 연결 IP·`Host` 헤더를 기록하는 서버, ③ 자체 서명 인증서로 TLS SNI를 검증하는 HTTPS 서버가 있다. ②의 공개 IP에는 일반 IPv6, IPv4를 포함한 45자 IPv6(`2606:4700:abcd:abcd:abcd:abcd:123.123.123.123`), Node가 연결 주소로 해석할 수 있는 scope 포함 IPv6(`2606:4700:abcd:abcd:abcd:abcd:1.12.12.12%scope0`, 원문은 45자 초과)도 포함한다
- **행동**: ① 사설망 리다이렉트 주소, ② 각 공개 IP의 DNS 재바인딩 주소, ③ 인증서 불일치 HTTPS 주소로 각각 링크 미리보기 조회를 실행한다
- **결과**:
  - `INB-LNK-7.1` ① 호출은 `BAD_REQUEST` 오류를 던지고 루프백 연결이 일어나지 않으며 오류 메시지에 `"127.0.0.1"`과 `"secret=tok"`이 노출되지 않는다
  - `INB-LNK-7.2` ② 각 호출은 첫 조회로 검증한 공개 IP 원문(있는 scope 포함)으로 직접 연결하고 원래 호스트의 `Host` 헤더를 전달해 성공한다
  - `INB-LNK-7.3` ③ 호출은 검증되지 않은 TLS 인증서를 `BAD_REQUEST` 오류로 거절한다

</details>

<details>
<summary><strong><code>INB-LNK-8</code></strong> 리다이렉트 4회 이상·Location 누락·실패 HTTP 상태·연결 실패는 내부 정보를 숨기고 거절한다</summary>

- **전제**: 로컬 HTTP 서버가 ① 4회 연속 `302` 리다이렉트, ② `Location` 헤더 없는 `302`, ③ `500` 오류 응답, ④ 연결 즉시 종료를 각각 제공한다
- **행동**: 네 경로에 대해 링크 미리보기 조회를 실행한다
- **결과**:
  - `INB-LNK-8.1` 네 호출 모두 `BAD_REQUEST` 오류를 던진다
  - `INB-LNK-8.2` 던진 오류 메시지와 `details`에 스택 추적이나 내부 사설 IP가 포함되지 않는다

</details>

<details>
<summary><strong><code>INB-LNK-9</code></strong> 여러 홉에 걸친 전체 응답 시간이 5초를 넘으면 중단하고 거절한다</summary>

- **전제**: 로컬 HTTP 서버가 첫 홉에서 2.8초 지연 후 `302` 리다이렉트하고 두 번째 홉에서 다시 2.8초 지연해 응답한다(각 홉은 5초 미만이나 합계 5.6초)
- **행동**: 시작 주소로 링크 미리보기 조회를 실행한다
- **결과**:
  - `INB-LNK-9.1` `BAD_REQUEST` 오류를 던진다

</details>

<details>
<summary><strong><code>INB-LNK-10</code></strong> `</head>`에서 읽기를 조기 중단하고 압축 해제 후 `<head>`가 2 MiB까지는 허용하며 넘으면 거절한다</summary>

- **전제**: 로컬 HTTP 서버가 ① `<head>`가 정확히 2,097,152바이트인 무압축 HTML, ② 짧은 `<head>` 뒤에 2 MiB를 넘는 `<body>`가 이어지는 HTML, ③ `<head>`가 닫히지 않은 채 2,097,153바이트를 넘는 무압축·`gzip`·`deflate`·`br` HTML을 각각 응답한다
- **행동**: 각 경로에 대해 링크 미리보기 조회를 실행한다
- **결과**:
  - `INB-LNK-10.1` 정확히 2,097,152바이트 `<head>` 응답과 `</head>` 뒤 본문이 2 MiB를 넘는 응답은 모두 성공해 제목을 돌려준다
  - `INB-LNK-10.2` `<head>`가 2,097,153바이트를 넘는 무압축·`gzip`·`deflate`·`br` 응답은 모두 `BAD_REQUEST` 오류를 던진다

</details>

<details>
<summary><strong><code>INB-LNK-11</code></strong> 추출한 이미지 주소가 허용되지 않은 스킴이나 길이 상한을 넘으면 버리고 나머지 메타만 돌려준다</summary>

- **전제**: 로컬 HTTP 서버가 유효한 `og:title`과 함께 `og:image`에 `javascript:alert(1)`, `data:image/png;base64,AA`, 2,049자 URL을 각각 담은 HTML 페이지를 제공한다
- **행동**: 세 페이지에 대해 링크 미리보기 조회를 실행한다
- **결과**:
  - `INB-LNK-11.1` 세 호출 모두 성공해 `title`은 유지되고 `image`는 `null`이다

</details>

<details>
<summary><strong><code>INB-LNK-12</code></strong> 링크 미리보기와 승격은 작업 명세에 각각 외부 효과와 쓰기로 등록된다</summary>

- **전제**: `inbox()` 플러그인이 등록된 엔진이 있다
- **행동**: `monti.spec()`을 조회하고 `monti.transaction`·`monti.dryRun`의 `tx.inbox`를 확인한다
- **결과**:
  - `INB-LNK-12.1` `monti.spec()`에서 `inbox.fetchLink`의 `kind`가 `"effect"`이고 `inbox.promote`의 `kind`가 `"write"`이다
  - `INB-LNK-12.2` `transaction`과 `dryRun`의 `tx.inbox`에는 `fetchLink`가 노출되지 않는다

</details>
