# `client/` 인수 조건

[`docs/refactor/ai.md`](../../refactor/ai.md) 5.2절(`@monti-cms/ai/client` 브라우저 클라이언트)의 인수 조건이다. 단위 조건은 커스텀 `fetch`로 요청·응답 계약을 검증하고, 종단간 조건은 실제 PostgreSQL + `startMonti` + `startAi` + `createAiHttpHandler` + AI SDK `DefaultChatTransport` + 로컬 `node:http` LLM 대역 서버로 검증한다.

| 기능 | 하는 일 | 주요 거절 |
|---|---|---|
| 경로·요청·트랜스포트 (`client.ts`) | `runUrl`과 `chatTransportOptions`(AI SDK v7 `DefaultChatTransport` 호환, 저장형 메시지·도구 승인·임시 대화 본문 변환 + 클라이언트 옵션 반영), `settings`·`models.list`·`conversations`·`complete` REST 요청을 조립한다 | `?`·`#` 포함 `baseUrl` 생성 거절, 빈 `conversationId`·잘못된 마지막 메시지, 빈 `keyId`, 빈·`.`·`..` 대화 `id`, 직렬화 불가 본문(순환 참조·`undefined` 결과) 시 요청 전 `BAD_REQUEST` |
| 옵션·응답·오류 (`client.ts`, `error.ts`) | `baseUrl` 정리, `credentials`(기본 `"same-origin"`), 정적·동적 헤더 대소문자 무관 병합(`content-type` 유지), 동시 요청 격리, `200`·`201` JSON 파싱, `204` 빈 응답, 표준·비표준 오류의 `AiClientError` 변환을 수행한다 | 취소(본문 스트림 포함)·네트워크 오류 원문 전파(재시도 없음), 비표준·HTML 실패 응답의 상태별 코드 변환(원문·비밀값 비노출), 깨진 `200` JSON 시 `INVALID_RESPONSE` |
| 서버 핸들러 종단간 연결 (`integration`) | 실제 `createAiHttpHandler`와 메모리 `fetch`로 연결해 설정·모델 목록·대화 CRUD·단발 생성, `DefaultChatTransport` 기반 저장형 채팅·도구 승인·임시 채팅 SSE, 오류 전달을 검증한다 | 미인증 `401`, 없는 대화 `404` 등이 같은 상태와 코드의 `AiClientError`로 전달 |

> **공통 계약**: `client/`와 `src/client.ts`가 내부 서버 폴더(`db/`·`providers/`·`tools/`·`run/`·`http/`) 및 모든 외부 런타임 패키지를 import하지 않는 규칙은 `.dependency-cruiser.cjs`로 자동 검증한다. 실패 시 클라이언트는 요청을 자동으로 다시 보내지 않는다.

---

## 1. 요청 매핑·트랜스포트와 입력 검증 (`request`)

### 핵심 요구사항

<details>
<summary><strong><code>AI-CLI-1</code></strong> 클라이언트는 <code>runUrl</code>을 기준 경로에 맞춰 제공한다</summary>

- **전제**: 기본 `baseUrl` 클라이언트, 루트 `baseUrl: "/"` 클라이언트, 끝 슬래시가 붙은 절대 `baseUrl: "https://cms.example.com/api/ai/"` 클라이언트가 있다
- **행동**: 각 클라이언트의 `runUrl` 속성을 읽는다
- **결과**:
  - `AI-CLI-1.1` 기본 클라이언트의 `runUrl`이 `"/api/ai/run"`이다
  - `AI-CLI-1.2` 루트 클라이언트의 `runUrl`이 `"/run"`이다
  - `AI-CLI-1.3` 절대 주소 클라이언트의 `runUrl`이 `"https://cms.example.com/api/ai/run"`이다

</details>

<details>
<summary><strong><code>AI-CLI-2</code></strong> <code>chatTransportOptions</code>는 저장형 대화의 마지막 사용자 메시지를 서버 실행 본문으로 변환하고 클라이언트 옵션을 연결한다</summary>

