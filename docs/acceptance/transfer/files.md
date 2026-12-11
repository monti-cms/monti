# 파일 · 미디어 · 형식 연동 (`exportTo`, `importFrom`) 인수 조건

| 영역 | 하는 일 | 주요 거절 · 경계 |
|---|---|---|
| `exportTo` | `data.export`로 번들을 수집해 미디어 바이너리를 안전한 `media/<id>[.<ext>]` 경로에 저장하고 `TransferFormat`으로 기록한다 | `transfer()` 미등록·`maxMediaBytes` 비정상·`http:`/`https:` 외 스킴·리다이렉트·바이트 초과 `BAD_REQUEST`, 위험 파일명 경로 탈출 차단, 다운로드 실패 오류에 URL 쿼리 비밀값 미노출, 커스텀 형식에 `storage`·`plugins` 미전달 |
| `importFrom` | `TransferFormat`으로 번들을 읽고 미디어 바이너리를 `media.startUpload` + HTTP `PUT`으로 올린 뒤 `data.import`로 원자적 복원한다(왕복 무손실) | `transfer()` 미등록·스토리지 미설정·미디어 파일 누락/크기 불일치/`maxMediaBytes` 초과·커스텀 형식 잘못된 출력 `BAD_REQUEST`, 업로드 오류에 서명 URL·헤더 비밀값 미노출, `dryRun: true`에서 외부 업로드·DB 변경 0 및 빈 `idMap` |

---

## 1. 파일 내보내기 (`exportTo`)

### 핵심 요구사항

<details>
<summary><strong><code>TRF-FIL-1</code></strong> `exportTo`가 `data.export` 결과와 미디어 바이너리를 함께 저장하고 번들의 미디어 항목을 상대 `file` 경로로 바꾼다</summary>

- **전제**: 로컬 HTTP 스토리지 서버와 `transfer()` 플러그인이 등록된 DB에 미디어 폴더, 이미지·일반 파일 미디어 2건, 글 1건이 들어 있다
- **행동**: `exportTo(monti, store)`를 호출한 뒤 `jsonFormat.read(store, { schema, docOptions: {} })`로 읽는다
- **결과**:
  - `TRF-FIL-1.1` 반환값 `format`이 `"json"`, `counts.media`가 `2`, `counts.entries`가 `1`이다
  - `TRF-FIL-1.2` `media.json`의 각 항목에 `file`(`media/<id>[.<ext>]`)이 기록되고 원본 환경의 `url`은 제거되어 있다
  - `TRF-FIL-1.3` `store.read(item.file)`의 바이트가 스토리지 서버가 서빙한 원본 바이너리와 일치한다

</details>

<details>
<summary><strong><code>TRF-FIL-2</code></strong> `exportTo`에 사용자 정의 `TransferFormat`을 넘기면 서버 비밀 객체 없이 `docOptions`만 전달해 기록한다</summary>

- **전제**: `storage`와 커스텀 블록 정의가 설정된 DB에 글 1건이 있고, 받은 인자를 기록하는 사용자 정의 `TransferFormat`(`name: "custom"`)이 있다
- **행동**: `exportTo(monti, store, { format: customFormat })`를 호출한다
- **결과**:
  - `TRF-FIL-2.1` `customFormat.write`가 번들과 `docOptions`만 받고 `storage`·`plugins` 참조는 받지 않는다
  - `TRF-FIL-2.2` 반환값 `format`이 `"custom"`이다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>TRF-FIL-3</code></strong> 미디어 원본 파일 이름에 경로 구분자나 상위 폴더 이동이 들어 있어도 안전한 번들 경로에 저장한다</summary>

- **전제**: 스토리지에 등록된 미디어의 `filename`이 `"../../etc/passwd"`와 `"여름/휴가.PNG"`인 항목 2건이 있다
- **행동**: `exportTo(monti, store)`를 호출한다
- **결과**:
  - `TRF-FIL-3.1` 첫 번째 미디어의 번들 `file` 경로가 `media/<id>`(확장자 없음), 두 번째는 `media/<id>.png`이다
  - `TRF-FIL-3.2` `media.json` 안의 `filename`에는 두 원본 파일 이름이 그대로 유지된다

