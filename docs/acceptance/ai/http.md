# `http/` 인수 조건

[`docs/refactor/ai.md`](../../refactor/ai.md) 5.1절(`@monti-cms/ai/http` Web Standard HTTP·SSE 핸들러)의 인수 조건이다. 단위·통합 검증은 실제 PostgreSQL + `startMonti` + `startAi` + 로컬 `node:http` LLM 대역 서버 위에서 표준 `Request`·`Response`로 실행한다.

| 기능 | 하는 일 | 주요 거절 |
|---|---|---|
| 경로 매칭·옵션 (`input.ts`, `protocol.ts`) | `basePath`(기본 `"/api/ai"`, 루트 `""`·`"/"`, 끝 슬래시 제거), 퍼센트 디코딩, 8개 고정 라우트와 HTTP 메서드 대소문자 무관(`"patch"` 포함) 매칭을 처리한다 | 잘못된 `cookie.name`·`basePath`(`?`·`#`) 생성 거절, 없는 경로·접두 경계 위반 `404`, 메서드 불일치 `405` + `Allow`, 잘못된 퍼센트 인코딩 `400` |
| 세션 인증 (`handler.ts`) | 모든 AI 요청에서 `Cookie` 헤더의 세션 쿠키를 `monti.session.get`으로 검증한다 | 쿠키 없음·만료·위조 토큰 시 `ai.*` 호출 없이 `401 UNAUTHORIZED` |
| 입력 검증·실행·SSE (`handler.ts`, `input.ts`) | `settings`, `models?keyId=...`, `conversations`, `run`(저장형·승인 재개·임시 대화 AI SDK SSE 스트림)을 실행하고 `request.signal`을 전달하며 모든 응답에 `Cache-Control: no-store`를 붙인다 | 비-JSON `Content-Type`·깨진/비객체 JSON·엄격 스키마 위반(모르는 키·분기 혼합)·허용되지 않은 쿼리 `400`, 1 MiB 초과 본문 `413 PAYLOAD_TOO_LARGE`, 동시 실행 등 스트림 전 `MontiError` → `400`~`409` JSON, 내부 예외 → 상세 숨김 `500`, 안전한 서버 오류 기록 |

> **공통 계약**: `http/`는 `@monti-cms/ai` 본체의 `db/`·`providers/`·`tools/`를 직접 import하지 않으며 `.dependency-cruiser.cjs`로 자동 검증한다. 모든 응답(성공 JSON·`204`·SSE·오류)은 `Cache-Control: no-store` 헤더를 포함한다.

---

## 1. 세션 인증과 옵션 (`auth` · `options`)

### 핵심 요구사항

<details>
<summary><strong><code>AI-HTTP-1</code></strong> 유효한 세션 쿠키로 요청하면 AI 기본 설정을 조회할 수 있다</summary>

- **전제**: 실제 PostgreSQL + `startMonti` + `startAi`로 `createAiHttpHandler({ ai, monti })`를 만들고, 로그인해 받은 유효한 세션 쿠키가 있다
- **행동**: 그 세션 쿠키를 실어 `GET /api/ai/settings`를 호출한다
- **결과**:
  - `AI-HTTP-1.1` 상태 코드가 `200`이다
  - `AI-HTTP-1.2` `content-type`이 `"application/json; charset=utf-8"`이다
  - `AI-HTTP-1.3` `cache-control`이 `"no-store"`이다
  - `AI-HTTP-1.4` 응답 본문이 `{ keyId: null, model: null }`이다

</details>

<details>
<summary><strong><code>AI-HTTP-2</code></strong> 사용자 지정 <code>basePath</code>와 <code>cookie.name</code>을 설정해 요청을 처리할 수 있다</summary>

- **전제**: `basePath: "/cms/ai/"`, `cookie: { name: "custom_sid" }`로 만든 핸들러와 유효한 세션 토큰이 있다
- **행동**: `custom_sid=<토큰>` 쿠키로 끝 슬래시가 붙은 `GET /cms/ai/settings/`를 호출한다
- **결과**:
  - `AI-HTTP-2.1` 상태 코드가 `200`이다
  - `AI-HTTP-2.2` 응답 본문이 `{ keyId: null, model: null }`이다

