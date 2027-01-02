# `shared/api/` (HTTP 클라이언트 어댑터 · 파일 업로드 전송기) 인수 조건

[`docs/refactor/admin.md`](../../../refactor/admin.md) 3~5절, [`docs/acceptance/http/client.md`](../../http/client.md), [`docs/acceptance/admin/README.md`](../README.md)를 바탕으로 정한 `createHttpAdminClient`와 `putFile`의 인수 조건이다.

| 영역 | 하는 일 | 주요 경계 · 거절 |
|---|---|---|
| HTTP 어댑터 (`createHttpAdminClient`) | `@monti-cms/http/client`를 감싸 코어 10개 리소스와 통합 호출기(`call`)를 제공한다. 목록 조회(`entries.list`), 단건 조회(`entries.get`), 단건 수정(`entries.update`), 고유 동작(`keys.check`), 세션 조회·로그인·로그아웃(`session.get`·`create`·`delete`), `baseUrl`·`credentials`·`headers` 옵션, 플러그인 리소스 호출, `dryRun` 시험 실행을 전달하고 JSON 응답을 돌려준다 | `?`·`#` 포함 `baseUrl` 생성 시 `BAD_REQUEST` 거절, 읽기/외부 효과 `dryRun` 서버 거절 전달, 서버 도메인 오류의 `AdminClientError` 변환(코드·메시지·상세 유지), 비표준 HTML·허용 밖 HTTP 오류(`405`·`413`)·깨진 `200` JSON·네트워크 오류의 `INTERNAL_ERROR` 정규화(원문·비밀 비노출·자동 재시도 없음), 사전·진행 중 취소 신호(`abort(null)`·`UNAUTHORIZED` 사유 포함)의 원래 사유 전파(미호출·래핑·만료 오인 금지), `session` 리소스 `401`의 만료 재조회 비발동, 예약·경로 탐색 리소스/액션 이름의 요청 전 거절, `admin` 리소스 미노출 |
| 파일 업로드 전송기 (`putFile`) | 발급받은 업로드 주소와 헤더로 파일 바이트를 `XMLHttpRequest` `PUT` 전송하고 계산 가능한 진행률(`0..100` 정수)을 알린다 | 허용 스킴(`https:`·`http:`·동일 출처 상대 경로 `/...`, `//...` 제외) 외 업로드 주소의 XHR 생성 전 거절(URL·헤더 비밀 비노출), 2xx 외 상태 응답·네트워크 끊김 시 실패(URL·헤더 비밀 비노출), 사전 취소 신호 시 요청 미전송 및 원래 사유 거절, 진행 중 취소 시 `xhr.abort()` 호출 및 원래 사유 거절, 성공·실패 종료 후 취소 리스너 해제 |

> **공통 계약**:
> - **번들 경계**: `packages/admin/src/shared/api/http-client.ts`와 런타임 코드는 `@monti-cms/http/client`만 `import`하며, `@monti-cms/http` 서버 입구(`handler/`·`routing/`·루트)와 `@monti-cms/core` 런타임은 가져오지 않는다(`.dependency-cruiser.cjs`로 자동 강제, `@monti-cms/http`는 `packages/admin/package.json`의 런타임 `dependencies`에 선언한다).
> - **발행·취소 비교 입력**: Storybook·데모의 메모리 API도 `entries.publish`·`entries.unpublish`의 필수 입력 및 버전 보호 계약은 실제 Core와 같다. HTTP 어댑터는 비교 입력을 임의로 보충·갱신하지 않는다.
> - **오류 정규화**: 허용 코드 집합(`BAD_REQUEST`·`UNAUTHORIZED`·`FORBIDDEN`·`NOT_FOUND`·`CONFLICT`·`INTERNAL_ERROR`)은 그대로 유지하고, 그 밖의 HTTP 코드(`METHOD_NOT_ALLOWED`·`PAYLOAD_TOO_LARGE`·`INVALID_RESPONSE`)와 네트워크 오류는 `details`가 없고 안전한 고정 문구(`"요청을 처리하지 못했어요"`)만 담은 `INTERNAL_ERROR` `AdminClientError`로 정규화한다. 비표준 예외·허용 밖 HTTP 오류·응답 HTML·요청 비밀값의 원문은 노출하지 않으며 자동 재시도는 하지 않는다.
> - **취소 신호 보존**: `signal`이 취소되면 `AdminClientError`로 감싸지 않고 `signal.reason`(없으면 `AbortError` `DOMException`) 값을 그대로 던지며(`abort(null)`·`UNAUTHORIZED` 사유 포함), `onUnauthorized`를 호출하지 않는다.
> - **업로드 주소 정책**: `putFile`은 `https:`·`http:` 절대 URL 또는 기준 출처로 해석했을 때 동일 출처의 `http:`·`https:` URL이 되는 상대 경로(`/...`)만 허용한다(`//...`, `/\...`, `javascript:` 등 다른 출처나 비허용 스킴으로 해석되는 주소는 거절). 허용되지 않은 주소는 `XMLHttpRequest`를 열기 전에 거절하며, 업로드 오류 메시지에는 서명된 `ticket.url`이나 `ticket.headers` 값을 싣지 않는다.

---

## 1. HTTP 어댑터 (`createHttpAdminClient`, `[unit]`)

### 핵심 요구사항