- **전제**: `credentials: "include"`, 동적 `headers: async () => ({ "X-App": "monti", "X-Req": "default" })`, 커스텀 `fetch`를 가진 클라이언트가 있다
- **행동**: `client.chatTransportOptions({ conversationId: "conv-1", keyId: "k-1", model: "gpt-4o" })`를 만들고, `prepareSendMessagesRequest`에 마지막 메시지가 `user`인 `messages` 배열과 호출별 `headers: { "x-req": "override" }`를 넘긴다
- **결과**:
  - `AI-CLI-2.1` 반환된 옵션의 `api`가 `"/api/ai/run"`, `credentials`가 `"include"`, `fetch`가 클라이언트의 커스텀 `fetch`와 같다
  - `AI-CLI-2.2` `prepareSendMessagesRequest` 결과의 `body`가 `{ conversationId: "conv-1", message: "안녕 세상", keyId: "k-1", model: "gpt-4o" }`이다
  - `AI-CLI-2.3` `prepareSendMessagesRequest` 결과의 `headers`에 `"x-app": "monti"`와 덮어쓴 `"x-req": "override"`가 담긴다

</details>

<details>
<summary><strong><code>AI-CLI-3</code></strong> <code>chatTransportOptions</code>는 도구 승인 응답이 담긴 마지막 어시스턴트 메시지를 승인 본문으로 변환한다</summary>

- **전제**: 기본 클라이언트가 있다
- **행동**: `client.chatTransportOptions({ conversationId: "conv-1" })`의 `prepareSendMessagesRequest`에 `state: "approval-responded"` 도구 파트 2건(승인 1건, 사유 포함 거절 1건)이 든 `assistant` 메시지를 넘긴다
- **결과**:
  - `AI-CLI-3.1` 결과의 `body`가 `{ conversationId: "conv-1", approvals: [{ approvalId: "ap-1", approved: true }, { approvalId: "ap-2", approved: false, reason: "보류" }] }`이다

</details>

<details>
<summary><strong><code>AI-CLI-4</code></strong> <code>conversationId</code> 없이 만든 <code>chatTransportOptions</code>는 임시 대화 본문으로 변환한다</summary>

- **전제**: 기본 클라이언트가 있다
- **행동**: `client.chatTransportOptions()`의 `prepareSendMessagesRequest`에 `UIMessage[]` 배열을 넘긴다
- **결과**:
  - `AI-CLI-4.1` 결과의 `body`가 `{ messages }`이고 `conversationId` 키가 없다

</details>

<details>
<summary><strong><code>AI-CLI-5</code></strong> <code>settings.get</code>과 <code>settings.update</code>는 <code>GET</code>·<code>PATCH /api/ai/settings</code>로 요청한다</summary>

- **전제**: 요청을 기록하고 `200` JSON을 돌려주는 커스텀 `fetch`로 `createAiClient()`를 만들었다
- **행동**: `settings.get()`을 호출하고 이어서 `settings.update({ keyId: "k-1", model: "gpt-4o" })`를 호출한다
- **결과**:
  - `AI-CLI-5.1` `settings.get()`은 `GET /api/ai/settings`로 본문과 `content-type` 없이 요청한다
  - `AI-CLI-5.2` `settings.update()`는 `PATCH /api/ai/settings`로 `content-type: application/json`과 `{ keyId: "k-1", model: "gpt-4o" }` JSON 본문을 보낸다

</details>

<details>
<summary><strong><code>AI-CLI-6</code></strong> <code>models.list</code>는 <code>keyId</code>를 인코딩해 <code>GET /api/ai/models?keyId=...</code>로 요청한다</summary>

- **전제**: 요청을 기록하고 `200` JSON 배열을 돌려주는 커스텀 `fetch`로 `createAiClient()`를 만들었다
- **행동**: `models.list({ keyId: "k/1&a=b" })`를 호출한다
- **결과**:
  - `AI-CLI-6.1` 요청 메서드가 `"GET"`이고 본문과 `content-type`이 없다
  - `AI-CLI-6.2` 요청 URL이 `"/api/ai/models?keyId=k%2F1%26a%3Db"`이다

</details>

<details>
<summary><strong><code>AI-CLI-7</code></strong> <code>conversations.list</code>와 <code>conversations.create</code>는 <code>/api/ai/conversations</code>로 요청한다</summary>

- **전제**: 요청을 기록하고 `200`·`201` JSON을 돌려주는 커스텀 `fetch`로 `createAiClient()`를 만들었다
- **행동**: `conversations.list()`, 입력 없는 `conversations.create()`, 제목을 넣은 `conversations.create({ title: "새 글" })`을 각각 호출한다
- **결과**:
  - `AI-CLI-7.1` `conversations.list()`는 `GET /api/ai/conversations`로 본문 없이 요청한다
  - `AI-CLI-7.2` 입력 없는 `conversations.create()`는 `POST /api/ai/conversations`로 본문과 `content-type` 없이 요청한다
  - `AI-CLI-7.3` 제목을 넣은 `conversations.create`는 `POST /api/ai/conversations`로 `content-type: application/json`과 `{ title: "새 글" }` JSON 본문을 보낸다

