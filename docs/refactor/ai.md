# `@monti-cms/ai` 개발 기준

이 문서는 `@monti-cms/ai`(`packages/ai`)를 개발할 때 따르는 기준이다. 코어의 계약(`Operation`, `Plugin`, `MontiError`, `transaction`, `withStoredKey`)은 [core.md](core.md)를 따른다. HTTP·쿠키 인증·SSE 전송은 `@monti-cms/http`([http.md](http.md))의 책임이며 이 패키지에 두지 않는다.

## 1. 경계와 원칙

판단 기준은 하나다. **"CMS의 `Operation`을 LLM 도구로 연결해 대화를 실행하고, 변경 작업은 사용자 승인을 거쳐 실행하며, 단발 값을 생성하는 순수 서버 엔진을 만드는 데 필요한가?"**

**`ai`가 하는 일**
- **코어 플러그인 연결 (`aiPlugin`)**: PostgreSQL `ai` 스키마 테이블 마이그레이션(`migrations`), 내장 AI 공급자 키 연결 확인(`keyServices`), 사이트별 도구 제외 목록(`exclude`)을 코어에 등록한다. AI 자체 기능을 CMS `Operation`(`Plugin.operations`)에 추가하지 않는다.
- **키·모델 설정 (`settings`, `models`)**: 코어의 `api_keys`(`monti.withStoredKey`)에 저장된 키로 내장 공급자(`openai`, `anthropic`, `google`, `openrouter`)의 모델 목록을 조회·캐시하고, 대화용·단발 생성용 키와 모델 선택 및 사이트 공통 지침을 관리한다.
- **CMS `Operation` → AI SDK 도구 자동 변환**: `monti.spec()`에서 `sensitive: true`가 아닌 모든 작업을 특정 이름 하드코딩 없이 자동으로 LLM 도구로 변환한다.
- **도구 호출 승인 · 재개 (`toolApproval`)**: AI SDK v7 표준 `toolApproval` 흐름을 그대로 사용한다. 읽기(`read`) 도구는 즉시 실행해 결과를 모델에 넘기고, 변경 작업(`write`·`effect`)은 모델이 호출한 시점에 실행을 일시정지해 승인 요청(`tool-approval-request`)을 내보낸다. 사용자가 승인·거절 응답(`approvals`)으로 대화를 재개하면 승인된 도구를 순서대로 실제 실행하고 호출별 결과를 모델에 전달해 대화를 이어 간다.
- **채팅 실행 스트림(`run`)과 단발 생성(`complete`)**: 멀티턴 대화 실행·승인 재개(`AsyncIterable` 이벤트 스트림, `AbortSignal` 중단)와, 대화 저장 및 도구 전송 없이 결과 하나만 바로 생성해 돌려주는 `complete`를 순수 TypeScript/JS 엔진(`startAi`)으로 제공한다.

**`ai`가 하지 않는 일**
- HTTP(`Request`·`Response`), 세션 쿠키 인증, 요청 본문 바이트 제한, HTTP 상태 코드·SSE 와이어 포맷 변환(`@monti-cms/http`가 담당).
- 별도 제안 테이블을 두어 실행 전 단계들을 대화 바깥에 쌓아 두거나 코어의 데이터 검증·트랜잭션·API 키 암호화 금고를 중복 구현하는 일(`@monti-cms/core`와 AI SDK `toolApproval`에 위임).
- 코어나 다른 플러그인의 특정 `Operation` 이름을 하드코딩해 임의로 차단하는 일.
- 관리자 화면 렌더링, 열린 글의 임시 수정 표시(`useDraft`), 답변 Markdown 화면 렌더링(`@monti-cms/admin`, `@monti-cms/mdx`).
- 서버 환경 변수(`OPENAI_API_KEY` 등) 암묵 조회(`packages/ai/env.d.ts`로 펜스 강제) 및 공개 API의 테스트 전용 가짜 공급자 노출.

## 2. 공개 API

