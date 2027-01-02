# `@monti-cms/ai/admin` 인수 조건

[`docs/refactor/ai.md`](../../refactor/ai.md)와 [`docs/refactor/admin.md`](../../refactor/admin.md) 4절을 바탕으로 정한 `@monti-cms/ai` 어드민 UI 플러그인(`./admin`, `./admin.css`)의 1단계 인수 조건이다.

| 영역 | 하는 일 | 주요 경계 · 거절 |
|---|---|---|
| 플러그인 등록 · 공유 상태 | `createAiAdminPlugin`과 기본 내보내기가 `name: "ai"` 플러그인으로 `에이전트` 사이드바 페이지(`/p/ai/agent`), `설정 > AI` 탭(`/settings/ai/model`), 상태 줄 `Monti` 팝업을 등록한다. 플러그인 인스턴스 하나가 `Monti` 팝업과 `에이전트` 페이지의 대화 목록·활성 스레드·진행 중인 스트림·승인 대기 배지 건수를 공유한다 | 옵션(`baseUrl` · `credentials` · `headers` · `fetch`)과 주입 `client` 전달, 승인 대기 0건 시 배지 숨김, 스트리밍 중 다른 대화 전환·`+ 새 대화` 시 이전 스트림 중단 및 잔여 청크 차단, 별도 플러그인 인스턴스 간 상태 격리 |
| `설정 > AI` 탭 | `api.resource("keys").list({})`에서 `@monti-cms/ai`가 등록한 서비스(`keys.services`)의 키만 추려 공급자 이름(API 주소가 있는 키는 그 호스트)과 함께 보여 주고 `settings.get`과 `models.list`로 현재 기본 키·모델을 불러온다. `PageSection` 우측 상단에 `되돌리기`(미저장 로컬 폼 초안 즉시 복원)와 `저장`(`primary`)을 배치해 명시적 `저장`으로 `settings.update`를 호출하며, 기본 설정 해제와 한국어·영어(`api.language`) 전환을 지원한다 | AI 키 0건 시 `/tools/keys`(`api.href`) 안내 빈 상태, 키 ID 또는 연결 대상 변경 직후 모델 초기화·이전 요청 취소·늦은 모델 목록 무시, 같은 연결 대상의 공급자 목록에 없는 저장 모델 ID 유지, `settings.get`·`keys.list`·`keys.services`·`models.list` 실패 시 오류 안내 및 `다시 시도` 복구, 키 정보를 다시 읽지 못한 동안 저장 차단, 저장 중 다른 화면을 다녀와도 중복 요청 차단·늦은 `settings.get`의 저장값 덮어쓰기 방지·세션 종료 후 이전 세션 응답/오류/초안 격리, 삭제된 키(`400`)·서버 오류(`500`) 실패 시 초안 보존·비밀값 비노출 |
| `Monti` 팝업 · `에이전트` 페이지 대화 · 도구 승인 | 기본 키·모델이 설정되면 `Monti` 팝업(스토리북 `AiChatPanel` 그대로 단일 `FloatingPanel`로 열림, 지난 대화 전환 · `+ 새 대화` · `크게 보기`)과 `에이전트` 2단 페이지(대화 목록 · 전환 · 삭제 확인 · 스레드)에서 대화를 나눈다. 새 대화 첫 메시지 전송 시 대화를 만든 뒤 `POST /api/ai/run` SSE 스트림을 청크 도착 즉시 표시하고, 멈추기로 중단한다. 도구 실행 과정(`Trace`)과 쓰기 도구 승인 상자(`ToolApprovalCard`)를 표시하며, 원래 스트림 종료 뒤 단건·복수 승인 요청에 응답해 대화를 이어 가고, 승인된 쓰기 도구가 `output-available`로 새로 완료된 시점에 해당 CMS 리소스 쿼리 캐시를 무효화한다(1단계 계약은 캐시 무효화 호출까지이며, 이미 열린 편집기 세션에 지연 기록되는 비동기 이력의 재동기화는 다루지 않는다) | 기본 키·모델 미설정 시 `/settings/ai/model`(`api.href`) 안내, 공백 메시지 전송 차단, 첫 대화 생성 중 중복 전송 차단, 멈춘 직후 서버 잠금 잔류 `409` 시 입력 보존·재전송 복구, 읽기 도구·도구 오류(`output-error`)·과거 대화 재열기 시 캐시 무효화 0회, 원래 스트림 진행 중 도착한 승인 카드 조작 차단, 승인 대기 중 새 메시지 전송 시 기존 승인 카드 거절 처리·배지 해제, 승인·거절 요청 중 중복·반대 클릭·새 메시지 전송 차단, 승인 제출 실패 시 서버 상태 재동기화(기반영 시 재전송 0회·미반영 시 재시도 가능), 스트리밍 중 대화 삭제 차단, 삭제 중 중복 클릭 차단·다른 대화 선택 유지·`409` 실패 후 재삭제 가능, 빠른 대화 전환 시 이전 성공·실패 응답 무시, 대화 생성 실패·미저장 실행 HTTP 실패·선저장 SSE 오류별 입력 보존과 대화 ID 재사용·서버 상태 교체·비밀값 비노출, 목록·상세 조회 실패 시 `다시 시도` 복구 |
| 순수 계산 규칙 (`src/admin/model/`) | AI 공급자 키 필터(`filterAiKeys`), 승인 대기 도구 추출(`pendingApprovals`), 도구 표시·위험도(`describeToolCall`), 승인 완료 쓰기 도구의 캐시 무효화 범위(`invalidationScopesForTool`), 대화 제목 계산(`conversationTitle` · `deriveConversationTitle`), 안전한 오류 문구 변환(`formatAiError`)을 순수 함수로 제공한다 | 비-AI 키 제외, 승인 완료·거절·오류 파트 제외, 실제 코어·플러그인 작업 이름(`trash_move` · `trash_delete` · `entries_publish` · `entries_unpublish` · `revisions_restore` · `data_export` · `data_import`) 기준 위험도·무효화 범위, 빈 제목·긴 첫 메시지 정리, `AiClientError`·SDK HTTP 오류·SSE/일반 오류의 코드별 안내 및 원문·비밀값 비노출 |

---

## 1. 플러그인 등록 · 공유 대화 상태

### 핵심 요구사항

<details>
<summary><strong><code>AI-ADM-1</code></strong> 기본 내보내기와 팩토리 함수가 AI 페이지와 설정 탭과 상태 줄 항목을 등록한다</summary>

- **전제**: `@monti-cms/ai/admin`의 기본 내보내기(`aiAdmin`)와 인자 없이 호출한 `createAiAdminPlugin()`이 주어진다
- **행동**: 두 플러그인 정의의 이름과 등록 슬롯을 확인한다
- **결과**:
  - `AI-ADM-1.1` 두 플러그인 모두 `name`이 `"ai"`다
  - `AI-ADM-1.2` `pages`에 `id: "agent"` 항목(`에이전트`)이 등록된다
  - `AI-ADM-1.3` `settingsTabs`에 `id: "model"` 항목(`AI`)이 등록된다
  - `AI-ADM-1.4` `statusBar`에 `id: "chat"` 항목(`Monti`)이 등록된다

</details>

<details>
<summary><strong><code>AI-ADM-2</code></strong> 플러그인 생성 시 넘긴 서버 주소와 요청 옵션이 AI API 요청에 적용된다</summary>

- **전제**: `baseUrl: "/custom-ai"`, `credentials: "include"`, `headers: { "x-trace": "1" }`, 커스텀 `fetch`를 넘겨 `createAiAdminPlugin`으로 플러그인을 만든다
- **행동**: 그 플러그인의 `설정 > AI` 탭을 열어 초기 AI 설정을 불러오게 한다
- **결과**:
  - `AI-ADM-2.1` 커스텀 `fetch`가 `"/custom-ai/settings"`로 호출된다
  - `AI-ADM-2.2` 요청 옵션의 `credentials`가 `"include"`다
  - `AI-ADM-2.3` 요청 헤더에 `x-trace: 1`이 포함된다

</details>

<details>
<summary><strong><code>AI-ADM-3</code></strong> 플러그인 생성 시 클라이언트를 직접 넘기면 모든 AI 요청에 그 클라이언트를 사용한다</summary>

- **전제**: 기본 키·모델이 설정된 모의 `AiClient` 인스턴스를 `createAiAdminPlugin({ client })`로 넘겨 플러그인을 만든다
- **행동**: 그 플러그인의 `에이전트` 페이지를 열어 대화를 조회한 뒤 새 메시지를 전송한다
- **결과**:
  - `AI-ADM-3.1` 주입한 `client.settings.get`이 호출된다
  - `AI-ADM-3.2` 주입한 `client.conversations.list`와 `client.conversations.create`가 호출된다
  - `AI-ADM-3.3` 주입한 `client.chatTransportOptions`로 실행 요청이 처리된다
  - `AI-ADM-3.4` 전역 `fetch`는 호출되지 않는다

</details>

