# `providers/` · `settings` 인수 조건

[`docs/refactor/ai.md`](../../refactor/ai.md) 4.1절(설정과 공급자)과 5절(`db/settings.ts`, `providers/`)의 인수 조건이다.

| 대상 | 하는 일 | 주요 거절 |
|---|---|---|
| `settings.get` | 단일 `ai.settings` 행을 조회한다(`key_id`가 `null`이면 `model`도 `null`로 정규화) | 없음 |
| `settings.update` | 트랜잭션 안에서 기본 키·모델을 저장·부분 수정한다(키를 비우거나 다른 키로 바꾸며 `model`을 생략하면 `model`도 `null`로 비움) | 결과 `keyId`가 `null`인 상태로 `model` 지정·없는 키·비-AI 서비스 키·수정 중 키 동시 삭제(`23503`) `BAD_REQUEST` |
| `keyServices` · 어댑터 | 내장 공급자 4종(`openai`, `anthropic`, `google`, `openrouter`)의 표시 이름을 등록하고 키 연결을 공식 경로·인증 헤더로 확인하며, 공식 `baseURL`과 전달한 키로 모델을 생성한다 | 환경 변수 URL·키 무시 검증, 공급자 오류 응답 실패(키 원문 미노출), `3xx` 리다이렉트 차단 |
| `models.list` | `monti.withStoredKey`로 키 원문을 꺼내 해당 공급자 API에서 모델 목록을 매 호출마다 직접 조회한다(`signal` 취소 지원) | 없는 키 `NOT_FOUND`, 비-AI 서비스 키 `BAD_REQUEST`, `3xx` 리다이렉트·공급자 오류 실패(키 원문 미노출), `signal` 취소 중단 |

---

## 1. 설정 (`settings`)

### 핵심 요구사항

<details>
<summary><strong><code>AI-SET-1</code></strong> 초기 설정을 조회하면 키와 모델이 모두 비어 있다</summary>

- **전제**: `0001-initial`이 적용된 데이터베이스가 있다
- **행동**: `getSettings`를 실행한다
- **결과**:
  - `AI-SET-1.1` `{ keyId: null, model: null }`을 돌려준다

</details>

<details>
<summary><strong><code>AI-SET-2</code></strong> 유효한 AI 공급자 키와 모델을 기본 설정으로 저장한다</summary>

- **전제**: `openai` 서비스 키가 `api_keys`에 저장되어 있고 `ai.settings`는 비어 있다
- **행동**: `{ keyId, model: "gpt-4o" }`로 `updateSettings`를 실행한다
- **결과**:
  - `AI-SET-2.1` 반환값이 `{ keyId, model: "gpt-4o" }`이다
  - `AI-SET-2.2` `getSettings`로 다시 조회해도 `{ keyId, model: "gpt-4o" }`이다

</details>

<details>
<summary><strong><code>AI-SET-3</code></strong> <code>model</code>만 지정해 수정하면 기존 키는 그대로 유지된다</summary>

- **전제**: `openai` 키와 `model: "gpt-4o"`가 설정되어 있다
- **행동**: `{ model: "gpt-4o-mini" }`로 `updateSettings`를 실행한다
- **결과**:
  - `AI-SET-3.1` 반환값의 `keyId`는 기존 키 그대로이고 `model`만 `"gpt-4o-mini"`로 바뀐다
  - `AI-SET-3.2` `ai.settings` 행의 `key_id`가 기존 키 그대로이고 `model`이 `"gpt-4o-mini"`이다

</details>

<details>
<summary><strong><code>AI-SET-4</code></strong> 기본 키를 비우면 저장돼 있던 모델도 함께 비워진다</summary>

- **전제**: `openai` 키와 `model`이 설정되어 있다
- **행동**: `{ keyId: null }`로 `updateSettings`를 실행한다
- **결과**:
  - `AI-SET-4.1` 반환값의 `keyId`와 `model`이 모두 `null`이다
  - `AI-SET-4.2` `ai.settings` 행의 `key_id`와 `model`이 모두 `null`이다

</details>

<details>
<summary><strong><code>AI-SET-5</code></strong> 다른 키로 바꾸면서 모델을 생략하면 이전 키의 모델이 비워진다</summary>