<details>
<summary><strong><code>ADM-API-1</code></strong> <code>[unit]</code> 글 목록을 조회하면 필터 조건을 쿼리로 붙여 요청하고 응답 결과를 돌려준다</summary>

- **전제**: 요청 메서드·URL·옵션을 기록하고 `200` JSON 응답(`{ items: [], total: 0 }`)을 돌려주는 커스텀 `fetch`로 `createHttpAdminClient({ fetch })`를 만들었다
- **행동**: `client.entries.list({ collection: "posts", folder_id: null, publication: ["draft", "changed"], limit: 20 })`를 호출한다
- **결과**:
  - `ADM-API-1.1` `GET` 메서드로 `"/api/entries"` 경로에 `collection=posts`, `folder_id=null`, `publication=draft`, `publication=changed`, `limit=20` 쿼리가 붙어 요청된다
  - `ADM-API-1.2` 요청 `credentials`가 `"same-origin"`이다
  - `ADM-API-1.3` 반환값이 `{ items: [], total: 0 }`이다

</details>

<details>
<summary><strong><code>ADM-API-26</code></strong> <code>[unit]</code> 글 하나를 조회하면 경로에 id를 싣고 언어와 초안 옵션을 쿼리로 보낸다</summary>

- **전제**: 요청 메서드·URL·헤더·본문을 기록하고 `200` JSON 응답(`{ id: "00000001-0000-4000-8000-000000000001", locale: "ko" }`)을 돌려주는 커스텀 `fetch`로 `createHttpAdminClient({ fetch })`를 만들었다
- **행동**: `client.entries.get({ id: "00000001-0000-4000-8000-000000000001", locale: "ko", draft: true })`를 호출한다
- **결과**:
  - `ADM-API-26.1` `GET` 메서드로 `"/api/entries/00000001-0000-4000-8000-000000000001?locale=ko&draft=true"`에 요청된다
  - `ADM-API-26.2` 요청 본문과 `content-type` 헤더가 없다
  - `ADM-API-26.3` 반환값이 `{ id: "00000001-0000-4000-8000-000000000001", locale: "ko" }`이다

</details>

<details>
<summary><strong><code>ADM-API-2</code></strong> <code>[unit]</code> 글 하나를 수정하면 경로에 id를 싣고 변경 내용만 JSON 본문으로 보낸다</summary>

- **전제**: 요청 메서드·URL·헤더·본문을 기록하고 `200` JSON 응답(`{ id: "00000001-0000-4000-8000-000000000001", fields: { title: "새 제목" } }`)을 돌려주는 커스텀 `fetch`로 `createHttpAdminClient({ fetch })`를 만들었다
- **행동**: `client.entries.update({ id: "00000001-0000-4000-8000-000000000001", fields: { title: "새 제목" } })`를 호출한다
- **결과**:
  - `ADM-API-2.1` `PATCH` 메서드로 `"/api/entries/00000001-0000-4000-8000-000000000001"` 경로에 요청된다
  - `ADM-API-2.2` `content-type` 헤더가 `"application/json"`이다
  - `ADM-API-2.3` 요청 본문 JSON이 `{ fields: { title: "새 제목" } }`이고 `id` 키가 없다
  - `ADM-API-2.4` 서버가 돌려준 JSON 객체가 그대로 반환된다

</details>

<details>
<summary><strong><code>ADM-API-3</code></strong> <code>[unit]</code> API 키 확인처럼 고유 동작을 호출하면 액션 경로로 본문을 보내고 결과를 돌려준다</summary>

- **전제**: 요청 메서드·URL·본문을 기록하고 `200` JSON 응답(`{ ok: true }`)을 돌려주는 커스텀 `fetch`로 `createHttpAdminClient({ fetch })`를 만들었다
- **행동**: `client.keys.check({ service: "openai", secret: "sk-test" })`를 호출한다
- **결과**:
  - `ADM-API-3.1` `POST` 메서드로 `"/api/keys/check"` 경로에 요청된다
  - `ADM-API-3.2` 요청 본문 JSON이 `{ service: "openai", secret: "sk-test" }`이다
  - `ADM-API-3.3` 반환값이 `{ ok: true }`이다

</details>

<details>
<summary><strong><code>ADM-API-27</code></strong> <code>[unit]</code> 현재 세션을 조회하면 본문 없이 GET 요청하고 세션 정보를 돌려준다</summary>

- **전제**: 요청 메서드·URL·헤더·본문을 기록하고 `200` JSON 응답(`{ admin: { id: "a-1", email: "admin@example.com" } }`)을 돌려주는 커스텀 `fetch`로 `createHttpAdminClient({ fetch })`를 만들었다
- **행동**: `client.session.get()`을 호출한다
- **결과**:
  - `ADM-API-27.1` `GET` 메서드로 `"/api/session"` 경로에 요청된다
  - `ADM-API-27.2` 요청 본문과 `content-type` 헤더가 없다
  - `ADM-API-27.3` 반환값이 `{ admin: { id: "a-1", email: "admin@example.com" } }`이다

</details>

<details>
<summary><strong><code>ADM-API-28</code></strong> <code>[unit]</code> 로그인을 호출하면 이메일과 비밀번호를 POST 본문으로 보내고 완료 응답을 돌려준다</summary>