<details>
<summary><strong><code>AI-ADM-4</code></strong> 열린 대화에 승인 대기 도구가 있으면 상태 줄 단추와 사이드바 항목 배지에 건수가 표시되고 없으면 숨겨진다</summary>

- **전제**: 같은 플러그인 인스턴스에서 열린 대화에 `state: "approval-requested"` 도구 파트가 2건 있는 상태와 0건인 상태가 각각 주어진다
- **행동**: `statusBar[0].useBadge`와 `pages[0].useBadge`의 반환값을 확인한다
- **결과**:
  - `AI-ADM-4.1` 승인 대기가 2건일 때 상태 줄 `useBadge`가 `2`를 반환한다
  - `AI-ADM-4.2` 승인 대기가 2건일 때 사이드바 `useBadge`가 `2`를 반환한다
  - `AI-ADM-4.3` 승인 대기가 0건일 때 상태 줄 `useBadge`가 `undefined`를 반환한다
  - `AI-ADM-4.4` 승인 대기가 0건일 때 사이드바 `useBadge`가 `undefined`를 반환한다

</details>

<details>
<summary><strong><code>AI-ADM-5</code></strong> 상태 줄 팝업에서 진행 중인 대화가 에이전트 페이지로 옮겨도 끊기지 않고 이어진다</summary>

- **전제**: 기본 AI 설정이 되어 있고 같은 플러그인 인스턴스의 `Monti` 팝업에서 메시지를 보내 첫 청크 `"첫 문장 "`이 화면에 표시된 채 `POST /api/ai/run` SSE 스트림이 아직 열려 있다
- **행동**: `Monti` 팝업을 닫고 같은 플러그인 인스턴스의 `에이전트` 페이지를 연 뒤, 열린 스트림에서 두 번째 청크 `"이어진 문장"`을 보내고 스트림을 닫는다
- **결과**:
  - `AI-ADM-5.1` `에이전트` 페이지를 열었을 때 팝업에서 보낸 사용자 메시지와 `"첫 문장 "`이 그대로 표시된다
  - `AI-ADM-5.2` 스트림이 이어서 보낸 `"이어진 문장"`까지 합쳐진 응답이 `에이전트` 페이지에 실시간 반영된다
  - `AI-ADM-5.3` 방금 만든 대화가 `에이전트` 페이지 대화 목록에서 현재 선택 상태로 표시된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>AI-ADM-6</code></strong> 응답이 흐르는 중에 다른 대화를 선택하면 이전 스트림을 중단하고 이전 응답이 새 대화에 섞이지 않는다</summary>

- **전제**: 첫 번째 대화에서 `POST /api/ai/run` SSE 스트림이 아직 끝나지 않고 열려 있고, 두 번째 대화(`conversations.get`)는 기존 메시지 `"두 번째 대화 응답"`을 돌려준다
- **행동**: 스트리밍 도중 대화 목록에서 두 번째 대화를 선택한 뒤 보류 중이던 첫 번째 스트림이 뒤늦게 청크를 보내려 한다
- **결과**:
  - `AI-ADM-6.1` 첫 번째 스트림의 `AbortSignal`이 중단된다
  - `AI-ADM-6.2` 두 번째 대화 스레드에 `"두 번째 대화 응답"`이 표시된다
  - `AI-ADM-6.3` 첫 번째 스트림의 늦은 텍스트가 두 번째 대화 스레드에 표시되지 않는다

</details>

<details>
<summary><strong><code>AI-ADM-7</code></strong> 응답이 흐르는 중에 새 대화를 누르면 이전 스트림을 중단하고 이전 응답이 빈 대화에 섞이지 않는다</summary>

- **전제**: 첫 번째 대화에서 `POST /api/ai/run` SSE 스트림이 첫 청크 `"흘러드는 중"`을 보낸 뒤 아직 끝나지 않고 열려 있다
- **행동**: 스트리밍 도중 `+ 새 대화` 버튼을 누른 뒤 보류 중이던 첫 번째 스트림이 뒤늦게 청크를 보내려 한다
- **결과**:
  - `AI-ADM-7.1` 첫 번째 스트림의 `AbortSignal`이 중단된다
  - `AI-ADM-7.2` 화면이 빈 새 대화 상태로 전환된다
  - `AI-ADM-7.3` 첫 번째 스트림의 늦은 텍스트가 빈 새 대화 화면에 표시되지 않는다

</details>

<details>
<summary><strong><code>AI-ADM-8</code></strong> 플러그인 인스턴스를 따로 만들면 대화 상태와 배지가 서로 섞이지 않는다</summary>

- **전제**: `createAiAdminPlugin`으로 서로 다른 두 인스턴스(`첫 번째 플러그인`, `두 번째 플러그인`)를 만든다
- **행동**: 첫 번째 플러그인에서 승인 대기 도구 1건이 포함된 대화를 연 뒤 두 번째 플러그인의 상태 줄 `useBadge`와 `에이전트` 페이지를 확인한다
- **결과**:
  - `AI-ADM-8.1` 첫 번째 플러그인의 `useBadge`는 `1`을 반환한다
  - `AI-ADM-8.2` 두 번째 플러그인의 `useBadge`는 `undefined`를 반환한다
  - `AI-ADM-8.3` 두 번째 플러그인의 `에이전트` 페이지에 첫 번째 플러그인의 대화 메시지가 표시되지 않는다

</details>

---

## 2. `설정 > AI` 탭

### 핵심 요구사항

<details>
<summary><strong><code>AI-ADM-9</code></strong> 설정 AI 탭을 열면 내장 AI 공급자 키만 보여 주고 저장된 기본 키와 모델 목록을 불러온다</summary>

- **전제**: `api.resource("keys").list({})`가 `openai` 키, `anthropic` 키, `github` 키 3건을, `keys.services`가 `@monti-cms/ai`의 내장 공급자들을 돌려주고, `settings.get`이 `{ keyId: openaiKeyId, model: "gpt-5" }`를, `models.list({ keyId: openaiKeyId })`가 `[{ id: "gpt-5" }, { id: "gpt-5-mini" }]`를 돌려준다
- **행동**: `설정 > AI` 탭을 연다
- **결과**:
  - `AI-ADM-9.1` 키 선택 목록에 `openai` 키와 `anthropic` 키가 표시되고 `github` 키는 표시되지 않는다
  - `AI-ADM-9.2` `models.list`가 저장된 `openaiKeyId`로 호출된다
  - `AI-ADM-9.3` 저장된 키와 모델 `"gpt-5"`가 선택된 상태로 표시된다
  - `AI-ADM-9.4` 사용자가 값을 바꾸기 전 `저장` 버튼은 비활성화된다

</details>

<details>
<summary><strong><code>AI-ADM-60</code></strong> API 주소가 있는 키는 공급자 이름 대신 주소의 호스트로 고르기 목록에 보인다</summary>

- **전제**: `openai` 키(`블로그용`)와, `base_url`이 `https://api.moonshot.ai/v1`인 `openai-compatible` 키(`Kimi 작업용`)가 저장되어 있다
- **행동**: `설정 > AI` 탭에서 `AI 키` 목록을 연다
- **결과**:
  - `AI-ADM-60.1` `OpenAI · 블로그용 (···1a2b)`와 `api.moonshot.ai · Kimi 작업용 (···9f2A)`가 표시된다

</details>

<details>
<summary><strong><code>AI-ADM-63</code></strong> 고른 키의 이름과 주소와 끝 네 자리를 칸 아래에서 끝까지 볼 수 있다</summary>

- **전제**: 창 폭이 `900px`이고, 긴 이름과 `base_url`의 앞부분이 같고 끝만 다른 `openai-compatible` 키 둘과 `openai` 키(`블로그용`)가 저장되어 있다
- **행동**: `설정 > AI` 탭의 `AI 키`에서 세 키를 차례로 고른다
- **결과**:
  - `AI-ADM-63.1` 칸 아래에 `<이름> · <base_url 전체> · ••••<last4>`가, `openai` 키면 `블로그용 · OpenAI · ••••1a2b`가 표시된다
  - `AI-ADM-63.2` 세 번 모두 그 글이 잘리거나 넘치지 않는다

</details>

<details>
<summary><strong><code>AI-ADM-10</code></strong> AI 키와 모델을 고르고 구역 우측 상단 저장을 누르면 변경된 설정이 서버에 반영된다</summary>

- **전제**: `설정 > AI` 탭에 `openai` 키와 `anthropic` 키가 있고 현재 저장된 설정은 `{ keyId: null, model: null }`이며, `models.list({ keyId: anthropicKeyId })`가 `[{ id: "claude-sonnet-4", name: "Claude Sonnet 4" }]`를 돌려준다
- **행동**: `anthropic` 키를 고른 뒤 `"Claude Sonnet 4"` 모델을 선택하고 `PageSection` 우측 상단 액션(`page-section-actions`)의 `저장` 버튼을 누른다. 저장이 진행되는 동안 다른 화면을 다녀와 시작된 `settings.get`이 저장 완료 뒤에 옛 값을 늦게 돌려주는 상황과, 저장 중 세션이 종료(캐시 초기화)되어 새 세션이 시작된 뒤 이전 세션의 늦은 성공·실패 응답이 도착하는 상황도 함께 확인한다
- **결과**:
  - `AI-ADM-10.1` `settings.update`가 `{ keyId: anthropicKeyId, model: "claude-sonnet-4" }`로 호출되고, 새 세션에서도 이전 세션 잠금에 막히지 않고 새 저장이 호출된다
  - `AI-ADM-10.2` 저장 완료 안내가 표시된다
  - `AI-ADM-10.3` 저장이 끝난 뒤 `PageSection` 우측 상단의 `저장`(`primary`) 버튼이 다시 비활성화되며, 저장 전에 시작된 늦은 `settings.get` 응답이나 이전 세션의 늦은 성공·실패 응답이 현재 저장값과 오류 상태를 덮어쓰지 않는다