</details>

<details>
<summary><strong><code>TRF-FIL-4</code></strong> 미디어 다운로드 주소가 `http:`·`https:`가 아니거나 리다이렉트를 응답하거나 `maxMediaBytes`를 넘으면 거절한다</summary>

- **전제**: `file:///etc/passwd` 주소를 반환하는 스토리지, `302` 리다이렉트를 응답하는 로컬 HTTP 서버, 16바이트 본문을 응답하는 로컬 HTTP 서버에 `maxMediaBytes: 8`을 주는 세 가지 환경이 준비되어 있다
- **행동**: 각 환경에서 `exportTo(monti, store, ...)`를 호출한다
- **결과**:
  - `TRF-FIL-4.1` 세 경우 모두 `BAD_REQUEST` 오류를 던진다

</details>

<details>
<summary><strong><code>TRF-FIL-5</code></strong> 미디어 다운로드가 HTTP 오류로 실패할 때 오류 메시지에 URL 쿼리의 서명·비밀값을 노출하지 않는다</summary>

- **전제**: 미디어의 `url`에 `?X-Amz-Signature=top-secret-sig&token=raw-secret`이 포함되어 있고 로컬 HTTP 서버가 `403`을 응답한다
- **행동**: `exportTo(monti, store)`를 호출한다
- **결과**:
  - `TRF-FIL-5.1` 오류를 던지며 오류 메시지에 `403`과 미디어 `id`가 포함된다
  - `TRF-FIL-5.2` 오류 메시지에 `"top-secret-sig"`와 `"raw-secret"`이 포함되지 않는다

</details>

---

## 2. 파일 가져오기 (`importFrom`)

### 핵심 요구사항

<details>
<summary><strong><code>TRF-FIL-6</code></strong> `exportTo`로 내보낸 디렉터리 번들(미디어 바이너리 포함)을 `importFrom`으로 빈 DB에 왕복 복원한다</summary>

- **전제**: 로컬 HTTP 스토리지 서버와 `transfer()` 플러그인이 등록된 원본 DB에 중첩 폴더, 미디어 2건, 미디어 참조 템플릿, 다국어 초안·발행본·변경본 글을 만들고 `exportTo(srcMonti, dirTarget(root))`로 디렉터리에 저장했다
- **행동**: 같은 스키마의 빈 대상 DB에 `importFrom(dstMonti, dirSource(root))`를 호출한다
- **결과**:
  - `TRF-FIL-6.1` `format`이 `"json"`, `dryRun`이 `false`, `counts`의 폴더·미디어·템플릿·글 수가 원본과 일치하고 `skipped`·`warnings`가 비어 있다
  - `TRF-FIL-6.2` 대상 스토리지에 업로드된 미디어 바이트가 원본과 일치하고 대상 DB의 폴더·템플릿·글(초안·발행본·변경본)이 새 ID로 모두 복원되어 있다

</details>

<details>
<summary><strong><code>TRF-FIL-7</code></strong> `importFrom`에 사용자 정의 `TransferFormat`을 넘기면 해당 형식의 `read` 결과를 가져온다</summary>

- **전제**: `read`가 글 1건의 `TransferBundle`을 반환하는 사용자 정의 `TransferFormat`(`name: "custom"`)이 준비되어 있다
- **행동**: `importFrom(monti, store, { format: customFormat })`를 호출한다
- **결과**:
  - `TRF-FIL-7.1` 반환값 `format`이 `"custom"`, `counts.entries`가 `1`이고 대상 DB에 해당 글이 저장된다

</details>

<details>
<summary><strong><code>TRF-FIL-8</code></strong> `importFrom`의 `dryRun: true`는 `data.import` 시험 실행 결과를 돌려주되 외부 업로드와 DB 변경은 전혀 남기지 않는다</summary>