- **전제**: 요청 메서드·URL·헤더·본문을 기록하고 `200` JSON 응답(`{ ok: true }`)을 돌려주는 커스텀 `fetch`로 `createHttpAdminClient({ fetch })`를 만들었다
- **행동**: `client.session.create({ email: "admin@example.com", password: "secret" })`을 호출한다
- **결과**:
  - `ADM-API-28.1` `POST` 메서드로 `"/api/session"` 경로에 요청된다
  - `ADM-API-28.2` 요청 본문 JSON이 `{ email: "admin@example.com", password: "secret" }`이다
  - `ADM-API-28.3` 반환값이 `{ ok: true }`이다

</details>

<details>
<summary><strong><code>ADM-API-29</code></strong> <code>[unit]</code> 로그아웃을 호출하면 본문 없이 DELETE 요청하고 빈 응답을 값 없이 끝낸다</summary>

- **전제**: 요청 메서드·URL·헤더·본문을 기록하고 `204` 빈 응답을 돌려주는 커스텀 `fetch`로 `createHttpAdminClient({ fetch })`를 만들었다
- **행동**: `client.session.delete()`를 호출한다
- **결과**:
  - `ADM-API-29.1` `DELETE` 메서드로 `"/api/session"` 경로에 요청된다
  - `ADM-API-29.2` 요청 본문과 `content-type` 헤더가 없다
  - `ADM-API-29.3` 반환값이 `undefined`이다

</details>

<details>
<summary><strong><code>ADM-API-4</code></strong> <code>[unit]</code> 서버 주소와 쿠키 정책, 기본 헤더를 지정하면 모든 요청에 반영된다</summary>

- **전제**: 요청을 기록하고 `200` JSON 응답(`{ locales: ["ko"], collections: {} }`)을 돌려주는 커스텀 `fetch`로 `createHttpAdminClient({ baseUrl: "/cms/api/", credentials: "include", headers: async () => ({ "X-App": "monti" }), fetch })`를 만들었다
- **행동**: `client.schema.get({})`을 호출한다
- **결과**:
  - `ADM-API-4.1` `GET` 메서드로 `"/cms/api/schema"` 경로에 요청된다
  - `ADM-API-4.2` 요청 `credentials`가 `"include"`이다
  - `ADM-API-4.3` 요청 헤더 `x-app`이 `"monti"`이다

</details>

<details>
<summary><strong><code>ADM-API-5</code></strong> <code>[unit]</code> 통합 호출기로 플러그인 리소스를 호출하면 해당 리소스 경로로 요청하고 결과를 돌려준다</summary>

- **전제**: 요청을 기록하고 `200` JSON 응답(`{ archived: "m-1" }`)을 돌려주는 커스텀 `fetch`로 `createHttpAdminClient({ fetch })`를 만들었다
- **행동**: `client.call({ resource: "inbox", action: "archive" }, { id: "m-1" })`을 호출한다
- **결과**:
  - `ADM-API-5.1` `POST` 메서드로 `"/api/inbox/archive"` 경로에 요청된다
  - `ADM-API-5.2` 요청 본문 JSON이 `{ id: "m-1" }`이다
  - `ADM-API-5.3` 반환값이 `{ archived: "m-1" }`이다

</details>

<details>
<summary><strong><code>ADM-API-6</code></strong> <code>[unit]</code> 통합 호출기에 시험 실행을 켜면 시험 실행 쿼리를 붙여 요청한다</summary>

- **전제**: 요청을 기록하고 `200` JSON 응답(`{ name: "시험" }`)을 돌려주는 커스텀 `fetch`로 `createHttpAdminClient({ fetch })`를 만들었다
- **행동**: `client.call({ resource: "config", action: "update" }, { name: "시험" }, { dryRun: true })`를 호출한다
- **결과**:
  - `ADM-API-6.1` `PATCH` 메서드로 `"/api/config?dryRun=true"` 경로에 요청된다
  - `ADM-API-6.2` 요청 본문 JSON이 `{ name: "시험" }`이다
  - `ADM-API-6.3` 반환값이 `{ name: "시험" }`이다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ADM-API-7</code></strong> <code>[unit]</code> 서버 주소에 쿼리 문자열이 들어 있으면 클라이언트 생성 시 바로 거절한다</summary>

- **전제**: 없음
- **행동**: `createHttpAdminClient({ baseUrl: "/api?x=1" })`을 호출한다
- **결과**:
  - `ADM-API-7.1` `AdminClientError`가 던져진다
  - `ADM-API-7.2` 오류 코드가 `"BAD_REQUEST"`이다

</details>

<details>
<summary><strong><code>ADM-API-31</code></strong> <code>[unit]</code> 서버 주소에 해시가 들어 있으면 클라이언트 생성 시 바로 거절한다</summary>

- **전제**: 없음
- **행동**: `createHttpAdminClient({ baseUrl: "/api#hash" })`을 호출한다
- **결과**:
  - `ADM-API-31.1` `AdminClientError`가 던져진다
  - `ADM-API-31.2` 오류 코드가 `"BAD_REQUEST"`이다

</details>

<details>
<summary><strong><code>ADM-API-30</code></strong> <code>[unit]</code> 외부 효과 작업의 시험 실행을 서버가 거절하면 같은 거절 오류로 실패한다</summary>