</details>

<details>
<summary><strong><code>AI-ADM-59</code></strong> 설정 AI 탭에서 키와 모델을 바꾼 뒤 구역 우측 상단 되돌리기를 누르면 확인 창 없이 저장된 값으로 즉시 복원된다</summary>

- **전제**: `설정 > AI` 탭이 저장된 설정 `{ keyId: openaiKeyId, model: "gpt-5" }`로 열려 있고 `anthropic` 키와 모델 `"claude-sonnet-4"`도 선택할 수 있다
- **행동**: 키를 `anthropic`으로 바꾸고 모델 `"Claude Sonnet 4"`(`claude-sonnet-4`)를 선택한 뒤 `PageSection` 우측 상단 액션(`page-section-actions`)의 `되돌리기` 버튼을 누른다
- **결과**:
  - `AI-ADM-59.1` 확인 대화창이 열리지 않고 `settings.update`가 호출되지 않는다
  - `AI-ADM-59.2` 키와 모델 선택이 저장된 `openai` 키와 `"gpt-5"`로 즉시 복원되고 `되돌리기`·`저장` 버튼이 비활성화된다

</details>

<details>
<summary><strong><code>AI-ADM-11</code></strong> 저장된 기본 키를 비우고 저장하면 기본 AI 설정이 해제된다</summary>

- **전제**: `설정 > AI` 탭이 `{ keyId: openaiKeyId, model: "gpt-5" }`로 열려 있다
- **행동**: 키 선택을 `선택 안 함`으로 바꾸고 `저장` 버튼을 누른다
- **결과**:
  - `AI-ADM-11.1` 모델 선택 값이 비워진다
  - `AI-ADM-11.2` 모델 선택기가 비활성화된다
  - `AI-ADM-11.3` `settings.update`가 `{ keyId: null, model: null }`로 호출된다

</details>

<details>
<summary><strong><code>AI-ADM-12</code></strong> 등록된 AI 공급자 키가 없으면 키 추가 안내와 API 키 화면 링크를 보여 준다</summary>

- **전제**: 커스텀 `basePath="/cms"` 기준으로 연결된 `api.href`가 주입되고, `api.resource("keys").list({})`가 비-AI(`github`) 키 1건만 돌려주며 `settings.get`이 `{ keyId: null, model: null }`을 돌려준다
- **행동**: `설정 > AI` 탭을 연다
- **결과**:
  - `AI-ADM-12.1` 등록된 AI 키가 없다는 빈 상태 안내가 표시된다
  - `AI-ADM-12.2` `api.href("/tools/keys")`로 생성된 `"/cms/tools/keys"` 주소로 이동하는 링크가 표시된다
  - `AI-ADM-12.3` `models.list`가 호출되지 않는다

</details>

<details>
<summary><strong><code>AI-ADM-13</code></strong> 관리자 표시 언어가 영어이면 설정 AI 탭과 대화 화면 문구가 영어로 표시된다</summary>

- **전제**: `api.language`가 `"en"`이고 기본 키·모델이 설정된 상태다
- **행동**: `설정 > AI` 탭과 `에이전트` 페이지를 각각 연다
- **결과**:
  - `AI-ADM-13.1` `설정 > AI` 탭의 저장 버튼이 `"Save"`로 표시된다
  - `AI-ADM-13.2` `에이전트` 페이지의 새 대화 버튼이 `"New chat"`으로 표시된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>AI-ADM-14</code></strong> 다른 AI 키로 바꾸면 기존 모델 선택을 비우고 이전 키의 늦은 모델 목록 응답은 무시한다</summary>

- **전제**: `settings.get`이 `{ keyId: openaiKeyId, model: "gpt-5" }`를 돌려줘 `openai` 키와 `"gpt-5"`가 선택된 상태이고, `openai` 키의 `models.list` 요청은 아직 보류되어 있으며, `anthropic` 키의 `models.list`는 `[{ id: "claude-sonnet-4", name: "Claude Sonnet 4" }]`로 먼저 완료된다
- **행동**: 키를 `anthropic` 키로 바꾼 직후 모델 선택 상태를 확인하고, 이어서 보류 중이던 `openai` 응답(`[{ id: "gpt-5-old" }]`)을 완료한다
- **결과**:
  - `AI-ADM-14.1` 키를 바꾼 직후 이전에 선택되어 있던 `"gpt-5"` 모델 선택이 비워진다
  - `AI-ADM-14.2` 이전 `openai` `models.list` 요청에 전달된 `AbortSignal`이 중단된다
  - `AI-ADM-14.3` 모델 목록에는 `"Claude Sonnet 4"`만 표시되고 늦게 도착한 `"gpt-5-old"`는 표시되지 않는다

</details>

<details>
<summary><strong><code>AI-ADM-64</code></strong> 같은 ID의 AI 키가 다른 연결 대상으로 바뀌면 모델 선택을 다시 받는다</summary>

- **전제**: 설정 탭에서 같은 키 ID의 모델을 저장했거나 고르는 중이고, 이전 모델 목록을 기다리는 경우도 있다
- **행동**: 키 목록을 성공적으로 다시 읽어 같은 ID의 공급자 또는 정규화 API 주소가 바뀐 상태를 반영한다. 이름·비밀값만 바뀐 경우도 재조회하며, 새 대상 모델 목록에서 모델을 골라 저장한다
- **결과**:
  - `AI-ADM-64.1` 공급자·주소가 바뀌면 이전 대상에서 고른 저장·미저장 모델은 새 대상 선택에서 비워지고 새 모델을 고르기 전에는 저장할 수 없다
  - `AI-ADM-64.2` 이전 대상의 진행 중 모델 목록 요청은 중단되고 늦은 응답은 표시하지 않으며 새 대상의 목록만 보여 준다
  - `AI-ADM-64.3` 새 모델을 저장할 때 확인한 공급자·주소를 `expectedKeyTarget`으로 함께 보내며 서버가 `CONFLICT`를 돌려주면 새 대상에 옛 모델을 자동 저장하지 않는다
  - `AI-ADM-64.4` 이름·비밀값·동일 정규화 주소만 변경하면 모델 선택은 유지되고 해당 변경만으로 공급자 모델 목록을 다시 요청하지 않는다

</details>

<details>
<summary><strong><code>AI-ADM-15</code></strong> 저장된 모델이 현재 공급자 목록에 없어도 기존 선택 값으로 유지된다</summary>

- **전제**: `settings.get`이 `{ keyId: openaiKeyId, model: "gpt-legacy-custom" }`을 돌려주고, `models.list({ keyId: openaiKeyId })`는 `[{ id: "gpt-5" }]`만 돌려준다
- **행동**: `설정 > AI` 탭을 연다
- **결과**:
  - `AI-ADM-15.1` 모델 선택기에 `"gpt-legacy-custom"`이 현재 값으로 유지된다
  - `AI-ADM-15.2` 사용자가 바꾸기 전까지 `저장` 버튼은 비활성화 상태로 남는다

</details>

<details>
<summary><strong><code>AI-ADM-16</code></strong> 초기 AI 설정을 불러오지 못하면 오류 안내와 다시 시도 버튼을 보여 주고 재시도로 복구된다</summary>

- **전제**: `keys.list`는 `openai` 키를 돌려주지만 첫 `settings.get` 호출이 `500 INTERNAL_ERROR`로 실패하고, 다음 호출은 `{ keyId: openaiKeyId, model: "gpt-5" }`를 돌려준다
- **행동**: `설정 > AI` 탭을 열어 오류를 확인한 뒤 `다시 시도` 버튼을 누른다
- **결과**:
  - `AI-ADM-16.1` 오류 안내가 표시된다
  - `AI-ADM-16.2` `다시 시도` 버튼이 표시된다
  - `AI-ADM-16.3` `다시 시도`를 누르면 키와 모델 선택 폼이 정상 표시된다

</details>

<details>
<summary><strong><code>AI-ADM-17</code></strong> 저장된 키 목록을 불러오지 못하면 오류 안내와 다시 시도 버튼을 보여 주고 재시도로 복구된다</summary>

