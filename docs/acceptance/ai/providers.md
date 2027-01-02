# `providers/` · `settings` 인수 조건

[`docs/refactor/ai.md`](../../refactor/ai.md) 4.1절(설정과 공급자)과 5절(`db/settings.ts`, `providers/`)의 인수 조건이다.

| 대상 | 하는 일 | 주요 거절 |
|---|---|---|
| `settings.get` | 단일 `ai.settings` 행과 현재 키를 읽어 모델을 고를 때의 연결 대상과 비교한다(유효한 AI 키가 없으면 둘 다 `null`, 연결 대상이 다르면 모델만 `null`) | 없음 |
| `settings.update` | 트랜잭션 안에서 기본 키·모델을 저장·부분 수정한다(키를 비우거나 다른 키로 바꾸며 `model`을 생략하면 `model`도 `null`로 비움, 명시한 모델은 확인한 현재 연결 대상에 기록) | 결과 `keyId`가 `null`인 상태로 `model` 지정·없는 키·비-AI 서비스 키·수정 중 키 동시 삭제(`23503`) `BAD_REQUEST`, 선택적으로 전달한 `expectedKeyTarget` 불일치 `CONFLICT` |
| `keyServices` · 어댑터 | 내장 공급자 5종(`openai`, `anthropic`, `google`, `openrouter`, `openai-compatible`)의 표시 이름을 등록하고 키 연결을 확인하며 전달한 키로 모델을 생성한다. 앞의 4종은 공식 주소로, `openai-compatible`은 키와 함께 저장된 API 주소로 요청한다 | 환경 변수 URL·키 무시 검증, 공개 `https:` 주소가 아니거나 비공개 IP로 풀리는 API 주소 차단, 공급자 오류 응답 실패(키 원문 미노출), `3xx` 리다이렉트 차단, 제한 시간 안에 끝나지 않는 응답 실패 |
| `models.list` | `monti.withStoredKey`로 키 원문을 꺼내 해당 공급자 API에서 모델 목록을 매 호출마다 직접 조회한다(`signal` 취소 지원) | 없는 키 `NOT_FOUND`, 비-AI 서비스 키 `BAD_REQUEST`, `3xx` 리다이렉트·공급자 오류 실패(키 원문 미노출), 제한 시간 안에 끝나지 않는 응답 실패, `signal` 취소 중단 |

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
<summary><strong><code>AI-SET-9</code></strong> 내장 AI 공급자가 아닌 서비스의 키는 설정할 수 없다</summary>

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

<details>
<summary><strong><code>AI-SET-11</code></strong> 기본 AI 모델은 고를 때의 공급자와 API 주소에 속한다</summary>

- **전제**: 기본 AI 키·모델이 정해져 있고 주소가 있는 `openai-compatible` 키와 공식 공급자 키를 각각 사용한다
- **행동**: 같은 키의 이름·비밀값만 바꾸거나 같은 정규화 주소를 저장하고, 다른 공급자·다른 주소·비-AI 공급자로 바꾼 뒤 각각 조회한다. 모델을 새로 고르지 않은 채 정확히 원래 대상으로 되돌리거나 새 대상에서 모델을 명시적으로 다시 고른다
- **결과**:
  - `AI-SET-11.1` 이름·비밀값만 변경하거나 같은 정규화 주소를 저장하면 기본 키와 모델은 그대로다
  - `AI-SET-11.2` 다른 유효한 AI 공급자·주소로 바뀌면 `getSettings`는 동일한 키 ID와 `model: null`을, 없는 키·비-AI 공급자이면 `{ keyId: null, model: null }`을 돌려준다
  - `AI-SET-11.3` 같은 키의 모델을 생략한 수정은 이전 모델을 새 대상으로 옮기지 않는다. 그동안 새 모델을 고르지 않았다면 정확히 원래 대상으로 되돌아왔을 때 원래 모델을 돌려준다
  - `AI-SET-11.4` 새 연결 대상에서 모델을 명시적으로 고르면 그 모델이 새 대상에 속하며, 다시 이전 대상으로 바꾸어도 새 대상의 모델은 표시되지 않는다

</details>

<details>
<summary><strong><code>AI-SET-12</code></strong> 검토한 AI 키의 연결 대상이 바뀌면 낡은 모델 선택의 저장을 거절한다</summary>