- **전제**: 첫 번째 `openai` 키와 `model`이 설정되어 있고, 두 번째 `anthropic` 키가 `api_keys`에 저장되어 있다
- **행동**: `{ keyId: 두 번째 키 ID }`로 `updateSettings`를 실행한다
- **결과**:
  - `AI-SET-5.1` 반환값의 `keyId`가 두 번째 키 ID이고 `model`이 `null`이다
  - `AI-SET-5.2` `ai.settings` 행의 `key_id`가 두 번째 키 ID이고 `model`이 `null`이다

</details>

<details>
<summary><strong><code>AI-SET-6</code></strong> 설정이 가리키던 API 키가 삭제된 뒤 설정을 조회하면 모델도 비어 있는 것으로 돌려준다</summary>

- **전제**: `openai` 키와 `model`이 설정되어 있다가 `keys.delete`로 해당 키가 삭제되었다
- **행동**: `getSettings`를 실행한다
- **결과**:
  - `AI-SET-6.1` 반환값의 `keyId`와 `model`이 모두 `null`이다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>AI-SET-7</code></strong> 키가 비어 있는 상태로 모델만 지정하면 설정 변경을 거절한다</summary>

- **전제**: `ai.settings`의 `key_id`가 `null`인 상태와, `openai` 키가 설정된 상태가 각각 있다
- **행동**: `key_id`가 `null`일 때 `{ model: "gpt-4o" }`로, 키가 설정돼 있을 때 `{ keyId: null, model: "gpt-4o" }`로 각각 `updateSettings`를 실행한다
- **결과**:
  - `AI-SET-7.1` 두 호출 모두 `BAD_REQUEST` 오류를 던진다
  - `AI-SET-7.2` 두 경우 모두 `ai.settings` 행의 `key_id`와 `model`이 호출 전 그대로 유지된다

</details>

<details>
<summary><strong><code>AI-SET-8</code></strong> 존재하지 않는 키 ID는 설정할 수 없다</summary>

- **전제**: `api_keys`가 비어 있다
- **행동**: 존재하지 않는 `keyId`로 `updateSettings`를 실행한다
- **결과**:
  - `AI-SET-8.1` `BAD_REQUEST` 오류를 던진다
  - `AI-SET-8.2` `ai.settings` 행의 `key_id`가 `null` 그대로이다

</details>

<details>
<summary><strong><code>AI-SET-9</code></strong> 내장 AI 공급자 4종이 아닌 서비스의 키는 설정할 수 없다</summary>

- **전제**: `mail` 같은 비-AI 서비스의 키가 `api_keys`에 저장되어 있다
- **행동**: 해당 키의 `keyId`로 `updateSettings`를 실행한다
- **결과**:
  - `AI-SET-9.1` `BAD_REQUEST` 오류를 던진다
  - `AI-SET-9.2` `ai.settings` 행의 `key_id`가 `null` 그대로이다

</details>

<details>
<summary><strong><code>AI-SET-10</code></strong> 설정을 수정하는 동안 대상 키가 검증 직후 동시에 삭제되면 설정 변경을 거절한다</summary>

- **전제**: `openai` 키가 `api_keys`에 저장되어 있고 `ai.settings`는 비어 있으며, `updateSettings`가 해당 키를 검증한 뒤 `ai.settings`를 갱신하기 직전에 그 키가 삭제되어 PostgreSQL 외래 키 제약 오류(`23503`)가 발생하도록 데이터베이스가 준비되어 있다
- **행동**: 해당 키의 `keyId`로 `updateSettings`를 실행한다
- **결과**:
  - `AI-SET-10.1` `BAD_REQUEST` 오류를 던진다
  - `AI-SET-10.2` `ai.settings` 행의 `key_id`와 `model`이 `null` 그대로이다

</details>

---

## 2. 내장 공급자 연결 확인과 어댑터 (`providers`)

### 핵심 요구사항

<details>
<summary><strong><code>AI-PRV-1</code></strong> 내장 공급자 4종의 <code>keyServices</code>가 각 공급자 공식 경로와 인증 헤더로 키 연결을 확인한다</summary>