- **전제**: `settings.get`은 성공하지만 첫 `api.resource("keys").list({})` 호출이 실패하고, 다음 호출은 `openai` 키 1건을 돌려준다
- **행동**: `설정 > AI` 탭을 열어 오류를 확인한 뒤 `다시 시도` 버튼을 누른다
- **결과**:
  - `AI-ADM-17.1` 오류 안내가 표시된다
  - `AI-ADM-17.2` `다시 시도` 버튼이 표시된다
  - `AI-ADM-17.3` `다시 시도`를 누르면 `openai` 키가 포함된 설정 폼이 정상 표시된다

</details>

<details>
<summary><strong><code>AI-ADM-61</code></strong> 키 서비스를 불러오지 못하면 오류 안내를 보여 주고 다시 시도로 키 목록과 함께 복구된다</summary>

- **전제**: `keys.list`는 성공하지만 첫 `keys.services` 호출이 실패하고 다음 호출은 성공한다
- **행동**: `설정 > AI` 탭을 열어 오류를 확인한 뒤 `다시 시도` 버튼을 누른다
- **결과**:
  - `AI-ADM-61.1` 오류 안내가 표시된다
  - `AI-ADM-61.2` `다시 시도`를 누르면 저장된 키가 공급자 이름과 함께 선택된 폼이 표시된다
  - `AI-ADM-61.3` `keys.list`도 다시 조회된다

</details>

<details>
<summary><strong><code>AI-ADM-62</code></strong> 열어 둔 화면에서 키 정보를 다시 읽지 못하면 오류를 안내하고 다시 읽을 때까지 저장할 수 없다</summary>

- **전제**: `설정 > AI` 탭에서 새 키와 모델을 골라 저장할 수 있는 상태이고, `keys.list`나 `keys.services`의 다음 조회가 한 번 실패한다
- **행동**: 키 정보를 다시 조회하게 한 뒤 오류 안내의 `다시 시도` 버튼을 누른다
- **결과**:
  - `AI-ADM-62.1` 고른 키와 모델이 그대로인 채 키 목록을 불러오지 못했다는 오류 안내가 표시된다
  - `AI-ADM-62.2` 오류가 보이는 동안 `저장` 버튼이 비활성화된다
  - `AI-ADM-62.3` `다시 시도`를 누르면 `keys.list`와 `keys.services`가 모두 다시 조회된다
  - `AI-ADM-62.4` 다시 읽으면 오류가 사라지고 `저장` 버튼이 활성화된다

</details>

<details>
<summary><strong><code>AI-ADM-18</code></strong> 선택한 키의 모델 목록을 불러오지 못하면 모델 영역에 오류 안내와 다시 시도 버튼을 보여 주고 재시도로 복구된다</summary>

- **전제**: `settings.get`과 `keys.list`는 성공하지만 첫 `models.list` 호출이 실패하고, 두 번째 `models.list` 호출은 `[{ id: "gpt-5" }]`를 돌려준다
- **행동**: `설정 > AI` 탭에서 오류를 확인한 뒤 모델 영역의 `다시 시도` 버튼을 누른다
- **결과**:
  - `AI-ADM-18.1` 키 선택기는 유지된 채 모델 불러오기 오류 안내가 표시된다
  - `AI-ADM-18.2` 모델 영역에 `다시 시도` 버튼이 표시된다
  - `AI-ADM-18.3` `다시 시도`를 누르면 `"gpt-5"` 모델이 목록에 표시된다

</details>

<details>
<summary><strong><code>AI-ADM-19</code></strong> 설정 저장 중에는 중복 요청을 막고 선택한 키가 삭제되어 거절되면 선택 값을 유지한 채 오류를 안내한다</summary>

- **전제**: `설정 > AI` 탭에서 새 키와 모델을 선택한 상태이고, `settings.update` 요청이 보류되었다가 삭제된 키 거절인 `400 BAD_REQUEST`로 실패한다
- **행동**: `저장` 버튼을 연속으로 두 번 누르고, 저장이 끝나기 전에 다른 화면을 다녀와 다시 `저장`을 시도한 뒤 실패 응답을 완료한다
- **결과**:
  - `AI-ADM-19.1` 저장이 진행되는 동안 다른 화면을 다녀와도 `저장` 버튼이 비활성화로 유지된다
  - `AI-ADM-19.2` `settings.update`는 1회만 호출된다
  - `AI-ADM-19.3` 실패 후에도 사용자가 고른 키와 모델 선택이 유지된다
  - `AI-ADM-19.4` 오류 안내가 표시된다

</details>

<details>
<summary><strong><code>AI-ADM-20</code></strong> 설정 저장이 서버 오류로 실패하면 선택 값을 유지하고 원문 오류나 비밀값을 화면에 노출하지 않는다</summary>

- **전제**: `설정 > AI` 탭에서 새 키와 모델을 선택한 상태이고, `settings.update`가 비밀값 `"sk-secret-raw-token"`이 포함된 `500 INTERNAL_ERROR`로 실패한다
- **행동**: `저장` 버튼을 누른다
- **결과**:
  - `AI-ADM-20.1` 안전한 오류 안내 문구가 표시된다
  - `AI-ADM-20.2` 실패 후에도 사용자가 고른 키와 모델 선택이 유지된다
  - `AI-ADM-20.3` 화면 어디에도 `"sk-secret-raw-token"`이 노출되지 않는다

</details>

---

<details>
<summary><strong><code>AI-ADM-65</code></strong> AI 키가 없다는 안내는 키 정보를 다시 읽지 못해도 유지한다</summary>

- **전제**: 정상적으로 키 0건을 읽은 설정 화면에 키 추가 안내가 보인다
- **행동**: 키 정보 재조회가 실패한 뒤 다시 시도를 누른다
- **결과**:
  - `AI-ADM-65.1` 기존 키 추가 안내 및 API 키 화면 링크와 키 정보 실패 안내/다시 시도가 함께 보인다
  - `AI-ADM-65.2` 다시 시도는 keys.list 및 keys.services만 조회하며 성공 시 갱신 화면과 안내 제거를 확인한다

</details>

## 3. `Monti` 팝업 · `에이전트` 페이지 대화 · 도구 승인 흐름

### 핵심 요구사항

<details>
<summary><strong><code>AI-ADM-21</code></strong> 기본 AI 키나 모델이 설정되지 않았으면 대화 입력 대신 설정 안내를 보여 준다</summary>

- **전제**: 커스텀 `basePath="/cms"` 기준으로 연결된 `api.href`가 주입되고, `settings.get`이 `{ keyId: null, model: null }`을 돌려준다
- **행동**: `에이전트` 페이지를 연다
- **결과**:
  - `AI-ADM-21.1` 기본 AI 모델을 먼저 설정하라는 안내가 표시된다
  - `AI-ADM-21.2` `api.href("/settings/ai/model")`로 생성된 `"/cms/settings/ai/model"` 주소로 이동하는 링크가 표시된다
  - `AI-ADM-21.3` 메시지 전송 입력칸이 비활성화되거나 숨겨져 대화를 시작할 수 없다

</details>

<details>
<summary><strong><code>AI-ADM-22</code></strong> 새 대화에서 첫 메시지를 보내면 대화를 만든 뒤 스트림이 끝나기 전부터 응답을 실시간으로 표시한다</summary>

- **전제**: 기본 AI 설정이 되어 있고 활성 대화가 없는 상태에서, `conversations.create`가 새 대화를 반환하고 `POST /api/ai/run`이 텍스트 청크 `"안녕"`을 먼저 보낸 뒤 스트림을 열어 둔 채 기다리다가 `"하세요"`를 보내고 닫힌다
- **행동**: 입력칸에 `"초안 제목 추천해 줘"`를 입력해 전송하고, 스트림이 열려 있는 동안 화면을 확인한 뒤 두 번째 청크를 보내 스트림을 끝낸다
- **결과**:
  - `AI-ADM-22.1` `conversations.create`가 1회 호출된다
  - `AI-ADM-22.2` `POST /api/ai/run`이 `{ conversationId, message: "초안 제목 추천해 줘" }` 본문으로 호출된다
  - `AI-ADM-22.3` 스트림이 닫히기 전에 사용자 말풍선 `"초안 제목 추천해 줘"`가 표시된다
  - `AI-ADM-22.4` 스트림이 닫히기 전에 첫 청크 `"안녕"`이 먼저 표시된다
  - `AI-ADM-22.5` 스트림 완료 후 합쳐진 AI 응답 `"안녕하세요"`가 표시된다
  - `AI-ADM-22.6` 새 대화가 대화 목록 맨 위에 반영된다

</details>

<details>
<summary><strong><code>AI-ADM-23</code></strong> 응답이 흐르는 중에 멈추기 버튼을 누르면 스트림을 중단하고 새 메시지를 보낼 수 있게 돌아온다</summary>

- **전제**: 대화를 시작해 `POST /api/ai/run` SSE 스트림이 첫 텍스트 청크 `"답변 생성 중"`을 보낸 뒤 아직 끝나지 않고 열려 있고, 두 번째 `POST /api/ai/run` 요청은 `"짧은 요약입니다"`를 돌려준다
- **행동**: 입력칸의 `멈추기` 버튼을 누른 뒤 새 문장 `"짧게 다시 말해 줘"`를 입력해 전송한다
- **결과**:
  - `AI-ADM-23.1` 진행 중이던 첫 `POST /api/ai/run` 요청의 `AbortSignal`이 중단된다
  - `AI-ADM-23.2` 이미 받은 텍스트 `"답변 생성 중"`이 스레드에 유지된다
  - `AI-ADM-23.3` 멈춘 뒤 입력한 `"짧게 다시 말해 줘"`로 두 번째 `POST /api/ai/run` 요청이 전송된다
  - `AI-ADM-23.4` 두 번째 응답 `"짧은 요약입니다"`가 스레드에 표시된다