```ts
import type { Database, Monti, Plugin, startMonti } from "@monti-cms/core";
import type { Kysely } from "kysely";

/** `startMonti`가 돌려주는 서버 엔진(`withStoredKey` 포함). */
export type StartedMonti = ReturnType<typeof startMonti>;

/** 코어 `Monti` 리소스 트리에서 자동 추출한 `<resource>.<action>` 및 `<resource>.*` 자동완성 후보(+ 타 플러그인 작업 문자열 허용). */
export type CoreResourceName = Exclude<keyof Monti, "spec" | "transaction" | "dryRun" | "onEvent">;
export type CoreOperationPath = {
	[K in CoreResourceName]: `${K}.${Extract<keyof Monti[K], string>}`;
}[CoreResourceName];
export type AiExcludeTarget = CoreOperationPath | `${CoreResourceName}.*` | (string & {});

export interface AiPluginOptions {
	/** LLM 도구 노출과 실행에서 제외할 `<resource>.<action>` 또는 `<resource>.*` 목록. */
	exclude?: readonly AiExcludeTarget[];
}

export interface StartAiOptions {
	db: Kysely<Database>;
	monti: StartedMonti;
}

export interface UpdateAiSettingsInput {
	chatKeyId?: string | null;
	chatModel?: string | null;
	completionKeyId?: string | null;
	completionModel?: string | null;
	instructions?: string;
}

export interface ToolApprovalDecision {
	approvalId: string;
	approved: boolean;
	reason?: string;
}

export type AiRunInput =
	| { conversationId: string; message: string; signal?: AbortSignal }
	| { conversationId: string; approvals: readonly ToolApprovalDecision[]; signal?: AbortSignal };

export interface MontiAi {
	settings: {
		get(): Promise<AiSettings>;
		update(input: UpdateAiSettingsInput): Promise<AiSettings>;
	};
	models: {
		list(input: { keyId: string }): Promise<KeyModelsCache>;
		refresh(input: { keyId: string; signal?: AbortSignal }): Promise<KeyModelsCache>;
	};
	conversations: {
		list(): Promise<ConversationSummary[]>;
		create(input?: { title?: string }): Promise<ConversationSummary>;
		get(input: { id: string }): Promise<ConversationDetail>;
		delete(input: { id: string }): Promise<void>;
	};
	run(input: AiRunInput): AsyncIterable<AiRunEvent>;
	complete(input: {
		prompt: string;
		context?: Record<string, unknown>;
		schema?: Record<string, unknown>;
		signal?: AbortSignal;
	}): Promise<{ value: unknown }>;
}

export function aiPlugin(options?: AiPluginOptions): Plugin;
export function startAi(options: StartAiOptions): MontiAi;
```

- **조립과 옵션 전달**: `monti.config.ts`의 `plugins`에 `aiPlugin({ exclude })`(`name: "@monti-cms/ai"`)를 등록하고 서버에서 `startAi({ db, monti })`로 엔진을 만든다. `aiPlugin`은 반환하는 `Plugin` 인스턴스를 키로 `WeakMap<Plugin, AiPluginOptions>`에 옵션을 보관하며, `startAi`는 `monti.config.get()`의 `plugins` 배열에서 해당 인스턴스를 찾아 옵션을 읽는다(프로세스 내 다중 엔진·병렬 테스트 격리 보장).
- **오류 규격**: 도메인 거절 오류는 코어와 동일하게 `MontiError`(`BAD_REQUEST`, `NOT_FOUND`, `CONFLICT`, `FORBIDDEN`)를 던진다. `aiPlugin`이 `monti.config`에 등록되어 있지 않거나 `exclude`에 `monti.spec()`에 없는 이름이 적혀 있으면 메서드 실행 시 `MontiError("BAD_REQUEST")`로 거절한다.

## 3. 데이터베이스 구조 (`ai` 스키마)