- **전제**: 요청 URL을 기록하고 `400` 상태와 `{ error: { code: "BAD_REQUEST", message: "쓰기 작업만 시험 실행할 수 있다" } }` 응답을 돌려주는 커스텀 `fetch`로 `createHttpAdminClient({ fetch })`를 만들었다
- **행동**: `client.call({ resource: "media", action: "startUpload" }, { mime_type: "image/png", size: 10 }, { dryRun: true })`를 호출한다
- **결과**:
  - `ADM-API-30.1` `POST` 메서드로 `"/api/media/startUpload?dryRun=true"` 경로에 요청된다
  - `ADM-API-30.2` `AdminClientError`가 던져지고 `code`가 `"BAD_REQUEST"`이다

</details>

<details>
<summary><strong><code>ADM-API-39</code></strong> <code>[unit]</code> 읽기 작업의 시험 실행을 서버가 거절하면 같은 거절 오류로 실패한다</summary>

- **전제**: 요청 URL을 기록하고 `400` 상태와 `{ error: { code: "BAD_REQUEST", message: "쓰기 작업만 시험 실행할 수 있다" } }` 응답을 돌려주는 커스텀 `fetch`로 `createHttpAdminClient({ fetch })`를 만들었다
- **행동**: `client.call({ resource: "entries", action: "list" }, {}, { dryRun: true })`를 호출한다
- **결과**:
  - `ADM-API-39.1` `GET` 메서드로 `"/api/entries?dryRun=true"` 경로에 요청된다
  - `ADM-API-39.2` `AdminClientError`가 던져지고 `code`가 `"BAD_REQUEST"`이다

</details>

<details>
<summary><strong><code>ADM-API-8</code></strong> <code>[unit]</code> 서버가 도메인 오류 JSON을 돌려주면 같은 코드와 메시지, 상세 정보로 실패한다</summary>

- **전제**: `409` 상태와 `{ error: { code: "CONFLICT", message: "이미 있는 주소예요", details: { field: "slug" } } }` 응답을 돌려주는 커스텀 `fetch`로 `createHttpAdminClient({ fetch })`를 만들었다
- **행동**: `client.entries.update({ id: "00000001-0000-4000-8000-000000000001", slug: "dup" })`를 호출한다
- **결과**:
  - `ADM-API-8.1` `AdminClientError`가 던져지고 `code`가 `"CONFLICT"`, `message`가 `"이미 있는 주소예요"`, `details`가 `{ field: "slug" }`이다
  - `ADM-API-8.2` `fetch`가 1회만 호출되어 자동 재시도하지 않는다

</details>

<details>
<summary><strong><code>ADM-API-9</code></strong> <code>[unit]</code> 서버가 인증 필요 오류를 돌려주면 인증 오류 코드 그대로 실패한다</summary>

- **전제**: `401` 상태와 `{ error: { code: "UNAUTHORIZED", message: "로그인이 필요해요" } }` 응답을 돌려주는 커스텀 `fetch`로 `createHttpAdminClient({ fetch })`를 만들었다
- **행동**: `client.trash.list({})`를 호출한다
- **결과**:
  - `ADM-API-9.1` `AdminClientError`가 던져지고 `code`가 `"UNAUTHORIZED"`이다
  - `ADM-API-9.2` `fetch`가 1회만 호출된다

</details>

<details>
<summary><strong><code>ADM-API-35</code></strong> <code>[unit]</code> 로그인 요청이 인증 오류로 실패해도 세션 만료 감지를 발동하지 않는다</summary>

- **전제**: `401` 상태와 `{ error: { code: "UNAUTHORIZED", message: "이메일 또는 비밀번호가 맞지 않아요" } }` 응답을 돌려주는 커스텀 `fetch`로 `createHttpAdminClient({ fetch })`를 만들고, `observeAdminCall(client.call, onUnauthorized)`로 감쌌다
- **행동**: `observed({ resource: "session", action: "create" }, { email: "admin@example.com", password: "wrong-password" })`를 호출한다
- **결과**:
  - `ADM-API-35.1` `AdminClientError`가 던져지고 `code`가 `"UNAUTHORIZED"`이다
  - `ADM-API-35.2` `onUnauthorized`가 호출되지 않는다

</details>

<details>
<summary><strong><code>ADM-API-10</code></strong> <code>[unit]</code> 서버가 HTML 오류 페이지를 돌려주면 내부 오류로 바꾸고 원문과 요청 비밀값을 노출하지 않는다</summary>

- **전제**: `502` 상태와 `"<html><body>secret-stack</body></html>"` 본문을 돌려주는 커스텀 `fetch`로 `createHttpAdminClient({ fetch })`를 만들었다
- **행동**: `client.keys.check({ service: "openai", secret: "sk-live-secret" })`을 호출한다
- **결과**:
  - `ADM-API-10.1` `AdminClientError`가 던져지고 `code`가 `"INTERNAL_ERROR"`이다
  - `ADM-API-10.2` 오류 메시지에 `"secret-stack"`, `"<html>"`, `"sk-live-secret"`이 포함되지 않는다
  - `ADM-API-10.3` `details`가 `undefined`이다
  - `ADM-API-10.4` `fetch`가 1회만 호출되어 자동 재시도하지 않는다

</details>

<details>
<summary><strong><code>ADM-API-11</code></strong> <code>[unit]</code> 본문 크기 초과 오류 응답은 내부 오류로 정규화하고 원문과 상세 정보를 노출하지 않는다</summary>

