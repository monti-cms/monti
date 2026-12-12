# `http/` 인수 조건

[`docs/refactor/ai.md`](../../refactor/ai.md) 5.1절(`@monti-cms/ai/http` Web Standard HTTP·SSE 핸들러)의 인수 조건이다. 단위·통합 검증은 실제 PostgreSQL + `startMonti` + `startAi` + 로컬 `node:http` LLM 대역 서버 위에서 표준 `Request`·`Response`로 실행한다.

| 기능 | 하는 일 | 주요 거절 |
|---|---|---|
| 경로 매칭·옵션 (`input.ts`, `protocol.ts`) | `basePath`(기본 `"/api/ai"`, 루트 `""`·`"/"`, 끝 슬래시 제거), 퍼센트 디코딩, 9개 고정 라우트와 HTTP 메서드 대소문자 무관 매칭을 처리한다 | 잘못된 `cookie.name`·`basePath`(`?`·`#`) 생성 거절, 없는 경로·접두 경계 위반 `404`, 메서드 불일치 `405` + `Allow`, 잘못된 퍼센트 인코딩 `400` |
| 세션 인증 (`handler.ts`) | 모든 AI 요청에서 `Cookie` 헤더의 세션 쿠키를 `monti.session.get`으로 검증한다 | 쿠키 없음·만료·위조 토큰 시 `ai.*` 호출 없이 `401 UNAUTHORIZED` |
| 입력 검증·실행·SSE (`handler.ts`, `input.ts`) | `settings`, `models?keyId=...`, `conversations`, `run`(AI SDK SSE 스트림), `complete`를 실행하고 `request.signal`을 전달하며 모든 응답에 `Cache-Control: no-store`를 붙인다 | 비-JSON `Content-Type`·깨진/비객체 JSON·잘못된 스키마·허용되지 않은 쿼리 `400`, 1 MiB 초과 본문 `413 PAYLOAD_TOO_LARGE`, 코어/AI `MontiError` → `400`~`409`, 내부 예외 → 상세 숨김 `500` |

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
  - `AI-HTTP-1.2` `content-type`이 `"application/json; charset=utf-8"`이고 `cache-control`이 `"no-store"`이다
  - `AI-HTTP-1.3` 응답 본문이 `{ keyId: null, model: null }`이다

</details>

<details>
<summary><strong><code>AI-HTTP-2</code></strong> 사용자 지정 <code>basePath</code>와 <code>cookie.name</code>을 설정해도 정상 동작한다</summary>

- **전제**: `basePath: "/cms/ai/"`, `cookie: { name: "custom_sid" }`로 만든 핸들러와 루트 `basePath: ""`로 만든 핸들러, 그리고 유효한 세션 토큰이 있다
- **행동**: `custom_sid=<토큰>` 쿠키로 `GET /cms/ai/settings/`를 호출하고, 루트 핸들러에 `monti_session=<토큰>` 쿠키로 `GET /settings`를 호출한다
- **결과**:
  - `AI-HTTP-2.1` `GET /cms/ai/settings/`가 상태 `200`으로 설정 JSON을 돌려준다
  - `AI-HTTP-2.2` 루트 핸들러의 `GET /settings`가 상태 `200`으로 설정 JSON을 돌려준다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>AI-HTTP-3</code></strong> 로그인 쿠키가 없거나 만료·위조된 요청은 <code>ai</code>를 실행하지 않고 거절한다</summary>

- **전제**: 유효하지 않은 세션 토큰, DB에서 만료 시각(`expires_at`)이 과거인 세션 토큰, 그리고 `ai.conversations.create` 호출 여부를 감시하는 핸들러가 있다
- **행동**: 쿠키 없이, 위조 토큰 쿠키로, 만료 토큰 쿠키로 `POST /api/ai/conversations`를 각각 호출한다
- **결과**:
  - `AI-HTTP-3.1` 세 요청 모두 상태 코드가 `401`이다
  - `AI-HTTP-3.2` 세 응답 모두 `cache-control`이 `"no-store"`이고 본문이 `{ error: { code: "UNAUTHORIZED", message: ... } }` 모양이다
  - `AI-HTTP-3.3` `ai.conversations.create`가 한 번도 호출되지 않고 대화 테이블에 행이 생기지 않는다

</details>

<details>
<summary><strong><code>AI-HTTP-4</code></strong> 잘못된 쿠키 이름이나 <code>?</code>·<code>#</code>가 붙은 <code>basePath</code>로는 핸들러를 만들 수 없다</summary>

- **전제**: 빈 문자열·공백·`;`·`=`·제어 문자가 든 `cookie.name`과 `?`·`#`가 붙은 `basePath`가 있다
- **행동**: 각 잘못된 옵션으로 `createAiHttpHandler`를 호출한다
- **결과**:
  - `AI-HTTP-4.1` 모두 핸들러 생성 시점에 즉시 오류를 던진다

