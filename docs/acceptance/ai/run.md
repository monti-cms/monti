# `run/` · `index.ts` 인수 조건

[`docs/refactor/ai.md`](../../refactor/ai.md) 2절(공개 API·조립), 4.2절(스트리밍 실행·도구 승인), 6절(`db/conversations.ts`, `run/`, `index.ts`)의 인수 조건이다.

| 대상 | 하는 일 | 주요 거절 |
|---|---|---|
| `ai` · `startAi` | `ai(options?)` 플러그인(`migrations`, `keyServices`, `exclude`)을 등록하고 `startAi({ db, monti })`로 시작 시 등록 여부와 `exclude`를 검증한다 | `ai()` 미등록·`exclude` 오타 `BAD_REQUEST` |
| `conversations.*` | 대화를 생성·목록 조회(최근 갱신순)·상세 조회(`UIMessage[]`)·삭제한다 | 없는·잘못된 ID `NOT_FOUND`, 실행 중 삭제 `CONFLICT` |
| `run` | 저장형 대화(`conversationId`, `read` 즉시 실행, `write`·`effect` 승인 일시정지/선저장 재개, 미응답 자동 거절, 발행·취소 승인 당시의 입력 유지와 낡거나 누락된 버전의 실행 오류 처리, 선택 `keyId`·`model`)와 임시 대화(`messages`, 무저장·서버 CMS 도구 없음)를 표준 `UIMessageChunk` 스트림으로 실행한다 | 없는 대화·없는 `keyId` `NOT_FOUND`, 키·모델 미설정·단독 지정·비-AI 키·없는/중복/누락/빈 `approvals` `BAD_REQUEST`, 이미 응답된 `approvalId`·동시 실행·실행 중 삭제 `CONFLICT`, 스트림·로그 비-`MontiError` 오류 마스킹 |

---

## 1. 플러그인과 시작 (`ai`, `startAi`)

### 핵심 요구사항

<details>
<summary><strong><code>AI-INI-1</code></strong> <code>ai()</code> 플러그인을 등록한 엔진에서 <code>startAi</code>로 AI 엔진을 시작한다</summary>

- **전제**: `plugins: [ai()]`로 `startMonti`를 만들고 코어와 `ai` 마이그레이션을 적용했으며, 로컬 `node:http` 대역 서버가 내장 4종 확인 경로에 `200`으로 응답한다
- **행동**: `await startAi({ db, monti })`를 실행하고, 이어서 4종 서비스에 대해 `monti.keys.check({ service, secret })`를 실행한다
- **결과**:
  - `AI-INI-1.1` `settings`, `models`, `conversations`, `run`을 가진 `MontiAi` 인스턴스를 돌려준다
  - `AI-INI-1.2` `monti.keys.check`가 내장 AI 공급자 4종(`openai`, `anthropic`, `google`, `openrouter`) 모두 `{ ok: true }`를 돌려준다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>AI-INI-2</code></strong> <code>ai()</code> 플러그인이 등록되지 않은 엔진에서는 시작할 수 없다</summary>

- **전제**: `plugins`에 `ai()`를 넣지 않고 `startMonti`를 만들었다
- **행동**: `await startAi({ db, monti })`를 실행한다
- **결과**:
  - `AI-INI-2.1` `BAD_REQUEST` 오류를 던진다

</details>

<details>
<summary><strong><code>AI-INI-3</code></strong> <code>ai({ exclude })</code>에 명세에 없는 작업 이름이 있으면 시작 시 거절한다</summary>

- **전제**: `plugins: [ai({ exclude: ["entries.nonexistent"] })]`로 `startMonti`를 만들었다
- **행동**: `await startAi({ db, monti })`를 실행한다
- **결과**:
  - `AI-INI-3.1` `BAD_REQUEST` 오류를 던진다

</details>

---

## 2. 대화 관리 (`conversations`)

### 핵심 요구사항