코어의 고정 테이블은 `public` 스키마에 있다([core.md](core.md) 5절). `@monti-cms/ai` 마이그레이션(`0001-initial`)은 `search_path`를 변경하지 않고 스키마 한정 이름만 사용해 전용 스키마 `ai`에 아래 4개 테이블을 만들며(`public.api_keys(id)` 명시 참조), `ai.settings`에 초기 기본 행(`id = true`, `instructions = ""`)을 넣는다.

| 테이블 | 역할과 무결성 제약 |
|---|---|
| `ai.settings` | 단일 설정 행(`id = true`, 코어 `admin`과 동일한 `(true)` 표현식 고유 색인으로 두 번째 행 삽입을 `23505`로 차단). 대화용(`chat_key_id`, `chat_model`)·단발 생성용(`completion_key_id`, `completion_model`) 키/모델 선택과 공통 지침(`instructions`). 키 삭제 시 `ON DELETE SET NULL`로 키 열이 비워지며, 조회 시 키가 `null`이면 짝 모델도 `null`로 돌려준다 |
| `ai.key_models` | API 키별 모델 목록 캐시(`models`, `fetched_at`, `failed_at`). `public.api_keys(id) ON DELETE CASCADE` |
| `ai.conversations` | 대화(`title`, `created_at`, `updated_at`)와 소유권 토큰·만료(5분) 기반 실행 잠금(`run_id`, `run_started_at`) |
| `ai.messages` | 대화 안의 순서(`position`)별 AI SDK 메시지(`role`: `'user' \| 'assistant' \| 'tool'`, `content`: 텍스트·도구 호출·`tool-approval-request`·`tool-approval-response`·`tool-result`, `model`). `ai.conversations(id) ON DELETE CASCADE`, `UNIQUE (conversation_id, position)` |

```mermaid
erDiagram
  api_keys ||--o| ai_settings : "chat_key_id / completion_key_id (ON DELETE SET NULL)"
  api_keys ||--o| ai_key_models : "key_id (ON DELETE CASCADE)"
  ai_conversations ||--o{ ai_messages : "conversation_id (ON DELETE CASCADE)"

  ai_settings {
    boolean id PK
    text chat_key_id FK
    text chat_model
    text completion_key_id FK
    text completion_model
    text instructions
  }

  ai_key_models {
    text key_id PK,FK
    jsonb models
    timestamptz fetched_at
    timestamptz failed_at
  }

  ai_conversations {
    uuid id PK
    text title
    uuid run_id
    timestamptz run_started_at
    timestamptz created_at
    timestamptz updated_at
  }

  ai_messages {
    uuid id PK
    uuid conversation_id FK
    int position
    text role
    jsonb content
    text model
    timestamptz created_at
  }
```

## 4. 도구 변환과 승인 게이트 (`toolApproval`)

### 4.1 도구 노출 규칙

`monti.spec()`의 작업 목록에서 특정 작업 이름을 하드코딩해 차단하지 않고 아래 두 규칙으로만 LLM 도구를 구성한다. 제외된 작업은 모델이 이름을 추측해 호출하거나 이전 승인 요청을 재개하려 해도 실행을 차단한다.

1. **`spec.sensitive === true` 자동 제외**: 비밀번호·세션 토큰·API 키·업로드 티켓처럼 민감으로 표시된 작업은 코어든 외부 플러그인이든 자동으로 제외한다.
2. **`options.exclude` 사용자 제외**: 사이트 설정에 지정된 `<resource>.<action>` 또는 `<resource>.*` 작업을 제외한다.

- **이름·스키마 변환**: 공급자 도구 이름 규칙(`^[a-zA-Z0-9_-]{1,64}$`)에 맞춰 `<resource>.<action>`을 `<resource>_<action>`으로 매핑하고(변환 이름 충돌 시 초기화 오류), 입력 JSON Schema에서 내부 시드용 `__preset_id` 속성은 숨기며 실행 시에도 제거한다. 코어 내장 작업에는 한국어 기본 요약 설명을 붙이고, 외부 플러그인 작업(`read`·`write`·`effect`)은 코드 수정 없이 작업 이름과 입력 스키마만으로 도구화된다.