</details>

---

## 2. AI 라우트 실행 (`settings` · `models` · `conversations` · `run` · `complete`)

### 핵심 요구사항

<details>
<summary><strong><code>AI-HTTP-5</code></strong> <code>PATCH /api/ai/settings</code>로 기본 AI 키와 모델을 수정할 수 있다</summary>

- **전제**: 유효한 세션 쿠키와 `openai` 서비스 API 키 1건이 저장되어 있다
- **행동**: 세션 쿠키를 실어 `PATCH /api/ai/settings`에 `{ keyId, model: "gpt-4o" }` JSON 본문을 보낸다
- **결과**:
  - `AI-HTTP-5.1` 상태 코드가 `200`이고 `cache-control`이 `"no-store"`이다
  - `AI-HTTP-5.2` 응답 본문이 `{ keyId, model: "gpt-4o" }`이다

</details>

<details>
<summary><strong><code>AI-HTTP-6</code></strong> <code>GET /api/ai/models?keyId=...</code>로 저장된 키의 모델 목록을 조회한다</summary>

- **전제**: 로컬 `node:http` 대역 서버가 모델 목록을 반환하도록 준비되어 있고, `openai` API 키와 유효한 세션 쿠키가 있다
- **행동**: 세션 쿠키를 실어 `GET /api/ai/models?keyId=<keyId>`를 호출한다
- **결과**:
  - `AI-HTTP-6.1` 상태 코드가 `200`이고 `cache-control`이 `"no-store"`이다
  - `AI-HTTP-6.2` 응답 본문이 대역 서버가 돌려준 모델 배열과 일치한다

</details>

<details>
<summary><strong><code>AI-HTTP-7</code></strong> <code>POST /api/ai/conversations</code>로 새 대화를 만들면 <code>201</code>과 생성된 대화 요약을 돌려준다</summary>

- **전제**: 유효한 세션 쿠키가 있다
- **행동**: 세션 쿠키를 실어 `POST /api/ai/conversations`에 `{ title: "블로그 초안" }` JSON 본문을 보낸다
- **결과**:
  - `AI-HTTP-7.1` 상태 코드가 `201`이고 `cache-control`이 `"no-store"`이다
  - `AI-HTTP-7.2` 응답 본문에 `id`, `title: "블로그 초안"`, `createdAt`, `updatedAt`이 담긴다

</details>

<details>
<summary><strong><code>AI-HTTP-8</code></strong> <code>POST /api/ai/conversations</code>는 본문이 비어 있어도 기본 제목으로 대화를 만든다</summary>

- **전제**: 유효한 세션 쿠키가 있다
- **행동**: 세션 쿠키를 실어 본문과 `Content-Type` 없이 `POST /api/ai/conversations`를 호출한다
- **결과**:
  - `AI-HTTP-8.1` 상태 코드가 `201`이다
  - `AI-HTTP-8.2` 응답 본문에 `id`와 빈 문자열 `title: ""`이 담긴다

</details>

<details>
<summary><strong><code>AI-HTTP-9</code></strong> <code>GET /api/ai/conversations</code>와 <code>GET /api/ai/conversations/:id</code>로 대화 목록과 상세를 조회한다</summary>

- **전제**: 유효한 세션 쿠키와 생성된 대화 1건이 있다
- **행동**: `GET /api/ai/conversations`를 호출한 뒤, 이어서 `GET /api/ai/conversations/<id>`를 호출한다
- **결과**:
  - `AI-HTTP-9.1` 목록 응답 상태가 `200`이고 생성한 대화가 배열에 포함된다
  - `AI-HTTP-9.2` 상세 응답 상태가 `200`이고 `id`와 `messages: []`가 담긴다

</details>

<details>
<summary><strong><code>AI-HTTP-10</code></strong> <code>DELETE /api/ai/conversations/:id</code>로 대화를 삭제하면 <code>204</code> 빈 응답을 돌려준다</summary>

- **전제**: 유효한 세션 쿠키와 생성된 대화 1건이 있다
- **행동**: 세션 쿠키를 실어 `DELETE /api/ai/conversations/<id>`를 호출한다
- **결과**:
  - `AI-HTTP-10.1` 상태 코드가 `204`이고 `cache-control`이 `"no-store"`이다
  - `AI-HTTP-10.2` 응답 본문이 비어 있고 `content-type` 헤더가 없다
  - `AI-HTTP-10.3` 이어서 `GET /api/ai/conversations/<id>`를 호출하면 `404 NOT_FOUND`로 거절된다

</details>

<details>
<summary><strong><code>AI-HTTP-11</code></strong> <code>POST /api/ai/run</code>을 호출하면 AI SDK 표준 SSE 스트림으로 답변을 흘려 보낸다</summary>