<details>
<summary><strong><code>AI-CNV-1</code></strong> 제목 없이 만들면 빈 제목으로, 제목을 주면 그 제목으로 대화를 만든다</summary>

- **전제**: `startAi`로 시작한 `ai`가 있고 `ai.conversations`가 비어 있다
- **행동**: `conversations.create()`와 `conversations.create({ title: "둘째 대화" })`를 실행한다
- **결과**:
  - `AI-CNV-1.1` 첫 대화의 `title`은 `""`이고 둘째 대화의 `title`은 `"둘째 대화"`이다
  - `AI-CNV-1.2` 두 대화 모두 `id`, `createdAt`, `updatedAt`을 가진다

</details>

<details>
<summary><strong><code>AI-CNV-2</code></strong> 대화 목록은 가장 최근에 갱신된 대화부터 돌려준다</summary>

- **전제**: 먼저 만든 첫 대화와 나중에 만든 둘째 대화가 있고, 기본 키·모델이 설정되어 있다
- **행동**: 더 오래된 첫 대화에서 `ai.run({ conversationId: 첫 대화, message: "안녕" })` 스트림을 끝까지 읽은 뒤 `conversations.list()`를 실행한다
- **결과**:
  - `AI-CNV-2.1` `conversations.list()`의 첫 번째 항목이 첫 대화이고 두 번째 항목이 둘째 대화이다
  - `AI-CNV-2.2` 첫 대화의 `updatedAt`이 둘째 대화의 `updatedAt`보다 크거나 같다

</details>

<details>
<summary><strong><code>AI-CNV-3</code></strong> 대화를 삭제하면 그 대화와 메시지가 함께 지워진다</summary>

- **전제**: 대화가 하나 있고 그 대화에 메시지가 저장되어 있다
- **행동**: `conversations.delete({ id })`를 실행한다
- **결과**:
  - `AI-CNV-3.1` `conversations.list()`에 해당 대화가 없다
  - `AI-CNV-3.2` `ai.messages`에 해당 대화의 행이 남아 있지 않다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>AI-CNV-4</code></strong> 존재하지 않거나 형식이 잘못된 ID로는 대화를 조회할 수 없다</summary>

- **전제**: `ai.conversations`가 비어 있다
- **행동**: 존재하지 않는 UUID와 UUID 형식이 아닌 문자열로 각각 `conversations.get`을 실행한다
- **결과**:
  - `AI-CNV-4.1` 두 호출 모두 `NOT_FOUND` 오류를 던진다

</details>

<details>
<summary><strong><code>AI-CNV-5</code></strong> 존재하지 않거나 형식이 잘못된 ID로는 대화를 삭제할 수 없다</summary>

- **전제**: `ai.conversations`가 비어 있다
- **행동**: 존재하지 않는 UUID와 UUID 형식이 아닌 문자열로 각각 `conversations.delete`를 실행한다
- **결과**:
  - `AI-CNV-5.1` 두 호출 모두 `NOT_FOUND` 오류를 던진다

</details>

---

## 3. 대화 실행과 도구 승인 (`run`)

### 핵심 요구사항

<details>
<summary><strong><code>AI-RUN-1</code></strong> 저장형 대화에서 <code>read</code> 도구를 즉시 실행해 답변을 스트리밍하고 대화를 저장·복원한다</summary>

- **전제**: `ai({ exclude: ["trash.delete"] })`로 시작한 `ai`에 기본 키·모델과 대화가 하나 있고, 로컬 `node:http` 대역 서버가 첫 단계에서 `read` 도구 호출을 내보낸 뒤 두 번째 단계에서 최종 텍스트를 스트리밍한다
- **행동**: `ai.run({ conversationId, message: "글 목록 보여줘" })`의 스트림을 끝까지 읽은 뒤 `conversations.get({ id: conversationId })`를 실행한다
- **결과**:
  - `AI-RUN-1.1` 대역 서버로 전달된 도구 목록에 `trash_delete`와 `sensitive: true` 작업이 빠져 있다
  - `AI-RUN-1.2` 스트림에 도구 실행 결과와 최종 텍스트 청크가 순서대로 포함된다
  - `AI-RUN-1.3` `conversations.get`이 `user`와 `assistant` `UIMessage` 2건을 순서대로 돌려주고, `assistant` 메시지에 `read` 도구 출력과 최종 텍스트 파트가 들어 있다