### 4.2 실행과 사용자 승인 (`read` 즉시 실행 · `write`/`effect` 승인 후 재개)

AI SDK v7의 `streamText` 내장 `toolApproval`과 `toolCallConcurrency: 1`을 사용한다.

- **읽기 (`kind === "read"`) → `toolApproval: "not-applicable"`**: 승인 절차 없이 `monti.<resource>.<action>(input)`을 즉시 호출해 결과를 모델에 넘긴다.
- **변경 작업 (`kind === "write" | "effect"`) → `toolApproval: "user-approval"`**:
  - 모델이 호출하면 실행하지 않고 어시스턴트 메시지에 `tool-approval-request`(호출별 고유 `approvalId`)를 기록한 뒤 해당 스텝에서 스트림을 마친다(같은 스텝에 함께 호출된 `read` 도구는 즉시 실행된다).
  - 호출자가 `ai.run({ conversationId, approvals })`로 각 대기 `approvalId`에 대한 승인·거절 결정을 보내면 대화를 재개한다.
    - 대기 중인 승인 요청이 없거나, 알 수 없는 `approvalId`·중복 `approvalId`·누락된 대기 `approvalId`가 있으면 `BAD_REQUEST`, 이미 응답된 `approvalId`면 `CONFLICT`로 거절한다.
    - 승인(`approved: true`)된 도구는 호출 순서대로(`toolCallConcurrency: 1`) `monti.<resource>.<action>(input)`을 실행한다. 성공 결과는 `tool-result`로, 코어 검증·충돌·외부 호출 실패는 `tool-error`로 해당 `toolCallId`에 개별 기록되어 모델에 전달되므로, 앞선 도구가 성공한 뒤 다음 도구가 실패해도 앞선 도구가 중복 실행되지 않고 모델이 오류를 받아 후속 안내나 재시도를 이어 간다.
    - 거절(`approved: false`)된 도구는 실행하지 않고 `execution-denied` 결과를 모델에 전달한다.
  - 대기 중인 `tool-approval-request`가 남아 있는 대화에 사용자가 승인 응답 대신 새 `message`(`ai.run({ conversationId, message })`)를 보내면, 미응답 승인 요청들을 자동으로 거절(`approved: false`, `execution-denied`) 마감한 뒤 새 사용자 메시지를 이어 실행한다.

## 5. 설정 · 공급자 · 채팅 실행 · 단발 생성

### 5.1 설정과 공급자 보안

- **설정 부분 수정 (`settings.update`)**: 생략(`undefined`)한 필드는 기존 값을 유지한다. 키를 `null`로 비우면 짝 모델도 함께 `null`로 비우고, 키를 다른 키 ID로 바꿀 때 모델을 함께 지정하지 않으면 이전 키의 모델이 남지 않도록 짝 모델을 `null`로 비운다. 결과 키가 `null`인데 모델만 남거나, 존재하지 않는 키 ID 또는 비-AI 서비스 키 ID를 지정하면 `BAD_REQUEST`로 거절한다.
- **내장 공급자 4종과 모델 캐시**: `"openai"`, `"anthropic"`, `"google"`, `"openrouter"`의 `keyServices` 연결 확인, 모델 목록 조회(`models.list`·`models.refresh`), 모델 호출을 제공한다. `models.*`에 없는 키 ID를 넘기면 `NOT_FOUND`, 비-AI 서비스 키 ID를 넘기면 `BAD_REQUEST`로 거절하며, `models.refresh`가 외부 호출에 실패하면 이전에 받아 둔 모델 목록은 유지한 채 `failedAt` 시각을 기록하고 오류를 던진다.
- **키 유출 차단**: 고정된 공식 HTTPS 주소로만 요청하고(`env.d.ts`로 서버 환경 변수 조회 차단), `redirect: "error"`로 리다이렉트를 차단하며, 반환 오류·저장 메시지·스트림 이벤트 전 구간에서 API 키 원문을 마스킹한다. 모든 외부 요청에는 시간 상한(`AbortSignal.timeout`)을 둔다.