</details>

<details>
<summary><strong><code>AI-CLI-8</code></strong> <code>conversations.get</code>과 <code>conversations.delete</code>는 <code>id</code>를 경로에 인코딩해 요청한다</summary>

- **전제**: 요청을 기록하고 `200`·`204` 응답을 돌려주는 커스텀 `fetch`로 `createAiClient()`를 만들었다
- **행동**: `{ id: "c/1 2" }`로 `conversations.get`과 `conversations.delete`를 각각 호출한다
- **결과**:
  - `AI-CLI-8.1` `conversations.get`은 `GET /api/ai/conversations/c%2F1%202`로 본문 없이 요청한다
  - `AI-CLI-8.2` `conversations.delete`는 `DELETE /api/ai/conversations/c%2F1%202`로 본문과 `content-type` 없이 요청하고 `undefined`를 돌려준다

</details>

<details>
<summary><strong><code>AI-CLI-9</code></strong> <code>complete</code>는 <code>POST /api/ai/complete</code>로 JSON 본문을 보낸다</summary>

- **전제**: 요청을 기록하고 `{ value: "추천 제목" }` JSON을 돌려주는 커스텀 `fetch`로 `createAiClient()`를 만들었다
- **행동**: `complete({ prompt: "제목 추천", schema: { type: "string" } })`를 호출한다
- **결과**:
  - `AI-CLI-9.1` 요청 메서드가 `"POST"`이고 URL이 `"/api/ai/complete"`이다
  - `AI-CLI-9.2` `content-type`이 `"application/json"`이고 본문이 `{ prompt: "제목 추천", schema: { type: "string" } }`이다
  - `AI-CLI-9.3` 반환값이 `{ value: "추천 제목" }`이다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>AI-CLI-10</code></strong> 저장형 <code>chatTransportOptions</code>에 빈 <code>conversationId</code>나 보낼 수 없는 마지막 메시지가 오면 요청 전에 막는다</summary>

- **전제**: 기본 클라이언트가 있다
- **행동**: 빈 문자열 `conversationId: ""`로 `chatTransportOptions`를 호출하고, 정상 `conversationId`의 `prepareSendMessagesRequest`에 빈 `messages: []`와 승인 파트가 없는 `assistant` 메시지를 각각 넘긴다
- **결과**:
  - `AI-CLI-10.1` 세 경우 모두 `status`가 `400`이고 `code`가 `"BAD_REQUEST"`인 `AiClientError`로 거절된다

</details>

<details>
<summary><strong><code>AI-CLI-11</code></strong> 대화 <code>id</code>가 빈 문자열이거나 <code>.</code>·<code>..</code>이면 요청을 보내기 전에 막는다</summary>

- **전제**: 호출 횟수를 세는 커스텀 `fetch`로 `createAiClient()`를 만들었다
- **행동**: `id`가 `""`, `"."`, `".."`인 입력으로 `conversations.get`과 `conversations.delete`를 각각 호출한다
- **결과**:
  - `AI-CLI-11.1` 모두 `status`가 `400`이고 `code`가 `"BAD_REQUEST"`인 `AiClientError`로 거절된다
  - `AI-CLI-11.2` 커스텀 `fetch`가 한 번도 호출되지 않는다

</details>

<details>
<summary><strong><code>AI-CLI-12</code></strong> <code>models.list</code>의 <code>keyId</code>가 비어 있으면 요청을 보내기 전에 막는다</summary>

- **전제**: 호출 횟수를 세는 커스텀 `fetch`로 `createAiClient()`를 만들었다
- **행동**: `models.list({ keyId: "" })`를 호출한다
- **결과**:
  - `AI-CLI-12.1` `status`가 `400`이고 `code`가 `"BAD_REQUEST"`인 `AiClientError`로 거절된다
  - `AI-CLI-12.2` 커스텀 `fetch`가 한 번도 호출되지 않는다

</details>

<details>
<summary><strong><code>AI-CLI-13</code></strong> 본문을 JSON으로 만들 수 없으면 요청을 보내기 전에 막는다</summary>