</details>

<details>
<summary><strong><code>AI-RUN-2</code></strong> <code>write</code>·<code>effect</code> 도구는 즉시 실행하지 않고 승인 요청으로 일시정지해 저장한다</summary>

- **전제**: `write` 작업과 `effect` 작업을 가진 `monti`에 기본 키·모델과 대화가 하나 있고, 로컬 `node:http` 대역 서버가 한 턴에 `write` 도구 호출과 `effect` 도구 호출을 반환한다
- **행동**: `ai.run({ conversationId, message: "글 만들고 알림 보내줘" })`의 스트림을 끝까지 읽는다
- **결과**:
  - `AI-RUN-2.1` 스트림에 두 도구에 대한 `tool-approval-request` 청크가 포함된다
  - `AI-RUN-2.2` `write` 작업과 `effect` 작업 모두 코어에 실제로 실행되지 않는다
  - `AI-RUN-2.3` `conversations.get`으로 조회한 `assistant` 메시지의 두 도구 파트 상태가 모두 `approval-requested`이다

</details>

<details>
<summary><strong><code>AI-RUN-3</code></strong> 승인을 보내면 도구를 순서대로 실행해 대화를 이어가고 같은 메시지 행을 갱신한다</summary>

- **전제**: 한 턴에 `write` 도구 호출 두 건이 `approval-requested` 상태로 저장된 대화가 있고, 로컬 `node:http` 대역 서버가 도구 결과를 받아 마무리 텍스트를 스트리밍한다
- **행동**: 두 `approvalId` 모두 `{ approved: true }`로 `ai.run({ conversationId, approvals })`의 스트림을 끝까지 읽는다
- **결과**:
  - `AI-RUN-3.1` 두 도구가 동시에 겹치지 않고 요청 순서대로 실행되어 코어에 반영된다
  - `AI-RUN-3.2` `conversations.get`으로 조회한 `assistant` 메시지의 `id`와 행 수가 승인 전과 같고, 두 도구 결과가 `output-available` 상태와 마무리 텍스트로 갱신되어 있다

</details>

<details>
<summary><strong><code>AI-RUN-4</code></strong> 거절을 보내면 도구를 실행하지 않고 거절 상태로 대화를 이어간다</summary>

- **전제**: `write` 도구 호출이 `approval-requested` 상태로 저장된 대화가 있고, 로컬 `node:http` 대역 서버가 거절 결과를 받아 마무리 텍스트를 스트리밍한다
- **행동**: `{ approvalId, approved: false, reason: "취소" }`로 `ai.run({ conversationId, approvals })`의 스트림을 끝까지 읽는다
- **결과**:
  - `AI-RUN-4.1` 해당 `write` 작업이 코어에 실행되지 않는다
  - `AI-RUN-4.2` `conversations.get`으로 조회한 `assistant` 메시지의 도구 파트 상태가 `output-denied`이고 마무리 텍스트가 이어진다

</details>

<details>
<summary><strong><code>AI-RUN-5</code></strong> 대기 중이거나 중단된 승인 요청이 남은 대화에 새 메시지를 보내면 이전 요청을 마무리한 뒤 이어서 실행한다</summary>

- **전제**: `approval-requested` 상태의 `write` 도구가 남은 대화와, 승인이 저장된 뒤 결과 없이 중단된(`approval-responded`) `write` 도구가 남은 대화가 각각 있다
- **행동**: 두 대화 각각에 `ai.run({ conversationId, message: "그냥 다른 질문할게" })`의 스트림을 끝까지 읽는다
- **결과**:
  - `AI-RUN-5.1` 두 대화 모두 이전 `write` 작업이 코어에 실행되지 않는다
  - `AI-RUN-5.2` `approval-requested`였던 파트는 `output-denied`로, 결과 없이 중단됐던 `approval-responded` 파트는 `output-error`로 확정된 뒤 각 대화에 새 `user`·`assistant` 메시지가 이어진다

