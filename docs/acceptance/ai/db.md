# `db/` 인수 조건

[`docs/refactor/ai.md`](../../refactor/ai.md) 3절(데이터베이스 구조 `ai` 스키마)과 5절(`db/migrations/0001-initial.ts`)의 인수 조건이다.

| 대상 | 하는 일 | 주요 거절 |
|---|---|---|
| `0001-initial` | `search_path`를 바꾸지 않고 전용 `ai` 스키마에 고정 테이블 3개(`settings`, `conversations`, `messages`)와 기본 설정 행을 만들고, 코어 `public.api_keys` 및 대화→메시지 외래 키(`SET NULL`·`CASCADE`)를 연결한다 | `settings` 다중 행(`23505`), 대화 내 메시지 순번 중복(`23505`) 저장 금지 |
| `0002-model-target` | 기존 기본 모델의 대상 공급자·주소를 현재 저장된 AI 키에서 채운다. 기존 키 ID·모델 원문과 대화는 변경하지 않는다 | 없음(이미 바뀌어 있던 과거 연결 대상은 추론하지 않는다) |

---

## 1. 초기 스키마 (`0001-initial`)

### 핵심 요구사항

<details>
<summary><strong><code>AI-SCH-1</code></strong> 첫 마이그레이션이 <code>ai</code> 스키마에 3개 고정 테이블과 기본 설정 행을 만든다</summary>

- **전제**: 코어 마이그레이션(`@monti-cms/core`)이 적용된 데이터베이스가 있다
- **행동**: `migrate(db, "@monti-cms/ai", [initial])`을 실행한다
- **결과**:
  - `AI-SCH-1.1` `ai` 스키마의 테이블 목록이 정확히 `conversations`, `messages`, `settings` 3개이다
  - `AI-SCH-1.2` `ai.settings` 테이블에 `id`(`boolean`), `key_id`(`text`), `model`(`text`) 열이 있다
  - `AI-SCH-1.3` `ai.conversations` 테이블에 `id`(`uuid`), `title`(`text`), `created_at`(`timestamp with time zone`), `updated_at`(`timestamp with time zone`) 열이 있다
  - `AI-SCH-1.4` `ai.messages` 테이블에 `id`(`uuid`), `conversation_id`(`uuid`), `position`(`integer`), `role`(`text`), `parts`(`jsonb`), `created_at`(`timestamp with time zone`) 열이 있다
  - `AI-SCH-1.5` `ai.settings`에 `id = true`, `key_id = null`, `model = null`인 기본 행 하나가 들어 있다
  - `AI-SCH-1.6` 실행 전후 DB의 `search_path`가 그대로 유지된다
  - `AI-SCH-1.7` `migrations`에 `("@monti-cms/ai", "0001-initial")`이 기록된다

</details>

<details>
<summary><strong><code>AI-SCH-2</code></strong> 저장된 API 키를 지우면 설정의 키 선택이 비워진다</summary>

- **전제**: `0001-initial`이 적용된 DB에 `api_keys` 행 하나가 있고 `ai.settings`의 `key_id`가 그 키를 가리키고 있다
- **행동**: `api_keys`에서 해당 키 행을 삭제한다
- **결과**:
  - `AI-SCH-2.1` `ai.settings` 행의 `key_id`가 `null`이다

</details>

<details>
<summary><strong><code>AI-SCH-3</code></strong> 대화를 지우면 그 대화의 메시지도 함께 지워진다</summary>

- **전제**: `0001-initial`이 적용된 DB에 대화 두 개가 있고 각 대화마다 `position = 0`인 `ai.messages` 행이 하나씩 있다
- **행동**: `ai.conversations`에서 첫 번째 대화 행을 삭제한다
- **결과**:
  - `AI-SCH-3.1` `ai.messages`에 두 번째 대화의 메시지 행만 남는다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>AI-SCH-4</code></strong> 설정 행은 하나만 저장할 수 있다</summary>

- **전제**: `0001-initial`이 적용되어 `ai.settings`에 기본 행 하나가 있다
- **행동**: `ai.settings`에 `id = false`인 두 번째 행을 직접 삽입한다
- **결과**:
  - `AI-SCH-4.1` DB 고유 제약 오류(`23505`)로 실패한다
  - `AI-SCH-4.2` `ai.settings` 테이블에 행이 하나만 남는다

</details>

<details>
<summary><strong><code>AI-SCH-5</code></strong> 같은 대화 안에 같은 순번의 메시지를 두 번 저장할 수 없다</summary>

- **전제**: `0001-initial`이 적용된 DB에 대화 하나와 `position = 0`인 메시지가 있다
- **행동**: 같은 `conversation_id`와 `position = 0`으로 두 번째 메시지를 직접 삽입한다
- **결과**:
  - `AI-SCH-5.1` DB 고유 제약 오류(`23505`)로 실패한다

</details>

## 2. 기본 모델의 연결 대상 (`0002-model-target`)

<details>
<summary><strong><code>AI-SCH-6</code></strong> 기존 기본 AI 모델의 연결 대상을 보존하는 마이그레이션을 적용한다</summary>

- **전제**: `0001-initial`을 적용한 DB에 공식 공급자 또는 주소를 가진 AI 키·기본 모델이 있고, 모델이 없는 키·삭제된 키·비-AI 서비스로 바뀐 키의 경우도 각각 준비되어 있다
- **행동**: 새 `0002-model-target` 마이그레이션을 적용하고 다시 실행한다
- **결과**:
  - `AI-SCH-6.1` 기존 설정의 키 ID·모델 원문과 대화·메시지는 변경되지 않는다
  - `AI-SCH-6.2` 유효한 AI 키와 모델이 있는 기존 행에 현재 저장된 `service`와 정규화된 `base_url`이 모델의 연결 대상으로 기록되며, 모델이 없거나 유효한 AI 키가 없는 행에는 연결 대상이 기록되지 않는다
  - `AI-SCH-6.3` `search_path`는 유지되고 `0002-model-target`은 한 번만 적용·기록된다

</details>