- **전제**: 호출 횟수를 세는 커스텀 `fetch`로 `createAiClient()`를 만들었다
- **행동**: 순환 참조 객체와 `toJSON()`이 `undefined`를 돌려주는 객체를 `complete`에 각각 넘긴다
- **결과**:
  - `AI-CLI-13.1` 둘 다 `status`가 `400`이고 `code`가 `"BAD_REQUEST"`인 `AiClientError`로 거절된다
  - `AI-CLI-13.2` 커스텀 `fetch`가 한 번도 호출되지 않는다

</details>

---

## 2. 옵션과 응답 처리 (`client`)

### 핵심 요구사항

<details>
<summary><strong><code>AI-CLI-14</code></strong> <code>baseUrl</code>에 끝 슬래시나 루트·절대 주소를 넣어도 요청 경로가 깔끔하게 합쳐진다</summary>

- **전제**: 요청 URL을 기록하는 커스텀 `fetch`로 `baseUrl` 생략, `""`, `"/"`, `"/cms/ai/"`, `"https://cms.example.com/api/ai"`, `"https://cms.example.com/api/ai/"` 클라이언트를 각각 만들었다
- **행동**: 각 클라이언트로 `settings.get()`을 호출한다
- **결과**:
  - `AI-CLI-14.1` 상대 경로는 각각 `"/api/ai/settings"`, `"/settings"`, `"/settings"`, `"/cms/ai/settings"`로 요청한다
  - `AI-CLI-14.2` 절대 경로는 끝 슬래시 유무와 관계없이 `"https://cms.example.com/api/ai/settings"`로 요청한다

</details>

<details>
<summary><strong><code>AI-CLI-15</code></strong> 쿠키는 기본적으로 같은 출처에만 보내고 옵션으로 바꿀 수 있다</summary>

- **전제**: `init.credentials`를 기록하는 커스텀 `fetch`로 기본 클라이언트와 `credentials: "include"` 클라이언트를 만들었다
- **행동**: 두 클라이언트로 `settings.get()`을 각각 호출한다
- **결과**:
  - `AI-CLI-15.1` 기본 클라이언트의 `credentials`가 `"same-origin"`이다
  - `AI-CLI-15.2` 지정한 클라이언트의 `credentials`가 `"include"`이다

</details>

<details>
<summary><strong><code>AI-CLI-16</code></strong> 기본 헤더 위에 호출별 헤더를 대소문자 없이 덮어쓰고 JSON 본문 요청에서는 <code>Content-Type</code>을 유지한다</summary>

- **전제**: 비동기 함수 `headers: async () => ({ "X-App": "monti", "X-Req": "default", "Content-Type": "text/plain" })`를 가진 클라이언트가 있다
- **행동**: `{ headers: { "x-req": "override" } }`를 넘겨 `complete({ prompt: "hi" }, { headers: { "x-req": "override" } })`를 호출한다
- **결과**:
  - `AI-CLI-16.1` 요청 헤더 `"x-app"`이 `"monti"`이다
  - `AI-CLI-16.2` 요청 헤더 `"x-req"`이 `"override"`로 덮어써진다
  - `AI-CLI-16.3` 요청 헤더 `"content-type"`이 `"application/json"`으로 유지된다

</details>

<details>
<summary><strong><code>AI-CLI-17</code></strong> 서버가 표준 오류 JSON을 돌려주면 상태·코드·메시지·상세를 담은 오류를 던진다</summary>

- **전제**: `400`(`BAD_REQUEST` + `details`), `401`(`UNAUTHORIZED`), `403`(`FORBIDDEN`), `404`(`NOT_FOUND`), `405`(`METHOD_NOT_ALLOWED`), `409`(`CONFLICT`), `413`(`PAYLOAD_TOO_LARGE`), `500`(`INTERNAL_ERROR`)의 표준 오류 JSON을 돌려주는 커스텀 `fetch`가 있다
- **행동**: 각 오류 응답을 돌려받도록 `settings.get()`을 호출한다
- **결과**:
  - `AI-CLI-17.1` 모두 `AiClientError` 인스턴스로 거절된다
  - `AI-CLI-17.2` 각 오류의 `status`, `code`, `message`가 서버 응답과 일치한다
  - `AI-CLI-17.3` `details`가 있는 오류는 그 값을 그대로 담고, 없는 오류는 `details`가 `undefined`이다
  - `AI-CLI-17.4` 각 호출마다 `fetch`가 1회만 호출된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>AI-CLI-18</code></strong> <code>baseUrl</code>에 <code>?</code>나 <code>#</code>가 붙어 있으면 클라이언트를 만들 때 바로 거절한다</summary>