</details>

<details>
<summary><strong><code>AI-RUN-6</code></strong> 호출 시 <code>keyId</code>와 <code>model</code>을 함께 넘기면 기본 설정을 바꾸지 않고 그 모델로 실행한다</summary>

- **전제**: `openai` 키·모델이 기본 설정되어 있고, 별도의 `anthropic` 키가 `api_keys`에 저장되어 있으며 대화가 하나 있다
- **행동**: `anthropic` 키의 `keyId`와 `model`을 함께 넣어 `ai.run({ conversationId, message: "안녕", keyId, model })`의 스트림을 끝까지 읽는다
- **결과**:
  - `AI-RUN-6.1` 대역 서버에 `anthropic` 공식 주소·인증 헤더와 지정한 모델로 요청이 전송된다
  - `AI-RUN-6.2` `settings.get()`의 기본 `keyId`와 `model`은 원래 `openai` 설정 그대로이다

</details>

<details>
<summary><strong><code>AI-RUN-7</code></strong> <code>conversationId</code> 없이 <code>messages</code>만 넘기면 DB 저장과 서버 CMS 도구 없이 스트리밍한다</summary>

- **전제**: 기본 키·모델이 설정되어 있고 `ai.conversations`와 `ai.messages`가 비어 있다
- **행동**: `ai.run({ messages })`의 스트림을 끝까지 읽는다
- **결과**:
  - `AI-RUN-7.1` 스트림으로 텍스트 응답 청크가 전달된다
  - `AI-RUN-7.2` 대역 서버로 전송된 요청에 도구가 포함되어 있지 않다
  - `AI-RUN-7.3` `ai.conversations`와 `ai.messages`가 비어 있다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>AI-RUN-8</code></strong> 존재하지 않거나 형식이 잘못된 대화 ID로는 실행할 수 없다</summary>

- **전제**: 기본 키·모델이 설정되어 있고 `ai.conversations`가 비어 있다
- **행동**: 존재하지 않는 UUID와 UUID 형식이 아닌 문자열로 각각 `ai.run({ conversationId, message: "안녕" })`을 실행한다
- **결과**:
  - `AI-RUN-8.1` 두 호출 모두 `NOT_FOUND` 오류를 던진다

</details>

<details>
<summary><strong><code>AI-RUN-25</code></strong> 기본 모델의 연결 대상이 바뀌면 실행 전에 다시 모델을 선택하게 한다</summary>

- **전제**: 실제 DB에 기본 키·모델이 있고 그 키의 공급자 또는 저장 API 주소가 고를 때와 달라졌다. 응답을 기록하는 로컬 LLM 대역이 준비되어 있다
- **행동**: `keyId`와 `model`을 생략하여 저장형 및 임시 대화를 실행한다
- **결과**:
  - `AI-RUN-25.1` 두 실행 모두 기본 모델이 설정되지 않은 `BAD_REQUEST`로 거절된다
  - `AI-RUN-25.2` 이전 모델로 공급자 요청을 보내지 않으며 새 사용자·응답 메시지를 저장하지 않는다

</details>

<details>
<summary><strong><code>AI-RUN-9</code></strong> 기본 키·모델이 비어 있으면 실행을 거절한다</summary>

- **전제**: `ai.settings`의 `key_id` 또는 `model`이 `null`이고 대화가 하나 있다
- **행동**: `ai.run({ conversationId, message: "안녕" })`을 실행한다
- **결과**:
  - `AI-RUN-9.1` `BAD_REQUEST` 오류를 던진다

</details>

<details>
<summary><strong><code>AI-RUN-10</code></strong> 호출 시 <code>keyId</code>·<code>model</code>을 하나만 넘기거나 잘못된 키를 지정하면 거절한다</summary>