### 5.2 채팅 스트림(`run`)과 단발 생성(`complete`)

- **채팅 실행 (`ai.run`)**:
  - 시작 시 잠금이 없거나 만료(5분 경과)된 대화에만 새 `run_id` 잠금을 선점해 동시 실행을 `CONFLICT`로 막고, 스텝마다 `run_started_at`을 연장한다. 만료 전 잠금이 잡힌 대화는 `conversations.delete`도 `CONFLICT`로 거절한다(만료된 잠금이 남은 대화는 삭제 가능).
  - 최대 20스텝 안에서 모델 호출과 도구 실행을 반복하며 완료된 메시지를 `run_id` 잠금 소유권 확인과 함께 즉시 저장하고 `AsyncIterable<AiRunEvent>`를 내보낸다.
  - 완료·오류·`AbortSignal` 중단·호출자의 스트림 순회 조기 종료(`return()`) 모두 `finally`에서 자기 `run_id`와 일치할 때만 잠금을 해제한다.
- **단발 생성 (`ai.complete`)**:
  - 칸 채우기·요약·대체 텍스트 생성 등 채팅과 무관한 무상태 1회 호출이다. 대화·메시지 테이블에 아무것도 저장하지 않고 CMS 도구 목록도 보내지 않는다.
  - `{ prompt, context?, schema?, signal? }`을 받아 단발 생성용 키·모델(`completionKeyId`·`completionModel`, 미설정 시 대화용 `chatKeyId`·`chatModel`, 둘 다 없으면 `BAD_REQUEST`)을 1회 호출해 `{ value }`를 반환한다.

## 6. 폴더 구조와 코드 규칙

단방향 3층 구조, 함수 본문 30줄 제한(빈 줄 제외), `types.ts` 타입 전용 규칙, `agent-guard` 펜스를 따른다.

```text
packages/ai/src/
├── index.ts                [공개 API] aiPlugin, startAi 및 공개 타입 export
│
├── db/                     층 0: PostgreSQL ai 스키마 타입·마이그레이션·테이블 쿼리 (내부 폴더 import 금지)
│   ├── types.ts            [타입] StartedMonti, BuiltInService, AiTables 및 행 타입
│   ├── client.ts           ai 스키마 Kysely 확장 헬퍼 및 내장 서비스 상수
│   ├── migrations/
│   │   └── 0001-initial.ts ai 스키마·4개 테이블 생성 및 settings 초기 행 시드
│   ├── settings.ts         AI 설정 조회·부분 수정 및 키별 모델 목록 캐시 쿼리
│   └── conversations.ts    대화 생성·목록·상세·삭제, 실행 잠금(선점·연장·해제), 메시지 순서 추가
│
├── providers/              층 1a: LLM 공급자 어댑터와 키·모델 조회 (db만 import 가능)
│   ├── types.ts            [타입] ModelInfo
│   ├── endpoints.ts        공식 주소, redirect·타임아웃 제어 fetch, 오류 비밀값 마스킹
│   ├── adapters.ts         OpenAI · Anthropic · Google · OpenRouter AI SDK 언어 모델 생성
│   └── models.ts           keyServices 연결 확인 및 공급자 모델 목록 조회·캐시 갱신
│
├── tools/                  층 1b: CMS Operation → AI SDK 도구 자동 변환 (db만 import 가능)
│   ├── types.ts            [타입] AiExcludeTarget, AiPluginOptions, BuiltTools
│   ├── descriptions.ts     코어 작업 기본 설명 조회(타 플러그인 작업 자동 폴백)
│   └── build.ts            sensitive·exclude 필터링, 이름 변환·충돌 검사, toolApproval 매핑
│
├── run/                    층 2: 채팅 실행·승인 재개·단발 생성·엔진 조립 (db, providers, tools 조합)
│   ├── types.ts            [타입] StartAiOptions, MontiAi, AiRunInput, AiRunEvent, CompleteInput
│   ├── plugin.ts           aiPlugin 생성(WeakMap 옵션 보관) 및 등록 설정 해석
│   ├── complete.ts         무저장 · 무도구 단발 생성 실행
│   ├── loop.ts             streamText 멀티턴 실행·도구 승인 재개(approvals)·잠금 연장/해제·중단 처리
│   └── start.ts            startAi 엔진 조립
│
└── __test__/               [테스트 도우미] 실제 PostgreSQL 테스트 DB 및 로컬 node:http LLM 대역 서버
```