- **전제**: 쿼리가 붙은 `"/api/ai?foo=1"`과 해시가 붙은 `"/api/ai#bar"`가 있다
- **행동**: 각 문자열을 `baseUrl`로 넣어 `createAiClient`를 호출한다
- **결과**:
  - `AI-CLI-18.1` 모두 생성 시점에 즉시 오류를 던진다

</details>

<details>
<summary><strong><code>AI-CLI-19</code></strong> 여러 요청을 동시에 보내도 각 요청의 헤더와 취소 신호가 섞이지 않는다</summary>

- **전제**: 요청 헤더와 `signal`을 기록하는 커스텀 `fetch`로 기본 헤더가 있는 클라이언트를 만들었다
- **행동**: 서로 다른 `headers`와 `AbortController.signal`을 넘겨 `Promise.all`로 `settings.get` 두 건을 동시에 호출한다
- **결과**:
  - `AI-CLI-19.1` 각 요청에 전달된 헤더가 상대 요청과 섞이지 않는다
  - `AI-CLI-19.2` 각 요청에 전달된 `signal`이 자신이 넘긴 `AbortController.signal`과 일치한다

</details>

<details>
<summary><strong><code>AI-CLI-20</code></strong> 요청이나 응답 본문 스트림이 취소되면 취소 오류가 그대로 나오고 재시도하지 않는다</summary>

- **전제**: 취소된 `signal`에 `DOMException("aborted", "AbortError")`로 실패하는 커스텀 `fetch`, 이미 `abort()`된 `AbortController`, 그리고 `200` 본문 스트림이 `AbortError`로 중단되는 커스텀 `fetch`가 있다
- **행동**: 취소된 `signal`로 `settings.get({ signal })`을 호출하고, 스트림이 중단되는 커스텀 `fetch`로도 `settings.get()`을 호출한다
- **결과**:
  - `AI-CLI-20.1` 취소된 `signal` 호출은 `fetch`의 `AbortError`가 그대로 전파되고 1회만 호출된다
  - `AI-CLI-20.2` `200` 본문 스트림 중단의 `AbortError`도 `INVALID_RESPONSE`로 바뀌지 않고 그대로 전파되며 1회만 호출된다

</details>

<details>
<summary><strong><code>AI-CLI-21</code></strong> 네트워크 연결이 실패하면 오류가 그대로 나오고 재시도하지 않는다</summary>

- **전제**: `TypeError("Failed to fetch")`로 실패하고 호출 횟수를 세는 커스텀 `fetch`로 클라이언트를 만들었다
- **행동**: `conversations.create({ title: "테스트" })`를 호출한다
- **결과**:
  - `AI-CLI-21.1` `fetch`가 던진 `TypeError`가 그대로 전파된다
  - `AI-CLI-21.2` 커스텀 `fetch`가 1회만 호출된다

</details>

<details>
<summary><strong><code>AI-CLI-22</code></strong> 프록시 HTML 오류처럼 비표준 실패 응답이 와도 원문이나 요청 비밀값이 새지 않게 막아 오류를 던진다</summary>

- **전제**: `400`~`502` 비표준 실패 응답(HTML `502`, 빈 `404`, 깨진 모양 JSON `{ "error": "raw" }` `409` 등)을 돌려주는 커스텀 `fetch`와 민감한 요청 헤더(`Authorization: Bearer secret-hdr`)를 가진 클라이언트가 있다
- **행동**: 민감한 프롬프트(`"secret-prompt-body"`)를 담아 `complete`를 각 응답에 대해 호출한다
- **결과**:
  - `AI-CLI-22.1` 각 상태가 대응하는 기본 코드(`400`→`BAD_REQUEST`, `401`→`UNAUTHORIZED`, `403`→`FORBIDDEN`, `404`→`NOT_FOUND`, `405`→`METHOD_NOT_ALLOWED`, `409`→`CONFLICT`, `413`→`PAYLOAD_TOO_LARGE`, `502`→`INTERNAL_ERROR`)와 `status`의 `AiClientError`로 거절된다
  - `AI-CLI-22.2` 오류의 `message`와 `details`에 HTML 원문, `"secret-prompt-body"`, `"secret-hdr"`가 포함되지 않는다
  - `AI-CLI-22.3` 각 호출마다 `fetch`가 1회만 호출된다