</details>

<details>
<summary><strong><code>AI-ADM-24</code></strong> 읽기 도구 실행 과정은 대화에 표시하되 캐시는 무효화하지 않는다</summary>

- **전제**: `POST /api/ai/run` 스트림이 승인 없이 실행되는 읽기 도구 `entries_list`와 `data_export`의 완료(`output-available`) 및 최종 답변 텍스트를 전달한다
- **행동**: 메시지를 보내 스트림이 완료될 때까지 기다린다
- **결과**:
  - `AI-ADM-24.1` 대화 안에 도구 실행 과정(`Trace`)이 표시된다
  - `AI-ADM-24.2` 최종 답변 텍스트가 표시된다
  - `AI-ADM-24.3` `api.invalidate`는 호출되지 않는다

</details>

<details>
<summary><strong><code>AI-ADM-25</code></strong> 승인이 필요한 도구를 승인하면 서버에 전달해 도구 완료 청크가 도착하는 시점에 해당 리소스 캐시를 한 번 무효화한다</summary>

- **전제**: 첫 `POST /api/ai/run` 응답이 끝나며 `entries_publish` 도구의 `state: "approval-requested"`, `approval: { id: "appr-1" }`과 명시적 언어·사용자 지정 `published_at`·비교용 `expected_version`·`expected_published_version: null` 입력을 가진 파트가 표시되고, 승인 후속 스트림은 ① `tool-output-available` 청크 전송 전 보류, ② `tool-output-available` 전송 후 스트림을 열어 둔 채 보류, ③ `"발행을 마쳤어요"` 텍스트 전송 후 종료 순서로 제어된다
- **행동**: 이전 날짜 기반 비교 입력을 가진 저장 승인 카드도 표시를 확인한다. 표시된 새 승인 상자에서 `승인` 버튼을 누른 뒤 각 단계(① 도구 결과 전, ② `tool-output-available` 직후 스트림 열린 상태, ③ 스트림 종료 후)의 무효화 횟수와 화면 상태를 확인한다
- **결과**:
  - `AI-ADM-25.1` 승인 전에는 `ToolApprovalCard`가 `pending` 상태로 표시된다
  - `AI-ADM-25.2` `승인` 클릭 시 `POST /api/ai/run`이 `{ conversationId, approvals: [{ approvalId: "appr-1", approved: true }] }`로 호출된다
  - `AI-ADM-25.3` `tool-output-available` 청크가 도착하기 전에는 `api.invalidate`가 호출되지 않는다
  - `AI-ADM-25.4` `tool-output-available` 청크가 도착하면 스트림이 닫히기 전에 `api.invalidate`가 `"entries"`, `"revisions"` 범위로 1회 호출된다
  - `AI-ADM-25.5` 스트림 완료 후 카드가 승인됨 상태로 접힌다
  - `AI-ADM-25.6` 스트림 완료 후에도 `api.invalidate`는 추가로 호출되지 않는다
  - `AI-ADM-25.7` 후속 응답 `"발행을 마쳤어요"`가 표시된다
  - `AI-ADM-25.8` 승인 카드에 보호용 `expected_version`·`expected_published_version` 및 이전 날짜 기반 `expected_updated_at`·`expected_published` 내부 키나 값이 표시되지 않는다
  - `AI-ADM-25.9` 승인 카드에 언어 및 사용자가 지정한 `published_at`은 기존 표시 방법으로 나타난다

</details>

<details>
<summary><strong><code>AI-ADM-26</code></strong> 승인이 필요한 도구를 거절하면 거절 결과를 서버에 전달하고 캐시를 무효화하지 않는다</summary>

- **전제**: 첫 `POST /api/ai/run` 응답에 `trash_move` 도구의 `state: "approval-requested"`, `approval: { id: "appr-2" }` 파트가 포함되고, 거절 후속 응답이 `output-denied`와 `"휴지통 이동을 취소했어요"`를 반환한다
- **행동**: 표시된 승인 상자에서 `거절` 버튼을 누른다
- **결과**:
  - `AI-ADM-26.1` `POST /api/ai/run`이 `{ conversationId, approvals: [{ approvalId: "appr-2", approved: false }] }`로 호출된다
  - `AI-ADM-26.2` 완료 후 카드가 거절됨 상태로 접힌다
  - `AI-ADM-26.3` 후속 응답 `"휴지통 이동을 취소했어요"`가 표시된다
  - `AI-ADM-26.4` `api.invalidate`는 호출되지 않는다

</details>

<details>
<summary><strong><code>AI-ADM-27</code></strong> 한 차례에 승인 요청이 여러 건이면 모두 결정한 뒤에 한꺼번에 서버로 보낸다</summary>

- **전제**: 한 응답에 필수 언어·두 버전 입력이 있는 `entries_publish`(`approval.id: "appr-a"`)와 `revisions_restore`(`approval.id: "appr-b"`) 두 승인 요청이 함께 도착했고, 두 결정을 모두 보낸 후속 응답에서 `revisions_restore`가 `output-available`로 완료된다
- **행동**: 첫 번째 카드에서 `거절`을 누른 뒤 두 번째 카드에서 `승인`을 누른다
- **결과**:
  - `AI-ADM-27.1` 첫 번째 카드만 눌렀을 때는 `POST /api/ai/run`이 호출되지 않는다
  - `AI-ADM-27.2` 첫 번째 카드가 거절 선택 상태로 표시된다
  - `AI-ADM-27.3` 두 번째 카드까지 결정하면 `POST /api/ai/run`이 `{ conversationId, approvals: [{ approvalId: "appr-a", approved: false }, { approvalId: "appr-b", approved: true }] }`로 1회 호출된다
  - `AI-ADM-27.4` `revisions_restore` 완료에 따라 `api.invalidate`가 `"revisions"`, `"entries"` 범위로 1회 호출된다

</details>

<details>
<summary><strong><code>AI-ADM-28</code></strong> 승인을 기다리는 동안 새 메시지를 보내면 기존 승인 카드를 거절로 정리하고 새 메시지로 대화를 이어 간다</summary>

- **전제**: 현재 대화에 `approval-requested` 상태의 승인 상자 1건이 떠 있고 배지 건수가 `1`인 유휴 상태다
- **행동**: 승인·거절 버튼을 누르지 않고 입력칸에 `"그 대신 제목만 바꿔 줘"`를 입력해 전송한다
- **결과**:
  - `AI-ADM-28.1` `POST /api/ai/run`이 `{ conversationId, message: "그 대신 제목만 바꿔 줘" }` 본문으로 호출된다
  - `AI-ADM-28.2` 기존 미응답 승인 상자가 거절됨 상태로 정리된다
  - `AI-ADM-28.3` 상태 줄·사이드바 배지가 `undefined`로 내려간다
  - `AI-ADM-28.4` 새 응답이 도착하면 대화 스레드에 이어서 표시된다

</details>

<details>
<summary><strong><code>AI-ADM-29</code></strong> 상태 줄 Monti 팝업은 단일 플로팅 패널로 열리고 지난 대화를 선택해 전환할 수 있다</summary>

- **전제**: 저장된 대화 2건이 있고 `StatusBarFloating`이 호스트하는 상태 줄 `Monti` 팝업을 연 상태다
- **행동**: 팝업의 지난 대화 목록에서 두 번째 대화를 고른다
- **결과**:
  - `AI-ADM-29.1` 팝업 DOM에 `[data-slot="floating-panel"]`이 중첩 없이 정확히 1개만 존재한다
  - `AI-ADM-29.2` `conversations.get`이 선택한 대화 ID로 호출된다
  - `AI-ADM-29.3` 선택한 대화의 메시지가 팝업 스레드에 표시된다

</details>

<details>
<summary><strong><code>AI-ADM-30</code></strong> 상태 줄 Monti 팝업에서 크게 보기를 누르면 에이전트 페이지로 이동하고 팝업을 닫는다</summary>

- **전제**: `StatusBarFloating`이 호스트하는 상태 줄 `Monti` 팝업이 열려 있다
- **행동**: 팝업의 `크게 보기` 버튼을 누른다
- **결과**:
  - `AI-ADM-30.1` `api.navigate("/p/ai/agent")`가 호출된다
  - `AI-ADM-30.2` 팝업의 `onClose` 콜백이 호출된다

</details>

<details>
<summary><strong><code>AI-ADM-31</code></strong> 에이전트 페이지에서 대화 목록 항목을 선택하면 저장된 메시지를 불러와 표시한다</summary>