</details>

<details>
<summary><strong><code>AI-HTTP-3</code></strong> 루트 기준 <code>basePath</code>로 설정하면 접두 경로 없이 바로 요청을 처리한다</summary>

- **전제**: `basePath: ""`와 `basePath: "/"`로 만든 핸들러와 유효한 세션 쿠키가 있다
- **행동**: 두 핸들러에 각각 `GET /settings`를 호출한다
- **결과**:
  - `AI-HTTP-3.1` 두 요청 모두 상태 코드가 `200`이고 `{ keyId: null, model: null }`을 돌려준다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>AI-HTTP-4</code></strong> 로그인 쿠키가 없거나 만료·위조된 요청은 <code>ai</code>를 실행하지 않고 거절한다</summary>

- **전제**: 위조된 세션 토큰, DB에서 만료 시각(`expires_at`)이 과거인 세션 토큰, 그리고 `ai.conversations.create` 호출 횟수를 감시하는 핸들러가 있다
- **행동**: 쿠키 없이, 위조 토큰 쿠키로, 만료 토큰 쿠키로 `POST /api/ai/conversations`를 각각 호출한다
- **결과**:
  - `AI-HTTP-4.1` 세 요청 모두 상태 코드가 `401`이다
  - `AI-HTTP-4.2` 세 응답 모두 `cache-control`이 `"no-store"`이다
  - `AI-HTTP-4.3` 세 응답 본문 모두 `error.code`가 `"UNAUTHORIZED"`이다
  - `AI-HTTP-4.4` `ai.conversations.create`가 한 번도 호출되지 않고 대화 테이블에 행이 생기지 않는다

</details>

<details>
<summary><strong><code>AI-HTTP-5</code></strong> 잘못된 쿠키 이름이나 <code>?</code>·<code>#</code>가 붙은 <code>basePath</code>로는 핸들러를 만들 수 없다</summary>

- **전제**: 빈 문자열·공백·`;`·`=`·제어 문자가 든 `cookie.name`과 `?`·`#`가 붙은 `basePath`가 있다
- **행동**: 각 잘못된 옵션으로 `createAiHttpHandler`를 호출한다
- **결과**:
  - `AI-HTTP-5.1` 모두 핸들러 생성 시점에 즉시 오류를 던진다

</details>

---

## 2. AI 라우트 실행 (`settings` · `models` · `conversations` · `run`)

### 핵심 요구사항

<details>
<summary><strong><code>AI-HTTP-6</code></strong> <code>PATCH /api/ai/settings</code>로 기본 AI 키와 모델을 수정할 수 있으며 소문자 메서드도 허용한다</summary>

- **전제**: 유효한 세션 쿠키와 `openai` 서비스 API 키 1건이 저장되어 있다
- **행동**: 소문자 메서드 `"patch"`로 `PATCH /api/ai/settings`에 `{ keyId, model: "gpt-4o" }` JSON 본문을 보낸다
- **결과**:
  - `AI-HTTP-6.1` 상태 코드가 `200`이다
  - `AI-HTTP-6.2` 응답 본문이 `{ keyId, model: "gpt-4o" }`이다

</details>

<details>
<summary><strong><code>AI-HTTP-7</code></strong> <code>GET /api/ai/models?keyId=...</code>로 저장된 키의 모델 목록을 조회한다</summary>

- **전제**: 로컬 `node:http` 대역 서버가 모델 목록을 반환하도록 준비되어 있고, `openai` API 키와 유효한 세션 쿠키가 있다
- **행동**: 세션 쿠키를 실어 `GET /api/ai/models?keyId=<keyId>`를 호출한다
- **결과**:
  - `AI-HTTP-7.1` 상태 코드가 `200`이다
  - `AI-HTTP-7.2` 응답 본문이 대역 서버가 돌려준 모델 배열과 일치한다

</details>

<details>
<summary><strong><code>AI-HTTP-8</code></strong> <code>POST /api/ai/conversations</code>로 새 대화를 만들면 생성된 대화 요약을 돌려준다</summary>