- **전제**: `413` 상태와 `{ error: { code: "PAYLOAD_TOO_LARGE", message: "raw-limit-secret", details: { max: 1048576 } } }` 응답을 돌려주는 커스텀 `fetch`로 `createHttpAdminClient({ fetch })`를 만들었다
- **행동**: `client.entries.create({ collection: "posts", locale: "ko" })`를 호출한다
- **결과**:
  - `ADM-API-11.1` `AdminClientError`가 던져지고 `code`가 `"INTERNAL_ERROR"`이다
  - `ADM-API-11.2` 오류 메시지가 `"요청을 처리하지 못했어요"`이며 `"raw-limit-secret"`이 포함되지 않는다
  - `ADM-API-11.3` `details`가 `undefined`이다
  - `ADM-API-11.4` `fetch`가 1회만 호출된다

</details>

<details>
<summary><strong><code>ADM-API-32</code></strong> <code>[unit]</code> 허용되지 않은 메서드 오류 응답은 내부 오류로 정규화하고 원문과 상세 정보를 노출하지 않는다</summary>

- **전제**: `405` 상태와 `{ error: { code: "METHOD_NOT_ALLOWED", message: "raw-method-secret", details: { allow: ["GET"] } } }` 응답을 돌려주는 커스텀 `fetch`로 `createHttpAdminClient({ fetch })`를 만들었다
- **행동**: `client.call({ resource: "schema", action: "delete" })`를 호출한다
- **결과**:
  - `ADM-API-32.1` `AdminClientError`가 던져지고 `code`가 `"INTERNAL_ERROR"`이다
  - `ADM-API-32.2` 오류 메시지가 `"요청을 처리하지 못했어요"`이며 `"raw-method-secret"`이 포함되지 않는다
  - `ADM-API-32.3` `details`가 `undefined`이다
  - `ADM-API-32.4` `fetch`가 1회만 호출된다

</details>

<details>
<summary><strong><code>ADM-API-12</code></strong> <code>[unit]</code> 성공 응답 본문이 올바른 JSON이 아니면 내부 오류로 실패하고 응답 원문을 노출하지 않는다</summary>

- **전제**: `200` 상태와 `"<html>raw-token-leak</html>"` 본문을 돌려주는 커스텀 `fetch`로 `createHttpAdminClient({ fetch })`를 만들었다
- **행동**: `client.schema.get({})`을 호출한다
- **결과**:
  - `ADM-API-12.1` `AdminClientError`가 던져지고 `code`가 `"INTERNAL_ERROR"`이다
  - `ADM-API-12.2` 오류 메시지가 `"요청을 처리하지 못했어요"`이며 `"raw-token-leak"`이 포함되지 않는다
  - `ADM-API-12.3` `details`가 `undefined`이다
  - `ADM-API-12.4` `fetch`가 1회만 호출된다

</details>

<details>
<summary><strong><code>ADM-API-13</code></strong> <code>[unit]</code> 네트워크 연결 오류가 나면 내부 오류로 정규화하고 예외 원문과 비밀값을 노출하지 않는다</summary>

- **전제**: `new TypeError("Failed to fetch https://secret-token@internal.local/api")`를 던지는 커스텀 `fetch`로 `createHttpAdminClient({ fetch })`를 만들었다
- **행동**: `client.config.get({})`을 호출한다
- **결과**:
  - `ADM-API-13.1` `AdminClientError`가 던져지고 `code`가 `"INTERNAL_ERROR"`이다
  - `ADM-API-13.2` 오류 메시지가 `"요청을 처리하지 못했어요"`이며 `"secret-token"`과 `"internal.local"`이 포함되지 않는다
  - `ADM-API-13.3` `details`가 `undefined`이다
  - `ADM-API-13.4` `fetch`가 1회만 호출된다

</details>

<details>
<summary><strong><code>ADM-API-14</code></strong> <code>[unit]</code> 이미 취소된 신호로 호출하면 네트워크 요청을 보내지 않고 원래 취소 사유로 실패한다</summary>

- **전제**: 호출 횟수를 기록하는 커스텀 `fetch`로 `createHttpAdminClient({ fetch })`를 만들었고, `controller.abort(reason)`으로 이미 취소된 `signal`이 있다
- **행동**: `client.call({ resource: "entries", action: "list" }, {}, { signal: controller.signal })`을 호출한다
- **결과**:
  - `ADM-API-14.1` 던져진 오류가 `reason`과 같은 객체(`Object.is`)이며 `AdminClientError`가 아니다
  - `ADM-API-14.2` `fetch`가 호출되지 않는다

</details>

<details>
<summary><strong><code>ADM-API-33</code></strong> <code>[unit]</code> 취소 사유가 null인 신호로 호출해도 null 사유를 잃지 않고 네트워크 요청을 보내지 않는다</summary>

- **전제**: 호출 횟수를 기록하는 커스텀 `fetch`로 `createHttpAdminClient({ fetch })`를 만들었고, `controller.abort(null)`로 이미 취소된 `signal`이 있다
- **행동**: `client.call({ resource: "entries", action: "list" }, {}, { signal: controller.signal })`을 호출한다
- **결과**:
  - `ADM-API-33.1` 던져진 값이 `null`(`Object.is(error, null)`)이다
  - `ADM-API-33.2` `fetch`가 호출되지 않는다

</details>