- **전제**: 기본 AI 키·모델이 설정되어 있고, 로컬 `node:http` LLM 대역 서버가 텍스트 스트림을 돌려주며, 생성된 대화 1건과 유효한 세션 쿠키가 있다
- **행동**: 세션 쿠키를 실어 `POST /api/ai/run`에 `{ conversationId, message: "안녕" }` JSON 본문을 보낸다
- **결과**:
  - `AI-HTTP-11.1` 상태 코드가 `200`이다
  - `AI-HTTP-11.2` `content-type`에 `"text/event-stream"`이 포함되고 `x-vercel-ai-ui-message-stream` 헤더가 `"v1"`, `cache-control`이 `"no-store"`이다
  - `AI-HTTP-11.3` SSE 본문에 텍스트 델타 청크와 종료 마커(`[DONE]`)가 포함된다

</details>

<details>
<summary><strong><code>AI-HTTP-12</code></strong> <code>POST /api/ai/run</code>으로 도구 승인 결정(<code>approvals</code>)을 보내면 승인된 작업을 실행하고 이어서 스트리밍한다</summary>

- **전제**: 기본 AI 키·모델과 대화가 있고, 첫 번째 `POST /api/ai/run` 호출로 쓰기 도구 승인 대기(`approval-requested`) 상태가 DB에 저장되어 있다
- **행동**: 대기 중인 `approvalId`를 `approved: true`로 담아 `POST /api/ai/run`에 `{ conversationId, approvals: [{ approvalId, approved: true }] }`를 보낸다
- **결과**:
  - `AI-HTTP-12.1` 상태 코드가 `200`이고 `content-type`에 `"text/event-stream"`이 포함된다
  - `AI-HTTP-12.2` SSE 본문에 도구 실행 완료와 후속 답변이 포함된다

</details>

<details>
<summary><strong><code>AI-HTTP-13</code></strong> <code>POST /api/ai/complete</code>로 단발 생성을 요청하면 생성된 값을 JSON으로 돌려준다</summary>

- **전제**: 기본 AI 키·모델이 설정되어 있고, 로컬 `node:http` LLM 대역 서버가 단발 응답을 돌려주며, 유효한 세션 쿠키가 있다
- **행동**: 세션 쿠키를 실어 `POST /api/ai/complete`에 `{ prompt: "제목 추천" }` JSON 본문을 보낸다
- **결과**:
  - `AI-HTTP-13.1` 상태 코드가 `200`이고 `cache-control`이 `"no-store"`이다
  - `AI-HTTP-13.2` 응답 본문이 `{ value: ... }` 형태이고 대역 서버의 생성 텍스트와 일치한다

</details>

<details>
<summary><strong><code>AI-HTTP-14</code></strong> 요청의 <code>signal</code>이 취소되면 진행 중인 <code>ai.models.list</code>·<code>ai.run</code>·<code>ai.complete</code>에 취소 신호가 전달된다</summary>

- **전제**: `ai.complete`가 전달받은 `signal`을 기록하는 핸들러와 유효한 세션 쿠키, `AbortController`가 있다
- **행동**: `AbortController.signal`을 붙인 `Request`로 `POST /api/ai/complete`에 `{ prompt: "hi", signal: "spoofed" }`를 보낸다
- **결과**:
  - `AI-HTTP-14.1` `ai.complete`에 전달된 `signal`이 본문의 가짜 값이 아니라 `Request.signal`과 같다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>AI-HTTP-15</code></strong> 없는 경로·접두 경계 밖 경로는 <code>404</code>, 다른 메서드로 열린 경로는 <code>405</code>와 <code>Allow</code> 헤더로 거절한다</summary>

- **전제**: `basePath: "/api/ai"` 핸들러와 유효한 세션 쿠키가 있다
- **행동**: `GET /api/ai2/settings`, `GET /api/ai/unknown`, `DELETE /api/ai/settings`, `PUT /api/ai/conversations`를 호출한다
- **결과**:
  - `AI-HTTP-15.1` `/api/ai2/settings`와 `/api/ai/unknown`은 상태 `404`와 `code: "NOT_FOUND"`를 돌려준다
  - `AI-HTTP-15.2` `DELETE /api/ai/settings`는 상태 `405`, `code: "METHOD_NOT_ALLOWED"`, `allow: "GET, PATCH"`를 돌려준다
  - `AI-HTTP-15.3` `PUT /api/ai/conversations`는 상태 `405`, `code: "METHOD_NOT_ALLOWED"`, `allow: "GET, POST"`를 돌려준다

</details>

<details>
<summary><strong><code>AI-HTTP-16</code></strong> 경로 세그먼트의 퍼센트 인코딩이 잘못되었으면 <code>400</code>으로 거절한다</summary>