- **전제**: 대상 공급자·주소를 확인한 키와 모델이 있으며 `expectedKeyTarget: { service, baseUrl }`이 준비되어 있다
- **행동**: 같은 대상의 값으로 수정하고, 키의 공급자 또는 주소를 바꾼 뒤 옛 확인값으로 수정한다. 확인값 없이 현재 대상의 모델을 명시하는 호출과, 대상 검증과 설정 저장 사이에 키의 연결 대상이 변경되는 경우도 실행한다
- **결과**:
  - `AI-SET-12.1` 현재 저장된 대상과 `expectedKeyTarget`이 같거나 확인값을 생략하고 현재 대상의 모델을 명시하면 기존 공개 응답 모양 `{ keyId, model }`로 성공한다
  - `AI-SET-12.2` 존재하는 키의 확인값이 현재 대상과 다르면(비-AI 공급자로 바뀐 경우 포함) `CONFLICT`이며 기존 설정은 변경되지 않고 오류에는 키 원문이나 비교한 대상 값이 들어 있지 않다
  - `AI-SET-12.3` 검증 뒤 저장 전에 대상이 바뀌어도 모델을 검증하지 않은 새 대상에 묶지 않는다. 충돌로 저장을 거절하거나 검증했던 대상에만 기록하여 현재 대상의 기본 모델은 비어 있다

</details>

---

## 2. 내장 공급자 연결 확인과 어댑터 (`providers`)

### 핵심 요구사항

<details>
<summary><strong><code>AI-PRV-1</code></strong> 공식 주소가 있는 공급자 4종의 <code>keyServices</code>가 각 공급자 공식 경로와 인증 헤더로 키 연결을 확인한다</summary>

- **전제**: 원래 요청 대상 공식 HTTPS 주소와 헤더를 기록한 뒤 로컬 `node:http` 대역 서버로 전달하는 테스트 `fetch`가 준비되어 있고, 대역 서버는 4종 확인 경로 요청에 `200`으로 응답한다
- **행동**: 공식 주소가 있는 4종(`openai`, `anthropic`, `google`, `openrouter`)의 `keyServices` `check` 함수를 각각 비밀값으로 실행한다
- **결과**:
  - `AI-PRV-1.1` 4종 모두 오류 없이 완료된다
  - `AI-PRV-1.2` 각 요청이 공급자별 공식 주소·경로(`openai`·`anthropic`·`google`은 `/models`, `openrouter`는 `/key`)와 인증 헤더(`Authorization: Bearer`, `x-api-key`·`anthropic-version`, `x-goog-api-key`)로 전송된다

</details>

<details>
<summary><strong><code>AI-PRV-5</code></strong> 내장 공급자 5종의 키 서비스에 화면에 보여 줄 공급자 이름이 들어 있다</summary>

- **전제**: 없음
- **행동**: `createAiKeyServices`를 실행한다
- **결과**:
  - `AI-PRV-5.1` `openai`·`anthropic`·`google`·`openrouter`·`openai-compatible`의 `label`이 차례로 `OpenAI`·`Anthropic`·`Google`·`OpenRouter`·`OpenAI 호환`이다

</details>

<details>
<summary><strong><code>AI-PRV-12</code></strong> OpenAI 호환 키는 함께 저장한 API 주소로 연결을 확인하고 Chat Completions로 답변을 받는다</summary>

- **전제**: API 주소의 이름이 공개 IP로 풀리고, 요청 주소와 헤더를 기록한 뒤 로컬 대역 서버로 전달하는 테스트 `fetch`가 준비되어 있다
- **행동**: `openai-compatible`의 `check`를 비밀값과 API 주소로 실행하고, 같은 값으로 만든 모델로 `generateText`를 실행한다
- **결과**:
  - `AI-PRV-12.1` 연결 확인이 `GET <API 주소>/models`를 `Authorization: Bearer <비밀값>`으로 보내고 오류 없이 끝난다
  - `AI-PRV-12.2` 모델이 `POST <API 주소>/chat/completions`를 같은 인증 헤더로 보내고 답변을 받는다

</details>

<details>
<summary><strong><code>AI-PRV-11</code></strong> OpenAI 호환 API의 답변을 도착하는 대로 받고 취소하면 연결을 끊는다</summary>

- **전제**: 대역 HTTPS 서버가 답변의 첫 조각만 보내고 응답을 열어 둔다
- **행동**: `openai-compatible` 모델로 `streamText`를 실행해 첫 조각을 받은 뒤 취소한다
- **결과**:
  - `AI-PRV-11.1` 응답이 끝나기 전에 첫 조각을 받고, 서버가 보낸 프롬프트를 받았다
  - `AI-PRV-11.2` 서버 쪽 연결이 응답을 마치기 전에 끊긴다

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
- **행동**: 공식 주소가 있는 4종의 `keyServices` `check` 함수를 각각 비밀값으로 실행한다
- **결과**:
  - `AI-PRV-3.1` 오류를 던진다
  - `AI-PRV-3.2` 던져진 오류의 `message`, `details`, `cause` 어디에도 전달한 비밀값 원문이 들어 있지 않다