- **전제**: 기본 키·모델이 설정된 대화와 `mail` 같은 비-AI 서비스 키가 `api_keys`에 저장되어 있다
- **행동**: `keyId`만 지정, `model`만 지정, 없는 `keyId`와 `model` 지정, 비-AI `keyId`와 `model` 지정으로 각각 `ai.run`을 실행한다
- **결과**:
  - `AI-RUN-10.1` `keyId` 단독 지정, `model` 단독 지정, 비-AI 키 지정 호출은 모두 `BAD_REQUEST` 오류를 던진다
  - `AI-RUN-10.2` 없는 `keyId` 지정 호출은 `NOT_FOUND` 오류를 던진다

</details>

<details>
<summary><strong><code>AI-RUN-11</code></strong> 없는·중복·누락된 <code>approvalId</code>나 빈 <code>approvals</code>로는 승인을 처리할 수 없다</summary>

- **전제**: `write` 도구 호출 두 건이 `approval-requested` 상태로 저장된 대화와 대기 중인 승인이 없는 대화가 있다
- **행동**: 없는 `approvalId`, 같은 `approvalId` 중복, 두 건 중 하나만 담은 `approvals`, 그리고 대기 건이 있거나 없는 대화에 빈 `approvals: []`로 각각 `ai.run({ conversationId, approvals })`을 실행한다
- **결과**:
  - `AI-RUN-11.1` 모든 호출이 `BAD_REQUEST` 오류를 던진다
  - `AI-RUN-11.2` 대기 중인 두 도구가 실행되지 않고 `approval-requested` 상태 그대로 유지된다

</details>

<details>
<summary><strong><code>AI-RUN-12</code></strong> 한 번 승인한 도구는 실행 전에 승인 상태가 저장되어 다시 실행할 수 없다</summary>

- **전제**: 진입 시점에 별도 DB 조회로 자신의 승인 상태를 기록하고 실행 횟수를 센 뒤 실패하는 `write` 도구 호출이 `approval-requested` 상태로 저장된 대화가 있다
- **행동**: `{ approvalId, approved: true }`로 `ai.run`의 스트림을 끝까지 읽은 뒤, 같은 `approvalId`로 `ai.run({ conversationId, approvals })`을 한 번 더 호출한다
- **결과**:
  - `AI-RUN-12.1` 도구 진입 시점에 DB의 `ai.messages`에 이미 `approval-responded` 상태가 저장되어 있다
  - `AI-RUN-12.2` 두 번째 호출이 `CONFLICT` 오류를 던진다
  - `AI-RUN-12.3` 해당 `write` 도구는 총 1회만 실행되었다

</details>

<details>
<summary><strong><code>AI-RUN-13</code></strong> 실행 중인 대화는 동시에 실행하거나 삭제할 수 없고, 완료·오류·취소 뒤에는 잠금이 풀린다</summary>

- **전제**: 기본 키·모델과 대화가 하나 있고, 로컬 `node:http` 대역 서버가 스트림 응답을 보류했다가 재개하거나 오류를 낼 수 있도록 준비되어 있다
- **행동**: 스트림이 열려 있는 동안 같은 `conversationId`로 두 번째 `ai.run`과 `conversations.delete`를 호출해 거절을 확인한 뒤, 정상 완료·공급자 오류·`AbortSignal` 취소·스트림 `reader.cancel()` 네 종료 경로 각각 뒤에 같은 대화에서 새 작업을 실행한다
- **결과**:
  - `AI-RUN-13.1` 실행 중의 두 번째 `ai.run`과 `conversations.delete` 모두 `CONFLICT` 오류를 던진다
  - `AI-RUN-13.2` 네 종료 경로(정상 완료·오류·`AbortSignal`·`reader.cancel()`) 뒤에는 모두 잠금이 풀려 후속 `ai.run` 또는 `conversations.delete`가 성공하고, 취소 경로에서는 기저 모델 스트림도 중단된다

</details>