- **전제**: 유효한 세션 쿠키가 있다
- **행동**: 세션 쿠키를 실어 `POST /api/ai/conversations`에 `{ title: "블로그 초안" }` JSON 본문을 보낸다
- **결과**:
  - `AI-HTTP-8.1` 상태 코드가 `201`이다
  - `AI-HTTP-8.2` 응답 본문에 `id`, `title: "블로그 초안"`, `createdAt`, `updatedAt`이 담긴다

</details>

<details>
<summary><strong><code>AI-HTTP-9</code></strong> <code>POST /api/ai/conversations</code>는 본문이 비어 있어도 빈 제목으로 대화를 만든다</summary>

- **전제**: 유효한 세션 쿠키가 있다
- **행동**: 세션 쿠키를 실어 본문과 `Content-Type` 없이 `POST /api/ai/conversations`를 호출한다
- **결과**:
  - `AI-HTTP-9.1` 상태 코드가 `201`이다
  - `AI-HTTP-9.2` 응답 본문에 `id`와 `title: ""`이 담긴다

</details>

<details>
<summary><strong><code>AI-HTTP-10</code></strong> <code>GET /api/ai/conversations</code>로 저장된 대화 목록을 조회한다</summary>

- **전제**: 유효한 세션 쿠키와 생성된 대화 1건이 있다
- **행동**: 세션 쿠키를 실어 `GET /api/ai/conversations`를 호출한다
- **결과**:
  - `AI-HTTP-10.1` 상태 코드가 `200`이다
  - `AI-HTTP-10.2` 응답 배열에 생성한 대화의 `id`와 `title`이 포함된다

</details>

<details>
<summary><strong><code>AI-HTTP-11</code></strong> <code>GET /api/ai/conversations/:id</code>로 대화 상세와 메시지 목록을 조회한다</summary>

- **전제**: 유효한 세션 쿠키와 생성된 대화 1건이 있다
- **행동**: 세션 쿠키를 실어 `GET /api/ai/conversations/<id>`를 호출한다
- **결과**:
  - `AI-HTTP-11.1` 상태 코드가 `200`이다
  - `AI-HTTP-11.2` 응답 본문에 해당 `id`와 `messages: []`가 담긴다

</details>

<details>
<summary><strong><code>AI-HTTP-12</code></strong> <code>DELETE /api/ai/conversations/:id</code>로 대화를 삭제하면 본문 없이 성공한다</summary>

- **전제**: 유효한 세션 쿠키와 생성된 대화 1건이 있다
- **행동**: 세션 쿠키를 실어 `DELETE /api/ai/conversations/<id>`를 호출한다
- **결과**:
  - `AI-HTTP-12.1` 상태 코드가 `204`이다
  - `AI-HTTP-12.2` `cache-control`이 `"no-store"`이고 `content-type` 헤더가 없다
  - `AI-HTTP-12.3` 응답 본문이 비어 있다
  - `AI-HTTP-12.4` 이어서 `GET /api/ai/conversations/<id>`를 호출하면 상태 `404`로 거절된다

</details>

<details>
<summary><strong><code>AI-HTTP-13</code></strong> <code>POST /api/ai/run</code>으로 저장형 대화에 메시지를 보내면 AI SDK 표준 SSE 스트림으로 답변을 보낸다</summary>

- **전제**: 기본 AI 키·모델이 설정되어 있고, 로컬 `node:http` LLM 대역 서버가 텍스트 스트림을 돌려주며, 생성된 대화 1건과 유효한 세션 쿠키가 있다
- **행동**: 세션 쿠키를 실어 `POST /api/ai/run`에 `{ conversationId, message: "안녕" }` JSON 본문을 보낸다
- **결과**:
  - `AI-HTTP-13.1` 상태 코드가 `200`이다
  - `AI-HTTP-13.2` `content-type`에 `"text/event-stream"`이 포함된다
  - `AI-HTTP-13.3` `x-vercel-ai-ui-message-stream` 헤더가 `"v1"`이고 `cache-control`이 `"no-store"`이다
  - `AI-HTTP-13.4` SSE 본문에 텍스트 델타 청크와 종료 마커(`[DONE]`)가 포함된다