- **단방향 의존**: `db/` → `providers/` · `tools/`(서로 import 금지) → `run/` → `index.ts`. 제품 코드는 `src/__test__/`를 import하지 않는다.
- **테스트 방식**: DB 모킹 없이 실제 PostgreSQL에서 검증하고, LLM 호출은 외부 네트워크 없이 로컬 `node:http` 대역 서버(`src/__test__/`)에 실제 AI SDK를 연결해 검증한다.

## 7. 작업 단계

각 단계의 AC는 [core](../../docs/acceptance/core/)와 동일하게 내부 보조 함수가 아닌 실제 도메인 동작과 DB 제약 기준으로 간결하게 작성하고, 미사용 코드가 생기지 않도록 각 단계가 실제로 쓰는 `db/` 쿼리 파일을 해당 단계에서 함께 구현한다.

1. **기반 세팅 (완료)**: 구버전 소스 제거, `packages/ai` 펜스(`env.d.ts` 포함) 구성 및 루트·CI 연결.
2. **1단계 (`db/` 초기 스키마)**: `docs/acceptance/ai/db.md` AC 승인 → `0001-initial` 마이그레이션(`ai` 스키마 4개 테이블·열·기본 행, `public.api_keys` 및 대화→메시지 외래 키, 단일 설정 행·메시지 순번 고유 제약) 구현 및 검증.
3. **2단계 (`tools/`)**: `docs/acceptance/ai/tools.md` AC 승인 → `sensitive`·`exclude`(개별·와일드카드·오타 검증) 필터링, 이름 변환·충돌 검사, `__preset_id` 숨김·제거, `read` 즉시 실행 / `write`·`effect` `user-approval` 매핑 구현 및 검증.
4. **3단계 (`providers/` · `settings`)**: `docs/acceptance/ai/providers.md` AC 승인 → `db/settings.ts` + `providers/`(`ai.settings.get`·`update`, 4종 공급자 `keys.check`·모델 목록 캐시 조회·갱신·실패 시 캐시 유지, 리다이렉트 차단·비밀값 마스킹) 구현 및 검증.
5. **4단계 (`run/` · `index.ts`)**: `docs/acceptance/ai/run.md` AC 승인 → `db/conversations.ts` + `run/` + `index.ts`(`aiPlugin`·`startAi`, `ai.conversations.*`, 멀티턴 `ai.run` 스트리밍·`toolApproval` 일시정지/승인/거절 재개·미응답 승인 자동 거절·동시 실행 차단·잠금 만료 복구·중단 정리, 단발 `ai.complete`), `README.md`·`README.ko.md` 작성 및 전체 Stryker 마무리.

## 8. 정하지 않은 것 (추후 필요 시)

- `@monti-cms/http`에서의 `MontiAi` HTTP·SSE 라우트 연결(`@monti-cms/http` 확장 단계에서 정의).
- 관리자 화면 전용 클라이언트 도구(`screen.*`, `list.*`) 연결 계약(`@monti-cms/admin` 설계 시 함께 확정).
- 긴 리치 텍스트 본문의 부분 편집 보조 도구(`body.read` / `body.edit`).
- OpenAI 호환 커스텀 엔드포인트 설정, API 키별 토큰 사용량·예산 기능, 외부 파일 다운로드 업로드 도구.