- **전제**: `conversations.list`가 `"첫 번째 대화"`와 `"두 번째 대화"` 2건을 돌려주고 `에이전트` 페이지가 열려 있다
- **행동**: 목록에서 `"두 번째 대화"`를 클릭한다
- **결과**:
  - `AI-ADM-31.1` `conversations.get`이 `"두 번째 대화"` ID로 호출된다
  - `AI-ADM-31.2` `"두 번째 대화"`의 저장된 메시지가 스레드에 표시된다

</details>

<details>
<summary><strong><code>AI-ADM-32</code></strong> 에이전트 페이지에서 확인 창을 거쳐 대화를 삭제할 수 있다</summary>

- **전제**: `conversations.list`가 `"첫 번째 대화"`와 `"두 번째 대화"` 2건을 돌려주고 `"두 번째 대화"`가 선택되어 있다
- **행동**: `"두 번째 대화"`의 삭제 버튼을 눌러 열린 확인 창에서 삭제를 확정한다
- **결과**:
  - `AI-ADM-32.1` 확인 창을 확정하기 전에는 `conversations.delete`가 호출되지 않는다
  - `AI-ADM-32.2` 확정 시 `conversations.delete({ id })`가 호출된다
  - `AI-ADM-32.3` 목록에서 `"두 번째 대화"`가 사라진다
  - `AI-ADM-32.4` 활성 대화 선택이 비워져 빈 새 대화 상태가 된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>AI-ADM-33</code></strong> 과거에 쓰기 도구가 완료된 대화를 다시 열어도 캐시를 다시 무효화하지 않는다</summary>

- **전제**: `conversations.get`이 이미 완료된 승인 쓰기 도구(`entries_publish`, `state: "output-available"`, `approval: { id: "appr-old", approved: true }`)를 포함한 과거 대화를 돌려준다
- **행동**: `에이전트` 페이지에서 그 과거 대화를 선택해 연다
- **결과**:
  - `AI-ADM-33.1` 과거 대화의 도구 실행 결과와 메시지가 표시된다
  - `AI-ADM-33.2` `api.invalidate`는 호출되지 않는다

</details>

<details>
<summary><strong><code>AI-ADM-34</code></strong> 승인이나 거절 요청이 진행되는 동안 중복 클릭과 반대 버튼과 새 메시지 전송을 막는다</summary>

- **전제**: 대화에 `approval-requested` 승인 상자가 떠 있고, `POST /api/ai/run` 응답이 보류된 상태다
- **행동**: `승인` 버튼을 누른 직후 `승인` 버튼과 `거절` 버튼의 상태 및 입력칸 전송 가능 여부를 확인하고, 입력칸에 글을 넣어 전송을 시도한다
- **결과**:
  - `AI-ADM-34.1` 승인 요청이 진행되는 동안 승인 상자의 `승인`·`거절` 버튼이 모두 비활성화된다
  - `AI-ADM-34.2` 진행 중에 새 메시지를 전송하려 해도 무시된다
  - `AI-ADM-34.3` `POST /api/ai/run`은 1회만 호출된다

</details>

<details>
<summary><strong><code>AI-ADM-35</code></strong> 승인 제출 후 서버에서 실행이 실패하면 서버 저장 상태와 다시 맞춰 이미 반영된 승인을 다시 보내지 않는다</summary>

- **전제**: `approval-requested` 승인 상자(`approval.id: "appr-1"`)에서 `승인`을 눌렀을 때 `POST /api/ai/run`이 서버 선저장 뒤 SSE 오류로 실패하고, 직후 재조회한 `conversations.get`은 해당 도구 파트를 선저장된 `approval-responded`(`approved: true`) 상태로 돌려준다
- **행동**: 승인 상자에서 `승인` 버튼을 누른다
- **결과**:
  - `AI-ADM-35.1` 오류 안내가 표시된다
  - `AI-ADM-35.2` `conversations.get`이 호출되어 서버 상태와 동기화된다
  - `AI-ADM-35.3` 해당 승인 상자가 `pending` 상태로 되돌아가지 않는다
  - `AI-ADM-35.4` 상태 줄과 사이드바 배지가 `undefined`가 된다
  - `AI-ADM-35.5` `api.invalidate`는 호출되지 않는다
  - `AI-ADM-35.6` `"appr-1"`을 담은 `POST /api/ai/run` 호출은 최초 1회뿐이다

</details>

<details>
<summary><strong><code>AI-ADM-57</code></strong> 승인한 도구가 실행 오류로 끝나고 스트림이 정상 종료하면 캐시를 무효화하지 않는다</summary>

- **전제**: `entries_publish` 승인 상자(`approval.id: "appr-err"`)에서 `승인`을 눌렀을 때 후속 `POST /api/ai/run` 스트림이 검토 버전 불일치로 인한 `tool-output-error` 청크와 `"발행에 실패했어요"` 텍스트를 보내고 정상 종료한다
- **행동**: 승인 상자에서 `승인` 버튼을 누르고 스트림이 끝날 때까지 기다린다
- **결과**:
  - `AI-ADM-57.1` 대화에 도구 실행 오류 상태가 표시된다
  - `AI-ADM-57.2` 후속 응답 `"발행에 실패했어요"`가 표시된다
  - `AI-ADM-57.3` `api.invalidate`는 호출되지 않는다
  - `AI-ADM-57.4` `"appr-err"`을 담은 `POST /api/ai/run` 호출은 1회뿐이다

</details>

<details>
<summary><strong><code>AI-ADM-58</code></strong> 응답을 멈춘 직후 서버 잠금이 아직 남아 충돌이 나면 입력을 보존하고 잠금이 풀린 뒤 같은 대화에서 다시 보낼 수 있다</summary>

- **전제**: 첫 `POST /api/ai/run` 스트림이 열린 상태에서 멈춘 직후, 두 번째 `POST /api/ai/run`은 서버 잠금 잔류로 `409 CONFLICT`를 반환하고(직후 `conversations.get`에도 새 메시지는 미저장), 세 번째 `POST /api/ai/run`은 `"정리된 응답"`을 반환한다
- **행동**: `멈추기`를 누른 뒤 `"다시 물어볼게"`를 전송해 `409` 충돌을 확인하고, 입력칸에 복구된 글을 다시 전송한다
- **결과**:
  - `AI-ADM-58.1` `409 CONFLICT` 실패 후 오류 안내가 표시된다
  - `AI-ADM-58.2` 입력칸에 `"다시 물어볼게"`가 보존된다
  - `AI-ADM-58.3` 다시 전송하면 `{ conversationId: 기존 대화 ID, message: "다시 물어볼게" }` 본문으로 `POST /api/ai/run`이 호출된다
  - `AI-ADM-58.4` 재전송 후 `"정리된 응답"`이 스레드에 표시된다

</details>

<details>
<summary><strong><code>AI-ADM-54</code></strong> 원래 스트림이 아직 끝나지 않았을 때 먼저 도착한 승인 카드는 스트림이 끝날 때까지 전송되지 않는다</summary>

- **전제**: `POST /api/ai/run` SSE 스트림에서 첫 번째 승인 카드(`appr-1`)가 먼저 도착했지만 스트림과 두 번째 승인 카드(`appr-2`)가 아직 끝나지 않고 열려 있다
- **행동**: 첫 번째 스트림이 열려 있는 동안 첫 번째 승인 카드의 버튼 상태를 확인한 뒤, 두 번째 승인 카드가 도착하고 첫 스트림이 끝난 다음 두 카드를 차례로 승인한다
- **결과**:
  - `AI-ADM-54.1` 첫 스트림이 열려 있는 동안 먼저 도착한 승인 카드의 `승인`·`거절` 버튼이 비활성화된다
  - `AI-ADM-54.2` 첫 스트림이 끝나기 전에는 후속 `POST /api/ai/run`이 호출되지 않는다
  - `AI-ADM-54.3` 첫 스트림이 끝나고 두 카드를 모두 승인하면 `{ conversationId, approvals: [{ approvalId: "appr-1", approved: true }, { approvalId: "appr-2", approved: true }] }`로 후속 `POST /api/ai/run`이 1회 호출된다

</details>

<details>
<summary><strong><code>AI-ADM-55</code></strong> 승인 제출이 서버 반영 전에 실패하면 다시 승인하거나 거절할 수 있게 돌아온다</summary>

- **전제**: `approval-requested` 승인 상자에서 `승인`을 눌렀을 때 첫 `POST /api/ai/run`이 서버 저장 전 충돌(`409 CONFLICT`)로 실패하고, 직후 재조회한 `conversations.get`은 해당 도구 파트를 여전히 `approval-requested` 상태로 돌려주며, 두 번째 `POST /api/ai/run` 승인 제출은 성공한다
- **행동**: 승인 상자에서 `승인` 버튼을 눌러 실패를 확인한 뒤 다시 `승인` 버튼을 누른다
- **결과**:
  - `AI-ADM-55.1` 첫 실패 뒤 오류 안내가 표시된다
  - `AI-ADM-55.2` `conversations.get` 재동기화 후 승인 상자가 `pending` 상태로 유지된다
  - `AI-ADM-55.3` 다시 `승인`을 누르면 `POST /api/ai/run`이 같은 `approvalId`로 재전송되어 완료된다