</details>

<details>
<summary><strong><code>AI-PRV-4</code></strong> 키 연결 확인 요청이 <code>3xx</code> 리다이렉트를 받으면 따라가지 않고 거절한다</summary>

- **전제**: 로컬 `node:http` 대역 서버가 확인 경로 요청에 다른 경로로 향하는 `302` 응답을 돌려주도록 준비되어 있다
- **행동**: 공식 주소가 있는 4종의 `keyServices` `check` 함수를 각각 비밀값으로 실행한다
- **결과**:
  - `AI-PRV-4.1` 오류를 던진다
  - `AI-PRV-4.2` 리다이렉트 대상 경로로 후속 요청이 전송되지 않는다

</details>

<details>
<summary><strong><code>AI-PRV-7</code></strong> OpenAI 호환 키에 쓸 수 있는 공개 https 주소가 없으면 요청하지 않고 거절한다</summary>

- **전제**: API 주소가 없거나, `https:`가 아니거나, 자격 증명·쿼리·해시가 있거나, 포트가 `0`이거나, 정리한 주소가 2,048자를 넘거나, 비공개 IP(IPv4를 품은 IPv6 포함)이다
- **행동**: 그 API 주소로 `openai-compatible`의 `check`와 `createModel`을 각각 실행한다
- **결과**:
  - `AI-PRV-7.1` 두 호출 모두 `BAD_REQUEST` 오류를 던진다
  - `AI-PRV-7.2` 요청이 하나도 전송되지 않는다

</details>

<details>
<summary><strong><code>AI-PRV-8</code></strong> API 주소의 이름이 가리키는 IP 중 하나라도 공개 IP가 아니면 요청하지 않고 거절한다</summary>

- **전제**: API 주소의 이름이 루프백·사설망·CGNAT·메타데이터 IP로 풀리거나, 공개 IP와 비공개 IP로 함께 풀리거나, Node에서 연결 주소로 해석할 수 없는 scope 포함 IPv6(예: `2606:4700:abcd:abcd:abcd:abcd:12.12.12.12%scope0` 또는 `2606:4700:abcd:abcd:abcd:abcd:123.123.123.123%scope0`)로 풀리거나, 아무 IP로도 풀리지 않는다
- **행동**: 그 API 주소로 `openai-compatible`의 `check`를 실행한다
- **결과**:
  - `AI-PRV-8.1` 오류를 던진다
  - `AI-PRV-8.2` 요청이 하나도 전송되지 않는다

</details>

<details>
<summary><strong><code>AI-PRV-9</code></strong> 검증한 IP로만 연결하고 원래 호스트 이름으로 인증서를 확인한다</summary>

- **전제**: API 주소의 이름이 첫 조회에서는 공개 IP로, 다음 조회에서는 `127.0.0.1`로 풀리고, 그 호스트 이름의 인증서를 쓰는 대역 HTTPS 서버가 있다. 공개 IP에는 IPv4, IPv4를 포함한 45자 IPv6(`2606:4700:abcd:abcd:abcd:abcd:123.123.123.123`), Node가 연결 주소로 해석할 수 있는 scope 포함 IPv6(`2606:4700:abcd:abcd:abcd:abcd:1.12.12.12%scope0`, 원문은 45자 초과)도 포함한다
- **행동**: 각 공개 IP에 대해 서버의 인증서를 믿지 않는 상태와 믿는 상태에서 `openai-compatible`의 `check`를 한 번씩 실행한다
- **결과**:
  - `AI-PRV-9.1` 인증서를 믿지 않으면 오류를 던진다
  - `AI-PRV-9.2` 인증서를 믿지 않으면 서버에 HTTP 요청이 도착하지 않는다
  - `AI-PRV-9.3` 인증서를 믿으면 이름을 한 번만 조회해 통과하고, 요청의 `Host`가 원래 호스트 이름이다
  - `AI-PRV-9.4` 각 경우 두 번 모두 DNS가 돌려준 검증된 공개 IP 원문(있는 scope 포함)의 443 포트로 연결하고 SNI가 원래 호스트 이름이다

</details>

<details>
<summary><strong><code>AI-PRV-10</code></strong> OpenAI 호환 API가 리다이렉트나 오류로 답하면 키와 응답 본문을 드러내지 않고 실패한다</summary>