- **전제**: 원래 요청 대상 공식 HTTPS 주소와 헤더를 기록한 뒤 로컬 `node:http` 대역 서버로 전달하는 테스트 `fetch`가 준비되어 있고, 대역 서버는 4종 확인 경로 요청에 `200`으로 응답한다
- **행동**: 내장 4종(`openai`, `anthropic`, `google`, `openrouter`)의 `keyServices` `check` 함수를 각각 비밀값으로 실행한다
- **결과**:
  - `AI-PRV-1.1` 4종 모두 오류 없이 완료된다
  - `AI-PRV-1.2` 각 요청이 공급자별 공식 주소·경로(`openai`·`anthropic`·`google`은 `/models`, `openrouter`는 `/key`)와 인증 헤더(`Authorization: Bearer`, `x-api-key`·`anthropic-version`, `x-goog-api-key`)로 전송된다

</details>

<details>
<summary><strong><code>AI-PRV-5</code></strong> 내장 공급자 4종의 키 서비스에 화면에 보여 줄 공급자 이름이 들어 있다</summary>

- **전제**: 없음
- **행동**: `createAiKeyServices`를 실행한다
- **결과**:
  - `AI-PRV-5.1` `openai`·`anthropic`·`google`·`openrouter`의 `label`이 차례로 `OpenAI`·`Anthropic`·`Google`·`OpenRouter`이다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>AI-PRV-2</code></strong> 환경 변수에 다른 API 주소나 키가 설정돼 있어도 4종 어댑터가 공식 API 주소와 전달한 키로 요청한다</summary>

- **전제**: `OPENAI_BASE_URL`·`ANTHROPIC_BASE_URL`에 임의의 외부 주소가, `OPENAI_API_KEY`·`ANTHROPIC_API_KEY`·`GOOGLE_GENERATIVE_AI_API_KEY`·`OPENROUTER_API_KEY`에 다른 키가 설정되어 있고, 원래 요청 대상 주소와 헤더를 기록한 뒤 로컬 `node:http` 대역 서버로 연결하는 테스트 `fetch`가 준비되어 있다
- **행동**: 4종 공급자 각각에 대해 전달한 키로 모델 인스턴스를 만들어 `generateText`를 1회 실행한다
- **결과**:
  - `AI-PRV-2.1` 4종 모두 요청 대상 주소가 환경 변수 주소가 아닌 각 공급자의 공식 API 주소(`https://api.openai.com/v1`, `https://api.anthropic.com/v1`, `https://generativelanguage.googleapis.com/v1beta`, `https://openrouter.ai/api/v1`)로 시작한다
  - `AI-PRV-2.2` 4종 모두 인증 헤더에 환경 변수 키가 아닌 전달한 키 원문이 들어 있다

</details>

<details>
<summary><strong><code>AI-PRV-3</code></strong> 공급자가 오류 응답을 돌려주면 키 연결 확인이 실패하고 오류에 키 원문이 노출되지 않는다</summary>

- **전제**: 로컬 `node:http` 대역 서버가 `401` 응답 본문에 요청받은 비밀값을 그대로 되돌려주도록 준비되어 있다
- **행동**: 공급자의 `keyServices` `check` 함수를 비밀값으로 실행한다
- **결과**:
  - `AI-PRV-3.1` 오류를 던진다
  - `AI-PRV-3.2` 던져진 오류의 `message`, `details`, `cause` 어디에도 전달한 비밀값 원문이 들어 있지 않다

</details>

<details>
<summary><strong><code>AI-PRV-4</code></strong> 키 연결 확인 요청이 <code>3xx</code> 리다이렉트를 받으면 따라가지 않고 거절한다</summary>

- **전제**: 로컬 `node:http` 대역 서버가 확인 경로 요청에 다른 경로로 향하는 `302` 응답을 돌려주도록 준비되어 있다
- **행동**: 공급자의 `keyServices` `check` 함수를 비밀값으로 실행한다
- **결과**:
  - `AI-PRV-4.1` 오류를 던진다
  - `AI-PRV-4.2` 리다이렉트 대상 경로로 후속 요청이 전송되지 않는다

</details>

---

## 3. 모델 목록 조회 (`models.list`)

### 핵심 요구사항