<details>
<summary><strong><code>ADM-API-15</code></strong> <code>[unit]</code> 요청 진행 중 신호가 취소되면 fetch가 다른 취소 예외를 던져도 원래 취소 사유를 보존한다</summary>

- **전제**: 전달받은 `init.signal`이 취소될 때 별도의 `new DOMException("aborted", "AbortError")`로 거절하는 커스텀 `fetch`로 `createHttpAdminClient({ fetch })`를 만들었다
- **행동**: `client.call({ resource: "entries", action: "list" }, {}, { signal: controller.signal })`을 호출한 뒤 사용자 정의 객체 `reason`으로 `controller.abort(reason)`을 실행한다
- **결과**:
  - `ADM-API-15.1` `fetch`에 전달된 `init.signal`이 `controller.signal`이다
  - `ADM-API-15.2` 던져진 오류가 `reason`과 같은 객체(`Object.is`)이며 `AdminClientError`가 아니다

</details>

<details>
<summary><strong><code>ADM-API-34</code></strong> <code>[unit]</code> 취소 사유가 인증 오류 객체여도 원래 사유를 전파하고 세션 만료 감지를 발동하지 않는다</summary>

- **전제**: `init.signal` 취소 시 거절하는 커스텀 `fetch`로 `createHttpAdminClient({ fetch })`를 만들고 `observeAdminCall(client.call, onUnauthorized)`로 감쌌으며, `authReason = new AdminClientError("UNAUTHORIZED", "취소 사유")`가 있다
- **행동**: `observed({ resource: "entries", action: "list" }, {}, { signal: controller.signal })`을 호출한 뒤 `controller.abort(authReason)`을 실행한다
- **결과**:
  - `ADM-API-34.1` 던져진 오류가 `authReason`과 같은 객체(`Object.is`)이다
  - `ADM-API-34.2` `onUnauthorized`가 호출되지 않는다

</details>

<details>
<summary><strong><code>ADM-API-16</code></strong> <code>[unit]</code> 예약 리소스 이름으로 통합 호출을 시도하면 네트워크 요청 없이 거절한다</summary>

- **전제**: 호출 횟수를 기록하는 커스텀 `fetch`로 `createHttpAdminClient({ fetch })`를 만들었다
- **행동**: `client.call({ resource: "dryRun", action: "list" })`을 호출한다
- **결과**:
  - `ADM-API-16.1` `AdminClientError`가 던져지고 `code`가 `"BAD_REQUEST"`이다
  - `ADM-API-16.2` `fetch`가 호출되지 않는다

</details>

<details>
<summary><strong><code>ADM-API-17</code></strong> <code>[unit]</code> 경로 탐색 리소스 이름으로 통합 호출을 시도하면 네트워크 요청 없이 거절한다</summary>

- **전제**: 호출 횟수를 기록하는 커스텀 `fetch`로 `createHttpAdminClient({ fetch })`를 만들었다
- **행동**: `client.call({ resource: "..", action: "list" })`을 호출한다
- **결과**:
  - `ADM-API-17.1` `AdminClientError`가 던져지고 `code`가 `"BAD_REQUEST"`이다
  - `ADM-API-17.2` `fetch`가 호출되지 않는다

</details>

<details>
<summary><strong><code>ADM-API-18</code></strong> <code>[unit]</code> 예약 액션 이름으로 통합 호출을 시도하면 네트워크 요청 없이 거절한다</summary>

- **전제**: 호출 횟수를 기록하는 커스텀 `fetch`로 `createHttpAdminClient({ fetch })`를 만들었다
- **행동**: `client.call({ resource: "entries", action: "then" })`을 호출한다
- **결과**:
  - `ADM-API-18.1` `AdminClientError`가 던져지고 `code`가 `"BAD_REQUEST"`이다
  - `ADM-API-18.2` `fetch`가 호출되지 않는다

</details>

<details>
<summary><strong><code>ADM-API-19</code></strong> <code>[unit]</code> 관리자 계정 생성 리소스는 클라이언트 객체의 속성으로 노출하지 않는다</summary>

- **전제**: `createHttpAdminClient({ fetch })`로 클라이언트를 만들었다
- **행동**: 클라이언트 객체의 `"admin"` 속성을 확인한다
- **결과**:
  - `ADM-API-19.1` `Object.hasOwn(client, "admin")`이 `false`이다
  - `ADM-API-19.2` `(client as unknown as Record<string, unknown>).admin`이 `undefined`이다

</details>

---

## 2. 파일 업로드 전송기 (`putFile`, `[unit]`)

### 핵심 요구사항

<details>
<summary><strong><code>ADM-API-20</code></strong> <code>[unit]</code> 발급받은 주소와 헤더로 파일을 PUT 전송하고 계산 가능한 진행률만 정수로 알린다</summary>

- **전제**: `XMLHttpRequest` 호출을 기록하는 가짜 구현이 전역에 주입되어 있고, `https:` 업로드 티켓(`url`, `headers`)과 파일이 준비되어 있다
- **행동**: `putFile(ticket, file, onProgress)`를 호출한 뒤 계산 가능한 진행 이벤트(`1/3`, `3/3`), 계산 불가능한 진행 이벤트(`lengthComputable: false`), `204` 완료 이벤트를 차례로 발생시킨다
- **결과**:
  - `ADM-API-20.1` `PUT` 메서드와 `ticket.url`로 요청을 열고 `ticket.headers`의 헤더를 설정한 뒤 `file`을 전송한다
  - `ADM-API-20.2` `onProgress`가 `[33, 100]` 순서로 호출된다
  - `ADM-API-20.3` 반환된 Promise가 정상 완료된다