- **전제**: 로컬 HTTP 스토리지 서버가 요청 횟수를 기록하고 있고, 폴더 1건·미디어 1건·글 1건이 담긴 디렉터리 번들과 `onEvent` 구독자가 있다
- **행동**: `importFrom(monti, dirSource(root), { dryRun: true })`를 호출한다
- **결과**:
  - `TRF-FIL-8.1` 반환값 `dryRun`이 `true`, `counts.foldersCreated`가 `1`, `counts.entries`가 `1`, `idMap`의 네 맵이 모두 빈 객체이다
  - `TRF-FIL-8.2` 스토리지 서버에 `PUT` 요청이 0회 발생하고 DB `folders`·`media`·`loose_files`·글 테이블에 행이 하나도 남지 않으며 이벤트가 통지되지 않는다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>TRF-FIL-9</code></strong> `transfer()` 플러그인이 등록되지 않은 엔진에서 `dataOf`를 부르면 거절한다</summary>

- **전제**: `plugins`에 `transfer()`를 등록하지 않은 `monti` 엔진이 있다
- **행동**: `dataOf(monti)`를 호출한다
- **결과**:
  - `TRF-FIL-9.1` `BAD_REQUEST` 오류를 던진다

</details>

<details>
<summary><strong><code>TRF-FIL-13</code></strong> `transfer()` 플러그인이 등록되지 않은 엔진에서 `exportTo`와 `importFrom`을 부르면 거절한다</summary>

- **전제**: `plugins`에 `transfer()`를 등록하지 않은 `monti` 엔진과 저장소가 있다
- **행동**: `exportTo(monti, store)`와 `importFrom(monti, store)`를 각각 호출한다
- **결과**:
  - `TRF-FIL-13.1` 두 호출 모두 `BAD_REQUEST` 오류를 던진다

</details>

<details>
<summary><strong><code>TRF-FIL-10</code></strong> 미디어 바이너리 파일이 빠졌거나 크기가 `media.size`와 다르거나 `maxMediaBytes`를 넘거나 스토리지가 없으면 업로드 전에 거절한다</summary>

- **전제**: 미디어 파일이 없는 저장소, 파일 길이가 `media.size`와 다른 저장소, `maxMediaBytes: 8`을 넘는 16바이트 파일 저장소, 그리고 스토리지 미설정 엔진에 미디어 번들을 넘기는 네 가지 경우가 준비되어 있다
- **행동**: 각 경우에 `importFrom(monti, store, ...)`를 호출한다
- **결과**:
  - `TRF-FIL-10.1` 네 경우 모두 `BAD_REQUEST` 오류를 던진다
  - `TRF-FIL-10.2` 스토리지 서버에 `PUT` 업로드 요청이 0회 발생하고 DB `loose_files`에 티켓이 남지 않는다

</details>

<details>
<summary><strong><code>TRF-FIL-11</code></strong> 미디어 업로드가 실패할 때 오류 메시지에 서명된 업로드 URL의 비밀값이나 헤더를 노출하지 않는다</summary>

- **전제**: `startUpload`가 서명 쿼리(`?X-Amz-Signature=upload-secret-sig`)와 `Authorization: Bearer header-secret` 헤더를 발급하고 로컬 HTTP 서버가 `PUT`에 `500`을 응답한다
- **행동**: 미디어 1건이 담긴 번들로 `importFrom(monti, store)`를 호출한다
- **결과**:
  - `TRF-FIL-11.1` 오류를 던지며 오류 메시지에 `500`과 미디어 `id`가 포함된다
  - `TRF-FIL-11.2` 오류 메시지에 `"upload-secret-sig"`와 `"header-secret"`이 포함되지 않는다

</details>

<details>
<summary><strong><code>TRF-FIL-12</code></strong> 사용자 정의 `TransferFormat`이 잘못된 번들 구조를 반환하면 DB를 건드리기 전에 거절한다</summary>

- **전제**: `read`가 잘못된 UUID와 누락된 필수 키가 있는 비정상 객체를 반환하는 사용자 정의 `TransferFormat`이 있다
- **행동**: `importFrom(monti, store, { format: brokenFormat })`를 호출한다
- **결과**:
  - `TRF-FIL-12.1` `BAD_REQUEST` 오류를 던진다
  - `TRF-FIL-12.2` 대상 DB에 어떤 행도 저장되지 않는다

</details>