<details>
<summary><strong><code>AI-MDL-1</code></strong> 저장된 키 ID로 해당 공급자 API에서 모델 목록을 매 호출마다 직접 조회한다</summary>

- **전제**: `monti`에 `openai`, `anthropic`, `google`, `openrouter` 4종 키가 저장되어 있고, 요청 주소·헤더를 기록한 뒤 로컬 `node:http` 대역 서버로 연결하는 테스트 `fetch`가 준비되어 있다. 대역 서버는 각 공급자 형식의 단일 페이지 모델 목록을 돌려주며 두 번째 호출에서는 바뀐 목록을 돌려준다
- **행동**: 4종 키 각각의 `keyId`로 `listModels`를 실행하고, 이어서 한 키에 대해 한 번 더 실행한다
- **결과**:
  - `AI-MDL-1.1` 각 공급자별 `AiModelInfo[]`(`id`, 있는 경우 `name`) 목록을 돌려준다(`google`의 `models/` 접두사는 제거된다)
  - `AI-MDL-1.2` 각 요청이 공급자별 공식 `GET` 경로(`/models`)와 `monti.withStoredKey`로 복호화된 해당 키의 인증 헤더(`Authorization: Bearer`, `x-api-key`·`anthropic-version`, `x-goog-api-key`)로 전송된다
  - `AI-MDL-1.3` 두 번째 호출이 이전 목록을 캐시하지 않고 대역 서버의 바뀐 모델 목록을 돌려준다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>AI-MDL-2</code></strong> 존재하지 않는 키 ID로는 모델 목록을 조회할 수 없다</summary>

- **전제**: `api_keys`가 비어 있다
- **행동**: 존재하지 않는 `keyId`로 `listModels`를 실행한다
- **결과**:
  - `AI-MDL-2.1` `NOT_FOUND` 오류를 던진다

</details>

<details>
<summary><strong><code>AI-MDL-3</code></strong> 내장 AI 공급자가 아닌 서비스의 키로는 모델 목록을 조회할 수 없다</summary>

- **전제**: `mail` 같은 비-AI 서비스의 키가 `api_keys`에 저장되어 있다
- **행동**: 해당 키의 `keyId`로 `listModels`를 실행한다
- **결과**:
  - `AI-MDL-3.1` `BAD_REQUEST` 오류를 던진다

</details>

<details>
<summary><strong><code>AI-MDL-4</code></strong> 모델 목록 조회 요청이 <code>3xx</code> 리다이렉트를 받으면 따라가지 않고 거절한다</summary>

- **전제**: `openai` 키가 저장되어 있고, 로컬 `node:http` 대역 서버가 모델 목록 경로에 다른 경로로 향하는 `302` 응답을 돌려준다
- **행동**: 해당 키의 `keyId`로 `listModels`를 실행한다
- **결과**:
  - `AI-MDL-4.1` 오류를 던진다
  - `AI-MDL-4.2` 리다이렉트 대상 경로로 후속 요청이 전송되지 않는다

</details>

<details>
<summary><strong><code>AI-MDL-5</code></strong> 공급자가 오류 응답을 돌려주면 모델 목록 조회가 실패하고 오류에 키 원문이 노출되지 않는다</summary>

- **전제**: `openai` 키가 저장되어 있고, 로컬 `node:http` 대역 서버가 `500` 응답 본문에 요청받은 비밀값을 그대로 되돌려준다
- **행동**: 해당 키의 `keyId`로 `listModels`를 실행한다
- **결과**:
  - `AI-MDL-5.1` 오류를 던진다
  - `AI-MDL-5.2` 던져진 오류의 `message`, `details`, `cause` 어디에도 저장된 키 원문이 들어 있지 않다

</details>

<details>
<summary><strong><code>AI-MDL-6</code></strong> <code>signal</code>이 취소되면 모델 목록 조회 요청을 중단한다</summary>

- **전제**: `openai` 키가 저장되어 있고, 이미 취소된 `AbortSignal`이 준비되어 있다
- **행동**: 해당 `keyId`와 취소된 `signal`로 `listModels`를 실행한다
- **결과**:
  - `AI-MDL-6.1` 취소 오류를 던지고 대역 서버로 요청이 완료되지 않는다

</details>