<details>
<summary><strong><code>AI-RUN-14</code></strong> 스트림 오류 시 <code>MontiError</code> 메시지만 전달하고 내부·공급자 오류와 키 원문은 가린다</summary>

- **전제**: 기본 키·모델과 대화가 하나 있고, 로컬 `node:http` 대역 서버가 저장된 키 원문을 포함한 `500` 오류를 돌려주는 경우와 `read` 도구가 `MontiError`를 던지는 경우가 각각 준비되어 있다
- **행동**: 두 경우 각각 `ai.run({ conversationId, message: "실행" })`의 스트림을 끝까지 읽는다
- **결과**:
  - `AI-RUN-14.1` 공급자 오류 시 스트림의 `error` 청크와 콘솔 오류 출력 어디에도 저장된 키 원문과 공급자 원본 본문이 들어 있지 않다
  - `AI-RUN-14.2` `read` 도구가 `MontiError`를 던진 경우 스트림의 `tool-output-error` 청크 `errorText`에 해당 `MontiError`의 메시지가 전달된다

</details>

<details>
<summary><strong><code>AI-RUN-15</code></strong> 저장형 AI 엔진은 기존 글을 직접 수정하는 도구 대신 승인형 폴더 이동 도구를 노출한다</summary>

- **전제**: `ai()`를 등록해 시작한 실제 `monti`에 기본 키·모델과 저장형 대화가 있고 로컬 LLM 대역이 모델 요청을 기록한다
- **행동**: 새 메시지로 `ai.run`을 실행하고 모델에 전달된 도구 목록을 조회한다
- **결과**:
  - `AI-RUN-15.1` 모델 도구 목록에 `entries_update`가 없다
  - `AI-RUN-15.2` `entries_move`의 필수 입력은 `ids`, `folder_id`뿐이며 두 키만 노출된다
  - `AI-RUN-15.3` `entries_move`의 설명에 `folder_id: null`이 루트 이동이라는 뜻이 포함된다

</details>

<details>
<summary><strong><code>AI-RUN-16</code></strong> 글 수정 작업이나 글 리소스 전체를 제외하면 분리한 폴더 이동 도구도 모델에 노출하지 않는다</summary>

- **전제**: `ai({ exclude: ["entries.update"] })` 또는 `ai({ exclude: ["entries.*"] })`를 각각 등록한 실제 `monti`를 시작하고 로컬 LLM 대역이 모델 요청을 기록한다
- **행동**: 각 저장형 대화에서 새 메시지로 `ai.run`을 실행한다
- **결과**:
  - `AI-RUN-16.1` `entries.update`를 제외한 모델 도구 목록에는 `entries_update`와 `entries_move`가 없고 `entries_get`은 남아 있다
  - `AI-RUN-16.2` `entries.*`를 제외한 모델 도구 목록에는 `entries_`로 시작하는 도구가 하나도 없다

</details>

<details>
<summary><strong><code>AI-RUN-19</code></strong> 승인한 글 이동은 지정한 글의 폴더만 변경한다</summary>

- **전제**: 실제 Core에 제목·필드·본문과 작업본·발행본이 있는 활성 글 두 개와 같은 컬렉션의 활성 폴더가 있고, `entries_move` 호출이 `approval-requested`인 저장형 대화에서 승인 전 실제 글들의 상태를 기록했다
- **행동**: `{ ids, folder_id }`로 지정 폴더 이동과 이후 `{ ids, folder_id: null }`로 루트 이동을 요청하고 각각 저장된 `approvalId`를 승인한다
- **결과**:
  - `AI-RUN-19.1` 각 승인 시 Core `entries.update`에 해당 승인 요청의 `ids`, `folder_id`가 그대로 전달된다
  - `AI-RUN-19.2` 두 도구 파트 모두 `output-available` 상태로 완료된다
  - `AI-RUN-19.3` 지정 폴더 이동 후 두 글의 `folder_id`가 그 폴더이며 루트 이동 후 둘 다 `null`이다
  - `AI-RUN-19.4` 각 이동 전후 두 글의 슬러그·필드·본문과 작업본·발행본 조회 값(폴더 제외)은 그대로이다