</details>

<details>
<summary><strong><code>AI-HTTP-14</code></strong> <code>POST /api/ai/run</code>으로 도구 승인 결정을 보내면 승인된 작업을 실행하고 이어서 스트리밍한다</summary>

- **전제**: 기본 AI 키·모델과 대화가 있고, 첫 번째 `POST /api/ai/run` 호출로 쓰기 도구 승인 대기(`approval-requested`) 상태가 DB에 저장되어 있다
- **행동**: 대기 중인 `approvalId`를 담아 `POST /api/ai/run`에 `{ conversationId, approvals: [{ approvalId, approved: true }] }`를 보낸다
- **결과**:
  - `AI-HTTP-14.1` 상태 코드가 `200`이다
  - `AI-HTTP-14.2` `content-type`에 `"text/event-stream"`이 포함된다
  - `AI-HTTP-14.3` SSE 본문에 도구 실행 결과와 후속 답변이 포함된다

</details>

<details>
<summary><strong><code>AI-HTTP-15</code></strong> <code>POST /api/ai/run</code>으로 임시 대화 메시지를 보내면 저장 없이 SSE 스트림으로 답변한다</summary>

- **전제**: 기본 AI 키·모델이 설정되어 있고, 로컬 `node:http` LLM 대역 서버가 텍스트 스트림을 돌려주며, 대화가 하나도 없고 유효한 세션 쿠키가 있다
- **행동**: 세션 쿠키를 실어 `POST /api/ai/run`에 `{ messages: [{ id: "u1", role: "user", parts: [{ type: "text", text: "다듬어줘" }] }] }` JSON 본문을 보낸다
- **결과**:
  - `AI-HTTP-15.1` 상태 코드가 `200`이고 `content-type`에 `"text/event-stream"`이 포함된다
  - `AI-HTTP-15.2` SSE 본문에 텍스트 델타와 `[DONE]`이 포함된다
  - `AI-HTTP-15.3` `ai.conversations.list()`가 여전히 빈 배열이다

</details>

<details>
<summary><strong><code>AI-HTTP-17</code></strong> 요청의 취소 신호가 <code>models.list</code>·<code>run</code> 호출에 그대로 전달된다</summary>

- **전제**: 전달받은 `signal`을 기록하는 대역 `ai` 객체로 만든 핸들러와 유효한 세션 쿠키, `AbortController` 둘이 있다
- **행동**: 각 `AbortController.signal`을 붙인 `Request`로 `GET /api/ai/models?keyId=k1`, `POST /api/ai/run`을 각각 호출한다
- **결과**:
  - `AI-HTTP-17.1` `ai.models.list`에 전달된 `signal`이 해당 `Request.signal`과 같다
  - `AI-HTTP-17.2` `ai.run`에 전달된 `signal`이 해당 `Request.signal`과 같다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>AI-HTTP-18</code></strong> 없는 경로나 접두 경계 밖 요청은 찾을 수 없다고 답한다</summary>

- **전제**: `basePath: "/api/ai"` 핸들러와 유효한 세션 쿠키가 있다
- **행동**: `GET /api/ai2/settings`, `GET /api/ai/unknown`, `GET /api/ai/conversations/a/b`를 각각 호출한다
- **결과**:
  - `AI-HTTP-18.1` 세 요청 모두 상태 코드가 `404`이다
  - `AI-HTTP-18.2` 세 응답 모두 `error.code`가 `"NOT_FOUND"`이다

</details>

<details>
<summary><strong><code>AI-HTTP-19</code></strong> 다른 메서드로 열린 경로에 허용되지 않은 메서드를 보내면 허용 목록과 함께 거절한다</summary>

- **전제**: `basePath: "/api/ai"` 핸들러와 유효한 세션 쿠키가 있다
- **행동**: `DELETE /api/ai/settings`와 `PUT /api/ai/conversations`를 각각 호출한다
- **결과**:
  - `AI-HTTP-19.1` 두 요청 모두 상태 코드가 `405`이고 `error.code`가 `"METHOD_NOT_ALLOWED"`이다
  - `AI-HTTP-19.2` `DELETE /api/ai/settings` 응답의 `allow` 헤더가 `"GET, PATCH"`이다
  - `AI-HTTP-19.3` `PUT /api/ai/conversations` 응답의 `allow` 헤더가 `"GET, POST"`이다