</details>

<details>
<summary><strong><code>ADM-API-42</code></strong> <code>[unit]</code> 동일 출처 상대 경로로 발급된 업로드 주소로 파일을 PUT 전송한다</summary>

- **전제**: `XMLHttpRequest` 호출을 기록하는 가짜 구현이 전역에 주입되어 있고, `url: "/uploads/k-1"`, `headers: { "content-type": "image/png" }`인 티켓과 파일이 준비되어 있다
- **행동**: `putFile(ticket, file)`을 호출하고 XHR을 `200`으로 완료시킨다
- **결과**:
  - `ADM-API-42.1` `PUT` 메서드와 `"/uploads/k-1"` 주소로 요청을 열고 `file`을 전송한다
  - `ADM-API-42.2` 반환된 Promise가 정상 완료된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ADM-API-36</code></strong> <code>[unit]</code> 허용되지 않은 스킴의 업로드 주소는 요청을 열지 않고 거절하며 주소와 헤더 비밀을 노출하지 않는다</summary>

- **전제**: 생성 횟수를 기록하는 `XMLHttpRequest` 가짜 구현이 주입되어 있고, `url: "javascript:alert(1)?sig=secret-sig"`, `headers: { authorization: "Bearer secret-hdr" }`인 티켓이 있다
- **행동**: `putFile(ticket, file)`을 호출한다
- **결과**:
  - `ADM-API-36.1` 오류로 거절되고 메시지에 `"secret-sig"`와 `"secret-hdr"`이 포함되지 않는다
  - `ADM-API-36.2` `XMLHttpRequest`가 생성되지 않는다

</details>

<details>
<summary><strong><code>ADM-API-38</code></strong> <code>[unit]</code> 프로토콜 상대 업로드 주소는 요청을 열지 않고 거절한다</summary>

- **전제**: 생성 횟수를 기록하는 `XMLHttpRequest` 가짜 구현이 주입되어 있고, `url: "//evil.example/upload?sig=secret-sig"`, `headers: {}`인 티켓이 있다
- **행동**: `putFile(ticket, file)`을 호출한다
- **결과**:
  - `ADM-API-38.1` 오류로 거절되고 메시지에 `"secret-sig"`와 `"evil.example"`이 포함되지 않는다
  - `ADM-API-38.2` `XMLHttpRequest`가 생성되지 않는다

</details>

<details>
<summary><strong><code>ADM-API-41</code></strong> <code>[unit]</code> 역슬래시로 다른 출처를 가리키는 상대 업로드 주소는 요청을 열지 않고 거절한다</summary>

- **전제**: 생성 횟수를 기록하는 `XMLHttpRequest` 가짜 구현이 주입되어 있고, `url: "/\\evil.example/upload?sig=secret-sig"`, `headers: {}`인 티켓이 있다
- **행동**: `putFile(ticket, file)`을 호출한다
- **결과**:
  - `ADM-API-41.1` 오류로 거절되고 메시지에 `"secret-sig"`와 `"evil.example"`이 포함되지 않는다
  - `ADM-API-41.2` `XMLHttpRequest`가 생성되지 않는다

</details>

<details>
<summary><strong><code>ADM-API-21</code></strong> <code>[unit]</code> 업로드 주소가 오류 상태로 거절하면 서명 주소와 헤더 비밀 없이 실패한다</summary>

- **전제**: `XMLHttpRequest` 가짜 구현이 주입된 상태에서 `url: "https://store.dev/k-1?sig=secret-sig"`, `headers: { authorization: "Bearer secret-hdr" }` 티켓으로 `putFile(ticket, file)`을 시작했다
- **행동**: XHR을 상태 `403`으로 완료시킨다
- **결과**:
  - `ADM-API-21.1` `"403"`이 포함된 오류로 거절된다
  - `ADM-API-21.2` 오류 메시지에 `"secret-sig"`와 `"secret-hdr"`이 포함되지 않는다

</details>

<details>
<summary><strong><code>ADM-API-22</code></strong> <code>[unit]</code> 업로드 도중 네트워크 연결이 끊기면 서명 주소와 헤더 비밀 없이 실패한다</summary>

- **전제**: `XMLHttpRequest` 가짜 구현이 주입된 상태에서 `url: "https://store.dev/k-1?sig=secret-sig"`, `headers: { authorization: "Bearer secret-hdr" }` 티켓으로 `putFile(ticket, file)`을 시작했다
- **행동**: XHR의 `onerror`를 발생시킨다
- **결과**:
  - `ADM-API-22.1` 연결 끊김 오류로 거절된다
  - `ADM-API-22.2` 오류 메시지에 `"secret-sig"`와 `"secret-hdr"`이 포함되지 않는다

</details>

<details>
<summary><strong><code>ADM-API-23</code></strong> <code>[unit]</code> 업로드 시작 전에 이미 취소된 신호면 요청을 열지 않고 원래 취소 사유로 실패한다</summary>