</details>

<details>
<summary><strong><code>AI-RUN-20</code></strong> 폴더 이동 도구는 Core의 이동 입력 명세를 사용하고 잘못된 입력이나 이동 불가 대상을 전체 거절한다</summary>

- **전제**: 실제 Core에 활성 글 두 개와 동일 컬렉션의 활성 폴더가 있다. `startAi`가 사용하는 `entries_move` 도구의 JSON Schema와 각 글의 기존 상태를 기록한다
- **행동**: 폴더 이동 도구의 스키마를 Core `entries.update`의 다건 이동 분기와 대조한다. 모델이 이동 입력에 `id`·`fields`·`slug`·`body` 등 직접 수정 키를 섞은 호출, 필수 키가 누락된 호출, `ids`에 실제 활성 글과 존재하지 않는 글 ID를 함께 넣은 호출을 반환하게 하고 각각 승인한다
- **결과**:
  - `AI-RUN-20.1` `entries_move`의 입력 스키마는 Core `entries.update`가 제공하는 `ids`, `folder_id`의 strict 객체 분기와 같다
  - `AI-RUN-20.2` 직접 수정 키를 섞거나 필수 이동 입력을 빠뜨린 각 호출은 `tool-output-error`로 끝나며 실제 글의 위치·슬러그·필드·본문은 그대로이다
  - `AI-RUN-20.3` 존재하지 않는 ID를 포함한 호출은 `tool-output-error`로 끝나며 함께 요청한 활성 글의 위치도 그대로이다

</details>

<details>
<summary><strong><code>AI-RUN-21</code></strong> 발행이나 취소를 승인하기 전에 글이 바뀌면 이전 승인 요청으로 실행할 수 없다</summary>

- **전제**: 실제 Core 글의 작업본·발행본 조회 값을 입력에 담은 `entries_publish` 또는 `entries_unpublish` 도구 호출이 대화에 `approval-requested` 상태로 저장되어 있다. 승인 전에 다른 편집기가 발행본만 변경하거나 작업본을 수정했거나, 날짜는 그대로인 스키마 정의 변경으로 해당 글의 비교 버전이 바뀌었다.
- **행동**: 저장된 `approvalId`에 `approved: true`를 보내 `ai.run({ conversationId, approvals })` 스트림을 끝까지 읽는다.
- **결과**:
  - `AI-RUN-21.1` Core로 전달되는 도구 입력은 저장된 승인 요청의 `id`·`locale` 및 두 버전 그대로이며 새 버전으로 대체되지 않는다.
  - `AI-RUN-21.2` `tool-output-error`와 해당 `CONFLICT`의 안전한 오류 메시지가 전달된다.
  - `AI-RUN-21.3` `conversations.get`의 해당 도구 파트가 `output-error`로 남는다.
  - `AI-RUN-21.4` 요청 직전의 실제 작업본·발행본이 그대로이다.
  - `AI-RUN-21.5` 해당 발행·취소 도구를 자동으로 다시 실행하지 않는다.


</details>

<details>
<summary><strong><code>AI-RUN-22</code></strong> 예전 방식으로 저장된 승인 요청에 확인한 글 버전이 없으면 승인해도 실행하지 않는다</summary>

- **전제**: 입력에 명시 언어 또는 새 필수 버전 중 하나 이상이 빠졌거나 구 날짜 기반 `expected_updated_at`·`expected_published`를 담은(새 비교 입력을 같이 담은 경우도 포함) 과거 `entries_publish` 또는 `entries_unpublish` 도구 호출이 `approval-requested` 상태로 저장되어 있다.
- **행동**: 그 기존 `approvalId`에 `approved: true`를 보내 스트림을 끝까지 읽는다.
- **결과**:
  - `AI-RUN-22.1` 해당 호출에서 버전 입력 오류가 전달된다.
  - `AI-RUN-22.2` `conversations.get`의 해당 도구 파트는 `output-error` 상태로 남는다.
  - `AI-RUN-22.3` 실제 작업본과 발행본이 그대로이다.
  - `AI-RUN-22.4` 누락된 버전을 자동으로 채워 넣지 않는다.
  - `AI-RUN-22.5` 해당 도구를 자동으로 다시 실행하지 않는다.