</details>

<details>
<summary><strong><code>AI-HTTP-20</code></strong> 경로 세그먼트의 퍼센트 인코딩이 잘못되었으면 거절한다</summary>

- **전제**: 핸들러와 유효한 세션 쿠키가 있다
- **행동**: `GET /api/ai/conversations/%E0%A4%A`를 호출한다
- **결과**:
  - `AI-HTTP-20.1` 상태 코드가 `400`이다
  - `AI-HTTP-20.2` 응답 본문의 `error.code`가 `"BAD_REQUEST"`이다

</details>

<details>
<summary><strong><code>AI-HTTP-21</code></strong> <code>GET /api/ai/models</code>에 <code>keyId</code>가 빠지거나 중복되거나 다른 쿼리가 붙으면 거절한다</summary>

- **전제**: 핸들러와 유효한 세션 쿠키가 있다
- **행동**: `GET /api/ai/models`, `GET /api/ai/models?keyId=`, `GET /api/ai/models?keyId=a&keyId=b`, `GET /api/ai/models?keyId=a&extra=1`을 각각 호출한다
- **결과**:
  - `AI-HTTP-21.1` 네 요청 모두 상태 코드가 `400`이고 `error.code`가 `"BAD_REQUEST"`이다

</details>

<details>
<summary><strong><code>AI-HTTP-22</code></strong> 쿼리를 받지 않는 라우트에 쿼리 파라미터가 붙으면 거절한다</summary>

- **전제**: 핸들러와 유효한 세션 쿠키가 있다
- **행동**: `GET /api/ai/settings?foo=1`, `POST /api/ai/conversations?foo=1`, `POST /api/ai/run?dryRun=true`를 각각 호출한다
- **결과**:
  - `AI-HTTP-22.1` 세 요청 모두 상태 코드가 `400`이고 `error.code`가 `"BAD_REQUEST"`이다

</details>

<details>
<summary><strong><code>AI-HTTP-23</code></strong> JSON 형식이 아니거나 모르는 키·분기 혼합이 들어 있는 요청 본문은 실행 전에 거절한다</summary>

- **전제**: 핸들러와 유효한 세션 쿠키가 있다
- **행동**: `text/plain` 본문, 깨진 JSON `"{broken"`, 배열 JSON `"[]"`, `signal` 같은 모르는 키를 넣은 `POST /api/ai/run` (`{ conversationId: "c", message: "hi", signal: "spoofed" }`), 분기가 섞인 `POST /api/ai/run` (`{ conversationId: "c", message: "a", approvals: [] }`와 `{ conversationId: "c", messages: [] }`)을 각각 보낸다
- **결과**:
  - `AI-HTTP-23.1` 여섯 요청 모두 상태 코드가 `400`이고 `error.code`가 `"BAD_REQUEST"`이다

</details>

<details>
<summary><strong><code>AI-HTTP-24</code></strong> 요청 본문이 1 MiB를 넘으면 스트림을 즉시 중단하고 크기 초과 오류로 거절한다</summary>

- **전제**: 핸들러와 유효한 세션 쿠키가 있다
- **행동**: `Content-Length` 헤더 없이 1 MiB(`1_048_576`바이트)를 넘는 JSON 본문 스트림을 `POST /api/ai/run`으로 보낸다
- **결과**:
  - `AI-HTTP-24.1` 상태 코드가 `413`이고 `error.code`가 `"PAYLOAD_TOO_LARGE"`이다
  - `AI-HTTP-24.2` `cache-control`이 `"no-store"`이다

</details>

<details>
<summary><strong><code>AI-HTTP-25</code></strong> 같은 대화에 실행 요청이 겹치면 두 번째 요청은 스트림 대신 충돌 JSON 오류로 거절한다</summary>