- **전제**: 핸들러와 유효한 세션 쿠키가 있다
- **행동**: `GET /api/ai/conversations/%E0%A4%A`를 호출한다
- **결과**:
  - `AI-HTTP-16.1` 상태 코드가 `400`이고 `code`가 `"BAD_REQUEST"`이다

</details>

<details>
<summary><strong><code>AI-HTTP-17</code></strong> <code>GET /api/ai/models</code>에 <code>keyId</code>가 없거나 중복되거나 다른 쿼리가 붙으면 <code>400</code>으로 거절한다</summary>

- **전제**: 핸들러와 유효한 세션 쿠키가 있다
- **행동**: `GET /api/ai/models`, `GET /api/ai/models?keyId=`, `GET /api/ai/models?keyId=a&keyId=b`, `GET /api/ai/models?keyId=a&extra=1`을 각각 호출한다
- **결과**:
  - `AI-HTTP-17.1` 네 요청 모두 상태 코드가 `400`이고 `code`가 `"BAD_REQUEST"`이다

</details>

<details>
<summary><strong><code>AI-HTTP-18</code></strong> 쿼리를 받지 않는 라우트에 쿼리 파라미터가 붙으면 <code>400</code>으로 거절한다</summary>

- **전제**: 핸들러와 유효한 세션 쿠키가 있다
- **행동**: `GET /api/ai/settings?foo=1`, `POST /api/ai/conversations?foo=1`, `POST /api/ai/run?dryRun=true`를 각각 호출한다
- **결과**:
  - `AI-HTTP-18.1` 세 요청 모두 상태 코드가 `400`이고 `code`가 `"BAD_REQUEST"`이다

</details>

<details>
<summary><strong><code>AI-HTTP-19</code></strong> 본문이 <code>application/json</code>이 아니거나 깨진 JSON·비객체 JSON·잘못된 스키마면 <code>400</code>으로 거절한다</summary>

- **전제**: 핸들러와 유효한 세션 쿠키가 있다
- **행동**: `text/plain` 본문, 깨진 JSON `"{broken"`, 배열 JSON `"[]"`, `prompt`가 빠진 `POST /api/ai/complete`, 분기가 모호한 `POST /api/ai/run` (`{ conversationId: "c", message: "a", approvals: [] }`)을 각각 보낸다
- **결과**:
  - `AI-HTTP-19.1` 다섯 요청 모두 상태 코드가 `400`이고 `code`가 `"BAD_REQUEST"`이다

</details>

<details>
<summary><strong><code>AI-HTTP-20</code></strong> 요청 본문이 1 MiB를 넘으면 스트림을 즉시 중단하고 <code>413</code>으로 거절한다</summary>

- **전제**: 핸들러와 유효한 세션 쿠키가 있다
- **행동**: `Content-Length` 헤더 없이 1 MiB(`1_048_576`바이트)를 넘는 JSON 본문 스트림을 `POST /api/ai/complete`로 보낸다
- **결과**:
  - `AI-HTTP-20.1` 상태 코드가 `413`이고 `code`가 `"PAYLOAD_TOO_LARGE"`이다
  - `AI-HTTP-20.2` `cache-control`이 `"no-store"`이다

</details>

<details>
<summary><strong><code>AI-HTTP-21</code></strong> <code>ai</code>가 던진 도메인 오류는 대응하는 HTTP 상태 코드와 오류 JSON으로 변환된다</summary>

- **전제**: 핸들러와 유효한 세션 쿠키가 있고, 없는 대화 ID로 조회할 수 있다
- **행동**: 없는 대화 ID로 `GET /api/ai/conversations/00000000-0000-0000-0000-000000000000`을 호출하고, 기본 키·모델 미설정 상태에서 `POST /api/ai/complete`를 호출한다
- **결과**:
  - `AI-HTTP-21.1` 없는 대화 조회는 상태 `404`와 `code: "NOT_FOUND"`를 돌려준다
  - `AI-HTTP-21.2` 기본 키·모델 미설정 `complete`는 상태 `400`과 `code: "BAD_REQUEST"`를 돌려준다

</details>

<details>
<summary><strong><code>AI-HTTP-22</code></strong> 예기치 않은 내부 오류가 나면 원문과 비밀값을 숨기고 <code>500</code> JSON 오류를 돌려준다</summary>

- **전제**: `ai.settings.get`이 `"db-secret-token leak"` 메시지의 일반 `Error`를 던지도록 만든 핸들러와 유효한 세션 쿠키가 있다
- **행동**: 세션 쿠키를 실어 `GET /api/ai/settings`를 호출한다
- **결과**:
  - `AI-HTTP-22.1` 상태 코드가 `500`이고 `cache-control`이 `"no-store"`이다
  - `AI-HTTP-22.2` 응답 본문의 `error.code`가 `"INTERNAL_ERROR"`이고 응답 본문에 `"db-secret-token"`이 포함되지 않는다

</details>