</details>

<details>
<summary><strong><code>AI-ADM-56</code></strong> 새 대화를 만드는 동안 중복 전송을 막아 대화와 실행을 한 번씩만 호출한다</summary>

- **전제**: 기본 AI 설정이 되어 있고 새 대화 화면에서 `conversations.create` 응답이 보류된 상태다
- **행동**: 메시지를 입력해 전송한 직후 `conversations.create`가 끝나기 전에 같은 입력칸에서 다시 전송을 시도하고, 이어서 생성 응답을 완료한다
- **결과**:
  - `AI-ADM-56.1` `conversations.create`가 진행되는 동안 입력칸 전송이 비활성화된다
  - `AI-ADM-56.2` `conversations.create`는 1회만 호출된다
  - `AI-ADM-56.3` `POST /api/ai/run`은 1회만 호출된다

</details>

<details>
<summary><strong><code>AI-ADM-36</code></strong> 응답이 흐르는 중인 대화는 삭제할 수 없다</summary>

- **전제**: `에이전트` 페이지에서 선택한 대화의 `POST /api/ai/run` 스트림이 아직 진행 중이다
- **행동**: 대화 목록에서 현재 실행 중인 대화의 삭제 버튼 상태를 확인한다
- **결과**:
  - `AI-ADM-36.1` 실행 중인 대화의 삭제 버튼이 비활성화된다
  - `AI-ADM-36.2` `conversations.delete`가 호출되지 않는다

</details>

<details>
<summary><strong><code>AI-ADM-37</code></strong> 대화 삭제 중 중복 요청을 막고 충돌로 실패해도 목록을 유지한 채 다시 삭제할 수 있다</summary>

- **전제**: `에이전트` 페이지에서 `"삭제할 대화"`의 삭제 확인 창을 열었고, 첫 `conversations.delete` 호출은 보류되었다가 다른 탭 실행 충돌인 `409 CONFLICT`로 실패하고, 두 번째 `conversations.delete` 호출은 성공한다
- **행동**: 확인 창에서 삭제 확정 버튼을 연속으로 두 번 눌러 실패를 확인한 뒤, 다시 삭제 확인 창을 열어 확정한다
- **결과**:
  - `AI-ADM-37.1` 첫 삭제 진행 중에는 `conversations.delete`가 1회만 호출된다
  - `AI-ADM-37.2` `409 CONFLICT` 실패 후 오류 안내가 표시된다
  - `AI-ADM-37.3` 실패 후에도 `"삭제할 대화"`가 목록에 그대로 남아 있다
  - `AI-ADM-37.4` 다시 삭제를 확정하면 `"삭제할 대화"`가 목록에서 제거된다

</details>

<details>
<summary><strong><code>AI-ADM-38</code></strong> 다른 대화 삭제 응답을 기다리는 동안 새로 선택한 대화는 삭제 완료 뒤에도 유지된다</summary>

- **전제**: `"대화 1"`과 `"대화 2"`가 있고 `"대화 1"`의 삭제 확인 창에서 삭제를 확정해 `conversations.delete` 요청이 진행 중인 상태다
- **행동**: 삭제 응답이 끝나기 전에 목록에서 `"대화 2"`를 클릭하고, 이어서 보류 중이던 `"대화 1"`의 삭제 응답을 완료한다
- **결과**:
  - `AI-ADM-38.1` `"대화 1"`은 목록에서 사라진다
  - `AI-ADM-38.2` 현재 선택된 대화는 `"대화 2"`로 그대로 유지된다

</details>

<details>
<summary><strong><code>AI-ADM-39</code></strong> 대화를 빠르게 전환해도 이전 대화의 늦은 상세 응답이 새 대화를 덮어쓰지 않는다</summary>

- **전제**: `"대화 A"`의 `conversations.get` 요청이 보류되어 있고, `"대화 B"`의 `conversations.get` 응답은 `"B의 메시지"`로 먼저 완료된다
- **행동**: `"대화 A"`를 클릭한 직후 `"대화 B"`를 클릭하고, 그 뒤에 보류 중이던 `"대화 A"`의 성공 응답(`"A의 메시지"`)을 완료한다
- **결과**:
  - `AI-ADM-39.1` 스레드에는 `"B의 메시지"`가 표시된다
  - `AI-ADM-39.2` `"A의 메시지"`는 스레드에 표시되지 않는다

</details>

<details>
<summary><strong><code>AI-ADM-53</code></strong> 대화를 빠르게 전환해도 이전 대화의 늦은 조회 실패가 새 대화를 오류 화면으로 바꾸지 않는다</summary>

- **전제**: `"대화 A"`의 `conversations.get` 요청이 보류되어 있고, `"대화 B"`의 `conversations.get` 응답은 `"B의 메시지"`로 먼저 완료된다
- **행동**: `"대화 A"`를 클릭한 직후 `"대화 B"`를 클릭하고, 그 뒤에 보류 중이던 `"대화 A"`의 요청을 `500 INTERNAL_ERROR`로 실패시킨다
- **결과**:
  - `AI-ADM-53.1` 스레드에 `"B의 메시지"`가 그대로 유지된다
  - `AI-ADM-53.2` 스레드 영역에 조회 오류 안내가 표시되지 않는다

</details>

<details>
<summary><strong><code>AI-ADM-40</code></strong> 공백만 입력하면 대화를 만들거나 실행 요청을 보내지 않는다</summary>

- **전제**: 기본 AI 설정이 되어 있고 새 대화 화면이 열려 있다
- **행동**: 입력칸에 공백과 줄바꿈(`"   \n  "`)만 입력하고 전송을 시도한다
- **결과**:
  - `AI-ADM-40.1` 전송 버튼이 비활성화된다
  - `AI-ADM-40.2` `conversations.create`가 호출되지 않는다
  - `AI-ADM-40.3` `POST /api/ai/run`이 호출되지 않는다

</details>

<details>
<summary><strong><code>AI-ADM-41</code></strong> 새 대화 생성이 실패하면 실행 요청을 보내지 않고 입력하던 글을 유지한 채 안전한 오류를 안내한다</summary>

- **전제**: 새 대화 화면에서 `conversations.create`가 비밀값 `"sk-create-secret"`이 포함된 `500 INTERNAL_ERROR`로 실패한다
- **행동**: `"발행 일정 정리해 줘"`를 입력해 전송한다
- **결과**:
  - `AI-ADM-41.1` `POST /api/ai/run`은 호출되지 않는다
  - `AI-ADM-41.2` 입력칸에 `"발행 일정 정리해 줘"`가 그대로 남아 있다
  - `AI-ADM-41.3` 안전한 오류 안내가 표시된다
  - `AI-ADM-41.4` 화면 어디에도 `"sk-create-secret"`이 노출되지 않는다

</details>

<details>
<summary><strong><code>AI-ADM-42</code></strong> 대화 생성 뒤 실행 요청이 서버 저장 전에 HTTP 오류로 실패하면 입력을 복구하고 재시도 시 같은 대화를 재사용한다</summary>

- **전제**: 새 대화 화면에서 `conversations.create`는 새 대화(`conv-1`)를 만들고, 첫 `POST /api/ai/run`은 메시지 미저장 상태에서 비표준 HTML 본문(`<html>sk-run-secret</html>`)을 담은 `500` 응답으로 실패하며(직후 `conversations.get`도 빈 메시지 목록을 돌려준다), 두 번째 `POST /api/ai/run`은 정상 응답을 돌려준다
- **행동**: `"요약해 줘"`를 전송해 실패를 확인한 뒤 입력칸에 복구된 글을 다시 전송한다
- **결과**:
  - `AI-ADM-42.1` 실패 후 입력칸에 `"요약해 줘"`가 복구된다
  - `AI-ADM-42.2` 안전한 오류 안내가 표시된다
  - `AI-ADM-42.3` 화면 어디에도 `"sk-run-secret"`이나 `"<html>"` 원문이 노출되지 않는다
  - `AI-ADM-42.4` 재전송 시 `conversations.create`는 추가로 호출되지 않는다
  - `AI-ADM-42.5` 재전송 시 같은 `conversationId: "conv-1"`로 `POST /api/ai/run`이 호출된다

</details>

<details>
<summary><strong><code>AI-ADM-43</code></strong> 서버가 메시지를 저장한 뒤 SSE 스트림 오류가 나면 입력을 중복 복구하지 않고 서버 상세로 스레드를 교체한다</summary>

- **전제**: 기존 대화(`conv-1`)에서 `POST /api/ai/run`이 HTTP `200` SSE 스트림으로 시작해 `{ type: "error", errorText: "AI 응답을 만드는 중 오류가 났습니다" }` 청크로 실패하고, 직후 `conversations.get`은 방금 보낸 사용자 메시지 `"초안 다듬어 줘"`와 서버가 정리한 안내 메시지 `"이전 기록 동기화됨"`을 포함한 저장 상세를 돌려준다
- **행동**: `"초안 다듬어 줘"`를 입력해 전송한다
- **결과**:
  - `AI-ADM-43.1` 오류 안내가 표시된다
  - `AI-ADM-43.2` `conversations.get`이 `"conv-1"`로 호출된다
  - `AI-ADM-43.3` 서버 상세의 `"이전 기록 동기화됨"`과 `"초안 다듬어 줘"`(1회)로 스레드가 교체된다
  - `AI-ADM-43.4` 이미 저장된 `"초안 다듬어 줘"`가 입력칸에 다시 채워지지 않는다