- **전제**: 생성 횟수를 기록하는 `XMLHttpRequest` 가짜 구현이 주입되어 있고, `controller.abort(reason)`으로 이미 취소된 `signal`이 있다
- **행동**: `putFile(ticket, file, undefined, controller.signal)`을 호출한다
- **결과**:
  - `ADM-API-23.1` 던져진 오류가 `reason`과 같은 객체(`Object.is`)이다
  - `ADM-API-23.2` `XMLHttpRequest`가 생성되지 않는다

</details>

<details>
<summary><strong><code>ADM-API-24</code></strong> <code>[unit]</code> 업로드 도중 신호가 취소되면 진행 중인 전송을 중단하고 원래 취소 사유로 실패한다</summary>

- **전제**: `XMLHttpRequest` 가짜 구현이 주입된 상태에서 `controller.signal`을 넘겨 `putFile(ticket, file, undefined, controller.signal)`을 시작했다
- **행동**: `controller.abort(reason)`을 실행한다
- **결과**:
  - `ADM-API-24.1` XHR의 `abort()`가 호출된다
  - `ADM-API-24.2` 던져진 오류가 `reason`과 같은 객체(`Object.is`)이다

</details>

<details>
<summary><strong><code>ADM-API-25</code></strong> <code>[unit]</code> 업로드가 성공으로 끝나면 즉시 취소 리스너를 제거하고 이후 취소되어도 중단하지 않는다</summary>

- **전제**: `XMLHttpRequest` 가짜 구현이 주입되어 있고, `addEventListener`와 `removeEventListener` 호출을 추적하는 `controller.signal`로 `putFile(ticket, file, undefined, controller.signal)`을 시작했다
- **행동**: XHR을 `200`으로 완료한 직후 리스너 제거 여부를 확인하고, 그다음 `controller.abort()`를 실행한다
- **결과**:
  - `ADM-API-25.1` `controller.abort()` 호출 전에 등록했던 `"abort"` 리스너와 같은 함수로 `removeEventListener`가 호출된다
  - `ADM-API-25.2` 이후 `controller.abort()`가 실행되어도 XHR의 `abort()`가 호출되지 않는다

</details>

<details>
<summary><strong><code>ADM-API-37</code></strong> <code>[unit]</code> 업로드가 오류 상태로 실패하면 즉시 취소 리스너를 제거하고 이후 취소되어도 중단하지 않는다</summary>

- **전제**: `XMLHttpRequest` 가짜 구현이 주입되어 있고, `addEventListener`와 `removeEventListener` 호출을 추적하는 `controller.signal`로 `putFile(ticket, file, undefined, controller.signal)`을 시작했다
- **행동**: XHR을 `403`으로 실패시킨 직후 리스너 제거 여부를 확인하고, 그다음 `controller.abort()`를 실행한다
- **결과**:
  - `ADM-API-37.1` `controller.abort()` 호출 전에 등록했던 `"abort"` 리스너와 같은 함수로 `removeEventListener`가 호출된다
  - `ADM-API-37.2` 이후 `controller.abort()`가 실행되어도 XHR의 `abort()`가 호출되지 않는다

</details>

<details>
<summary><strong><code>ADM-API-40</code></strong> <code>[unit]</code> 업로드 도중 네트워크 오류가 나면 즉시 취소 리스너를 제거하고 이후 취소되어도 중단하지 않는다</summary>

- **전제**: `XMLHttpRequest` 가짜 구현이 주입되어 있고, `addEventListener`와 `removeEventListener` 호출을 추적하는 `controller.signal`로 `putFile(ticket, file, undefined, controller.signal)`을 시작했다
- **행동**: XHR의 `onerror`로 실패시킨 직후 리스너 제거 여부를 확인하고, 그다음 `controller.abort()`를 실행한다
- **결과**:
  - `ADM-API-40.1` `controller.abort()` 호출 전에 등록했던 `"abort"` 리스너와 같은 함수로 `removeEventListener`가 호출된다
  - `ADM-API-40.2` 이후 `controller.abort()`가 실행되어도 XHR의 `abort()`가 호출되지 않는다

</details>

## 3. 데모·스토리 메모리 클라이언트 (`createMemoryClient`, `[unit]`)

### 경계 · 방어 검증

<details>
<summary><strong><code>ADM-API-43</code></strong> <code>[unit]</code> 발행과 발행 취소의 메모리 대역도 실제 글과 같은 버전 확인을 한다</summary>

- **전제**: 서로 다른 작업본·발행본 버전을 가진 메모리 글, 발행 전 초안 글, 여러 언어를 가진 글이 준비된다.
- **행동**: 메모리 `entries.publish`와 `entries.unpublish`를 실제 Core와 같은 정상 검토 버전, 누락/잘못된 버전 입력, 작업본 또는 발행본의 버전이 어긋난 입력(실제 발행일 변경으로 발행본 버전이 바뀐 경우와 발행본 존재 여부가 다른 경우 포함)으로 각각 호출한다.
- **결과**:
  - `ADM-API-43.1` 정상 입력의 발행·취소 반환값과 실제 메모리 저장 상태가 Core의 같은 계약을 따른다.
  - `ADM-API-43.2` 필수 입력 누락/잘못된 형식이 `BAD_REQUEST`이다.
  - `ADM-API-43.3` 검토 버전 불일치가 `CONFLICT`이다.
  - `ADM-API-43.4` 두 거절 경우의 작업본·발행본 저장 상태는 각 호출 전 그대로이다.

</details>