- **전제**: 기본 AI 키·모델과 대화가 있고, 첫 번째 `POST /api/ai/run`이 응답 스트림을 열어둔 채 아직 끝나지 않은 상태다
- **행동**: 같은 `conversationId`로 두 번째 `POST /api/ai/run`을 보낸다
- **결과**:
  - `AI-HTTP-25.1` 두 번째 응답의 상태 코드가 `409`이다
  - `AI-HTTP-25.2` `content-type`이 `"application/json; charset=utf-8"`이고 `error.code`가 `"CONFLICT"`이다

</details>

<details>
<summary><strong><code>AI-HTTP-26</code></strong> 없는 대화를 조회하면 찾을 수 없음 JSON 오류를 돌려준다</summary>

- **전제**: 핸들러와 유효한 세션 쿠키가 있다
- **행동**: 없는 대화 ID로 `GET /api/ai/conversations/00000000-0000-0000-0000-000000000000`을 호출한다
- **결과**:
  - `AI-HTTP-26.1` 상태 코드가 `404`이다
  - `AI-HTTP-26.2` 응답 본문의 `error.code`가 `"NOT_FOUND"`이다

</details>

<details>
<summary><strong><code>AI-HTTP-27</code></strong> 예기치 않은 내부 오류가 나면 원문과 비밀값을 숨기고 내부 오류 JSON을 돌려준다</summary>

- **전제**: `ai.settings.get`이 `"db-secret-token leak"` 메시지의 일반 `Error`를 던지도록 만든 핸들러와 유효한 세션 쿠키가 있다. 비밀값을 담은 쿼리나 본문을 받는 AI 작업도 예기치 않은 오류를 던진다
- **행동**: 세션 쿠키를 실어 각 실패하는 AI 작업을 호출한다
- **결과**:
  - `AI-HTTP-27.1` 상태 코드가 `500`이다
  - `AI-HTTP-27.2` `cache-control`이 `"no-store"`이다
  - `AI-HTTP-27.3` 응답 본문의 `error.code`가 `"INTERNAL_ERROR"`이다
  - `AI-HTTP-27.4` 응답 본문에 `"db-secret-token"`이 포함되지 않는다
  - `AI-HTTP-27.5` 기본 `console.error`가 각 실패한 AI 작업의 등록 이름과 `INTERNAL_ERROR`를 담은 안전한 서버 오류 기록을 한 번씩 남긴다. 원본 오류·스택·요청 URL·헤더·본문·비밀값은 전달하지 않는다.

</details>

<details>
<summary><strong><code>AI-HTTP-28</code></strong> 호스트가 서버 오류 기록 방식을 지정해도 기존 오류 응답은 유지된다</summary>

- **전제**: 스트림을 열기 전에 내부 오류를 내는 핸들러에 `onError` 기록 콜백을 지정한다. 정상 기록, 동기 예외, 비동기 거절을 각각 내는 콜백이 있다.
- **행동**: 각 핸들러로 내부 오류를 내는 AI 작업을 호출한다.
- **결과**:
  - `AI-HTTP-28.1` 각 콜백이 기본 기록과 동일한 안전한 서버 오류 기록을 한 번 받으며 기본 `console.error`는 호출하지 않는다.
  - `AI-HTTP-28.2` 각 응답은 기존과 같은 상세 숨김 `500 INTERNAL_ERROR` JSON이고 콜백 오류가 요청 밖으로 전파되지 않는다.

</details>

<details>
<summary><strong><code>AI-HTTP-29</code></strong> 정상적으로 거절된 요청은 내부 서버 오류로 기록하지 않는다</summary>

- **전제**: 기본 기록을 쓰는 핸들러와 `onError`를 지정한 핸들러가 있다.
- **행동**: 각 핸들러에 정상적인 도메인 오류, 없는 경로, 허용되지 않은 메서드, 본문 크기 초과로 거절될 요청을 보낸다.
- **결과**:
  - `AI-HTTP-29.1` 기존의 대응하는 `4xx` 오류 응답을 반환한다.
  - `AI-HTTP-29.2` 기본 `console.error`와 `onError`에 내부 오류 기록을 남기지 않는다.

</details>