</details>

<details>
<summary><strong><code>AI-RUN-23</code></strong> 저장형 대화에서 새 메시지와 내용이 바뀐 메시지만 저장한다</summary>

- **전제**: 실제 PostgreSQL에 과거 `user`·`assistant` 메시지 20건이 있는 저장형 대화와 기본 키·모델이 있고, 로컬 LLM 대역이 쓰기 도구 호출과 승인 뒤 마무리 텍스트를 내보낸다.
- **행동**: 새 사용자 메시지로 `ai.run`을 실행해 승인 대기 상태를 저장한 뒤 그 승인 요청에 응답하는 스트림을 끝까지 읽는다.
- **결과**:
  - `AI-RUN-23.1` 최초 실행 뒤 `conversations.get`에는 과거 메시지 20건 그대로와 새 사용자 메시지·승인 대기 메시지가 순서대로 저장되어 있다.
  - `AI-RUN-23.2` 최초 실행의 `ai.messages` 삽입·갱신 대상 ID는 두 새 메시지의 ID뿐이다.
  - `AI-RUN-23.3` 승인 실행 뒤 같은 메시지 ID와 행 수가 유지되고, 이전 사용자·과거 메시지 내용은 그대로이며 승인 메시지는 도구 결과 및 마무리 텍스트로 갱신된다.
  - `AI-RUN-23.4` 승인 실행의 `ai.messages` 삽입·갱신 대상 ID는 내용이 바뀐 승인 메시지 ID뿐이다.

</details>

<details>
<summary><strong><code>AI-RUN-24</code></strong> 실행이 시작된 승인 도구는 응답을 중단해도 실제 결과를 저장한 뒤 대화 잠금을 푼다</summary>

- **전제**: 실제 PostgreSQL을 쓰는 저장형 대화에 승인 대기 중인 쓰기 도구 두 건이 있고, 첫 도구는 DB 변경 뒤 성공 또는 오류로 종료하기 직전에 대기할 수 있다.
- **행동**: 두 도구를 승인하고 첫 도구가 시작된 뒤 `AbortSignal` 또는 읽개의 `cancel()`로 응답을 중단한다. 각 종료 경로에서 첫 도구가 대기 중일 때 같은 대화의 실행·삭제를 시도하고, 첫 도구를 성공 또는 오류로 종료시킨 뒤 다시 메시지를 보낸다.
- **결과**:
  - `AI-RUN-24.1` 응답 중단 뒤 첫 도구가 끝나기 전에도 스트림 읽기는 종료되고, 해당 실행에서 후속 모델 요청이나 두 번째 도구 실행이 시작되지 않는다.
  - `AI-RUN-24.2` 첫 도구가 종료되고 실제 결과를 저장할 때까지 같은 대화의 새 실행 및 삭제는 모두 `CONFLICT`로 거절된다.
  - `AI-RUN-24.3` 커밋된 첫 도구의 DB 변경은 유지되고, 대응하는 승인 메시지의 도구 파트에는 `output-available`과 실제 결과가 저장된다. 첫 도구가 오류로 롤백된 경우 DB 변경이 남지 않으며 해당 파트에는 `output-error`와 안전하게 처리한 실제 오류 메시지가 저장된다.
  - `AI-RUN-24.4` 결과 저장 뒤 새 메시지 실행은 정상적으로 이어지고, 첫 도구 결과를 덮거나 그 도구를 다시 실행하지 않는다. 실행되지 않은 승인 도구는 기존 중단 처리 규칙(AI-RUN-5)을 따른다.

</details>