- **전제**: 대역 HTTPS 서버가 한 비밀값에는 다른 경로로 향하는 `302`로, 다른 두 비밀값에는 그 비밀값을 오류 본문에 담아 `401`과 `200`으로 답한다
- **행동**: 세 비밀값으로 `openai-compatible`의 `check`를 각각 실행한다
- **결과**:
  - `AI-PRV-10.1` 세 번 모두 오류를 던진다
  - `AI-PRV-10.2` 리다이렉트 대상 경로로 후속 요청이 전송되지 않는다
  - `AI-PRV-10.3` `401`과 `200`으로 실패한 오류의 `message`, `details`, `cause` 어디에도 비밀값과 응답 본문이 들어 있지 않다

</details>

<details>
<summary><strong><code>AI-PRV-13</code></strong> 공급자가 응답을 끝내지 않으면 연결 확인과 모델 목록 조회를 제한 시간 뒤에 그만둔다</summary>

- **전제**: 대역 HTTPS 서버가 한 비밀값에는 아무 응답도 보내지 않고, 다른 비밀값에는 `200`과 본문의 앞부분만 보낸 뒤 응답을 열어 둔다
- **행동**: 두 비밀값으로 짧은 제한 시간을 준 `openai-compatible`의 `check`와 `listModels`를 각각 실행한다
- **결과**:
  - `AI-PRV-13.1` 네 번 모두 제한 시간 안에 답하지 않았다는 오류를 던진다
  - `AI-PRV-13.2` 네 번 모두 서버 쪽 연결이 응답을 마치기 전에 끊긴다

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

<details>
<summary><strong><code>AI-MDL-7</code></strong> OpenAI 호환 키는 저장된 API 주소에서 모델 목록을 조회하고 답변을 받는다</summary>

- **전제**: `openai-compatible` 키가 API 주소와 함께 저장되어 있고, 대역 서버가 이름이 있는 모델과 없는 모델을 섞어 돌려준다
- **행동**: 그 키의 `keyId`로 `listModels`를 실행하고, `storedModel`로 만든 모델로 `generateText`를 실행한다
- **결과**:
  - `AI-MDL-7.1` 모델의 `id`를 모두 돌려주고 `name`은 이름이 있는 모델에만 들어 있다
  - `AI-MDL-7.2` 모델 조회는 `<저장된 주소>/models`로, 답변 요청은 `<저장된 주소>/chat/completions`로 저장된 키의 `Authorization: Bearer` 헤더와 함께 전송된다

</details>

<details>
<summary><strong><code>AI-MDL-8</code></strong> 기본 모델을 만들기 직전에 키 연결 대상이 달라져도 이전 모델로 요청하지 않는다</summary>

- **전제**: 실제 DB의 저장 키와 기본 모델에 고를 때의 공급자·주소가 기록되어 있고, `withStoredKey`가 실제 키를 읽기 직전에 그 키의 공급자 또는 주소를 변경할 수 있다. 공급자 요청은 로컬 대역으로 기록한다
- **행동**: 기본 모델의 연결 대상 확인 뒤 `withStoredKey`가 키를 읽기 직전에 공급자와 주소를 각각 변경하여 모델 생성을 시도한다
- **결과**:
  - `AI-MDL-8.1` 두 경우 모두 기본 모델 생성이 `BAD_REQUEST`로 거절된다
  - `AI-MDL-8.2` 대역 서버에는 새 공급자나 주소로 이전 모델을 쓰는 요청이 전송되지 않는다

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

- **전제**: `openai` 키가 저장되어 있고, 로컬 `node:http` 대역 서버가 요청받은 비밀값을 담은 오류 본문을 `500`으로 한 번, `200`으로 한 번 돌려준다
- **행동**: 해당 키의 `keyId`로 `listModels`를 두 번 실행한다
- **결과**:
  - `AI-MDL-5.1` 두 번 모두 오류를 던진다
  - `AI-MDL-5.2` 던져진 오류의 `message`, `details`, `cause` 어디에도 저장된 키 원문이 들어 있지 않다

</details>

<details>
<summary><strong><code>AI-MDL-6</code></strong> <code>signal</code>이 취소되면 모델 목록 조회 요청을 중단한다</summary>

- **전제**: `openai` 키가 저장되어 있고, 이미 취소된 `AbortSignal`이 준비되어 있다
- **행동**: 해당 `keyId`와 취소된 `signal`로 `listModels`를 실행한다
- **결과**:
  - `AI-MDL-6.1` 취소 오류를 던지고 대역 서버로 요청이 완료되지 않는다

</details>