</details>

<details>
<summary><strong><code>AI-CLI-23</code></strong> 성공 응답인데 JSON이 깨져 있으면 잘못된 응답 오류를 던진다</summary>

- **전제**: `200` 상태로 깨진 JSON 문자열(`"{broken"`)을 돌려주고 호출 횟수를 세는 커스텀 `fetch`로 클라이언트를 만들었다
- **행동**: `settings.get()`을 호출한다
- **결과**:
  - `AI-CLI-23.1` `status`가 `200`이고 `code`가 `"INVALID_RESPONSE"`인 `AiClientError`로 거절된다
  - `AI-CLI-23.2` 커스텀 `fetch`가 1회만 호출된다

</details>

---

## 3. 서버 핸들러 종단간 연결 (`integration`)

### 핵심 요구사항

<details>
<summary><strong><code>AI-CLI-24</code></strong> 실제 서버 핸들러와 붙였을 때 설정·모델 목록·대화 CRUD·단발 생성이 끝까지 동작한다</summary>

- **전제**: 실제 PostgreSQL + `startMonti` + `startAi` + 로컬 `node:http` LLM 대역 서버로 `createAiHttpHandler({ ai, monti })`를 만들고, 유효한 세션 쿠키를 실어 핸들러를 호출하는 메모리 `fetch`로 `createAiClient`를 연결했다
- **행동**: `settings.update` → `settings.get` → `models.list` → `conversations.create` → `conversations.list` → `conversations.get` → `complete` → `conversations.delete`를 순서대로 호출한다
- **결과**:
  - `AI-CLI-24.1` `settings.update`와 `settings.get`이 저장된 `{ keyId, model }`을 돌려준다
  - `AI-CLI-24.2` `models.list`가 대역 서버 모델 배열을 돌려준다
  - `AI-CLI-24.3` `conversations.create`·`list`·`get`이 생성한 대화를 문자열 날짜(`createdAt`, `updatedAt`)와 함께 돌려준다
  - `AI-CLI-24.4` `complete`가 대역 서버 생성 텍스트를 `{ value }`로 돌려준다
  - `AI-CLI-24.5` `conversations.delete`가 `undefined`를 돌려주고 이후 `conversations.get`은 `status: 404`, `code: "NOT_FOUND"` `AiClientError`로 거절된다

</details>

<details>
<summary><strong><code>AI-CLI-25</code></strong> 실제 서버 핸들러와 <code>DefaultChatTransport</code>로 연결해 저장형 채팅·도구 승인·임시 채팅을 스트리밍할 수 있다</summary>

- **전제**: 실제 `createAiHttpHandler`, 기본 키·모델, 로컬 `node:http` LLM 대역 서버, 생성된 대화 1건, 유효한 세션 쿠키를 실어 핸들러를 호출하는 메모리 `fetch`와 `createAiClient`가 있다
- **행동**: `new DefaultChatTransport(client.chatTransportOptions({ conversationId }))`로 저장형 대화 메시지 전송과 도구 승인(`approval-responded`) 재개를 실행하고, `new DefaultChatTransport(client.chatTransportOptions())`로 임시 대화 메시지도 전송한다
- **결과**:
  - `AI-CLI-25.1` 저장형 대화 전송이 `UIMessageChunk` 스트림을 돌려주고 DB 대화 상세에 메시지가 저장된다
  - `AI-CLI-25.2` 도구 승인 재개가 승인된 작업을 실행하고 후속 답변 스트림을 돌려준다
  - `AI-CLI-25.3` 임시 대화 전송이 스트림을 돌려주고 대화 목록에 새 대화를 추가하지 않는다

</details>

<details>
<summary><strong><code>AI-CLI-26</code></strong> 실제 서버 핸들러에 쿠키 없이 클라이언트로 요청하면 미인증 오류로 거절된다</summary>

- **전제**: 실제 `createAiHttpHandler({ ai, monti })`에 쿠키 없이 연결한 `createAiClient`가 있다
- **행동**: `client.settings.get()`을 호출한다
- **결과**:
  - `AI-CLI-26.1` `status`가 `401`이고 `code`가 `"UNAUTHORIZED"`인 `AiClientError`로 거절된다

</details>