</details>

<details>
<summary><strong><code>AI-ADM-44</code></strong> 대화 목록을 불러오지 못하면 오류 안내와 다시 시도 버튼을 보여 주고 재시도로 복구된다</summary>

- **전제**: 첫 `conversations.list` 호출이 실패하고, 두 번째 호출은 `"복구된 대화"` 1건을 돌려준다
- **행동**: `에이전트` 페이지를 열어 오류를 확인한 뒤 목록의 `다시 시도` 버튼을 누른다
- **결과**:
  - `AI-ADM-44.1` 대화 목록 영역에 오류 안내가 표시된다
  - `AI-ADM-44.2` 대화 목록 영역에 `다시 시도` 버튼이 표시된다
  - `AI-ADM-44.3` `다시 시도`를 누르면 `"복구된 대화"`가 목록에 표시된다

</details>

<details>
<summary><strong><code>AI-ADM-45</code></strong> 선택한 대화 상세를 불러오지 못하면 오류 안내와 다시 시도 버튼을 보여 주고 재시도로 복구된다</summary>

- **전제**: `conversations.list`는 `"기존 대화"` 1건을 돌려주지만, 첫 `conversations.get` 호출이 실패하고 두 번째 호출은 `"저장된 응답"` 메시지를 돌려준다
- **행동**: `"기존 대화"`를 선택해 오류를 확인한 뒤 `다시 시도` 버튼을 누른다
- **결과**:
  - `AI-ADM-45.1` 스레드 영역에 오류 안내가 표시된다
  - `AI-ADM-45.2` 스레드 영역에 `다시 시도` 버튼이 표시된다
  - `AI-ADM-45.3` `다시 시도`를 누르면 `"저장된 응답"`이 스레드에 표시된다

</details>

---

## 4. 순수 계산 규칙 (`src/admin/model/`)

### 핵심 요구사항

<details>
<summary><strong><code>AI-ADM-46</code></strong> 저장된 API 키 목록에서 AI 플러그인이 등록한 서비스의 키만 추려 낸다</summary>

- **전제**: `service`가 `"openai"`, `"github"`, `"anthropic"`, `"google"`, `"resend"`, `"openrouter"`인 키 6건과, `"github"`·`"resend"`만 다른 플러그인이 등록한 서비스 목록이 주어진다
- **행동**: `filterAiKeys(keys, services)`를 호출한다
- **결과**:
  - `AI-ADM-46.1` 반환된 목록에는 `"openai"`, `"anthropic"`, `"google"`, `"openrouter"` 4건만 원래 순서대로 포함된다

</details>

<details>
<summary><strong><code>AI-ADM-47</code></strong> 메시지 목록에서 아직 답하지 않은 도구 승인 요청만 추출한다</summary>

- **전제**: `approval-requested` 파트 2건, `approval-responded` 파트 1건, `output-available` 파트 1건, `output-denied` 파트 1건, `output-error` 파트 1건, 일반 `text` 파트가 섞인 `UIMessage[]`가 주어진다
- **행동**: `pendingApprovals(messages)`를 호출한다
- **결과**:
  - `AI-ADM-47.1` `state === "approval-requested"`이고 유효한 `approval.id`가 있는 2건만 순서대로 반환된다

</details>

<details>
<summary><strong><code>AI-ADM-48</code></strong> 도구 이름으로 표시 제목과 위험 작업 여부를 계산한다</summary>

- **전제**: 읽기 도구(`entries_list`, `data_export`), 일반 쓰기 도구(`entries_move`, `entries_publish`, `folders_create`, `revisions_restore`), 위험 쓰기 도구(`trash_move`, `trash_delete`, `entries_unpublish`, `revisions_delete`)가 주어진다
- **행동**: 각 도구 이름에 대해 `"ko"`와 `"en"`으로 `describeToolCall(name, language)`를 호출한다
- **결과**:
  - `AI-ADM-48.1` `trash_move`, `trash_delete`, `entries_unpublish`, `revisions_delete`는 `danger: true`를 반환한다
  - `AI-ADM-48.2` `entries_list`, `data_export`, `entries_move`, `entries_publish`, `folders_create`, `revisions_restore`는 `danger: false`를 반환한다
  - `AI-ADM-48.3` `"ko"`와 `"en"` 각각에서 비어 있지 않은 표시 제목을 반환한다
  - `AI-ADM-48.4` `entries_move`의 한국어 제목과 질문은 `"글 이동"`, `"글을 이동할까요?"`이고 영어 제목과 질문은 `"Move the entries"`, `"Move the entries?"`이다

</details>

<details>
<summary><strong><code>AI-ADM-49</code></strong> 승인 완료된 쓰기 도구 이름으로 무효화할 CMS 캐시 범위를 계산한다</summary>

- **전제**: `entries_update`, `entries_move`, `entries_publish`, `folders_create`, `trash_move`, `trash_restore`, `trash_delete`, `revisions_restore`, `data_import`, `custom_sync`가 주어진다
- **행동**: 각 도구 이름에 대해 `invalidationScopesForTool(name)`를 호출한다
- **결과**:
  - `AI-ADM-49.1` `entries_update`와 `entries_move`는 `["entries"]`, `folders_create`는 `["folders"]`, `custom_sync`는 `["custom"]`을 반환한다
  - `AI-ADM-49.2` `entries_publish`는 `["entries", "revisions"]`를 반환한다
  - `AI-ADM-49.3` `trash_move`와 `trash_restore`는 `["trash", "entries", "folders", "media"]`를, `trash_delete`는 `["trash", "entries", "folders", "media", "revisions"]`를 반환한다
  - `AI-ADM-49.4` `revisions_restore`는 `["revisions", "entries"]`를 반환한다
  - `AI-ADM-49.5` `data_import`는 `["entries", "folders", "media", "templates", "revisions"]`를 반환한다

</details>

<details>
<summary><strong><code>AI-ADM-50</code></strong> 제목이 비어 있는 대화에는 첫 사용자 메시지나 기본 이름을 표시한다</summary>

- **전제**: 저장된 제목이 있는 대화, 제목이 `""`이고 첫 사용자 메시지가 있는 대화, 제목도 메시지도 없는 대화가 주어진다
- **행동**: 각 경우에 대해 `"ko"`와 `"en"`으로 `conversationTitle(summary, messages, language)`를 호출한다
- **결과**:
  - `AI-ADM-50.1` 저장된 제목이 비어 있지 않으면 그 제목을 그대로 반환한다
  - `AI-ADM-50.2` 제목이 비어 있으면 첫 사용자 메시지를 정리한 제목을 반환한다
  - `AI-ADM-50.3` 제목과 메시지가 모두 비어 있으면 `"ko"`에서 `"새 대화"`, `"en"`에서 `"New chat"`을 반환한다

</details>

<details>
<summary><strong><code>AI-ADM-51</code></strong> 첫 메시지에서 대화 제목을 만들 때 공백과 줄바꿈을 정리하고 길이를 제한한다</summary>

- **전제**: 앞뒤 공백과 줄바꿈이 섞인 짧은 글과 48자를 넘는 긴 글이 주어진다
- **행동**: 각 문자열로 `deriveConversationTitle(text)`를 호출한다
- **결과**:
  - `AI-ADM-51.1` 앞뒤 공백과 줄바꿈이 공백 하나로 정리된다
  - `AI-ADM-51.2` 48자를 넘기면 48자 이내로 줄이고 말줄임표(`…`)를 붙인다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>AI-ADM-52</code></strong> AI 클라이언트 오류와 실행 HTTP 오류와 일반 오류를 코드별 안전한 안내 문구로 바꾸고 원문이나 비밀값을 노출하지 않는다</summary>

- **전제**: `BAD_REQUEST`, `UNAUTHORIZED`, `NOT_FOUND`, `CONFLICT`, `PAYLOAD_TOO_LARGE`, `INTERNAL_ERROR` 코드를 가진 `AiClientError`, 상태 코드 `401`·`409`·`413`·`500`과 HTML/비밀값(`"<html>sk-api-call-secret</html>"`)을 담은 실행 HTTP 오류, 비밀값(`"sk-ant-raw-secret"`)을 담은 일반 `Error`가 주어진다
- **행동**: 각 오류에 대해 `"ko"`와 `"en"`으로 `formatAiError(error, language)`를 호출한다
- **결과**:
  - `AI-ADM-52.1` 각 오류 코드·상태 코드에 맞는 한국어·영어 고정 안내 문구가 반환된다
  - `AI-ADM-52.2` 모든 반환 문자열에 `"sk-api-call-secret"`, `"sk-ant-raw-secret"`, `"<html>"` 같은 원문 예외 메시지가 포함되지 않는다

</details>
