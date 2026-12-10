# `@monti-cms/ai` 개발 기준

이 문서는 `@monti-cms/ai`(`packages/ai`)를 개발할 때 따르는 기준이다. 코어의 계약(`Operation`, `Plugin`, `MontiError`, `withStoredKey`)은 [core.md](core.md)를 따른다. HTTP·쿠키 인증·SSE 전송은 `@monti-cms/http`([http.md](http.md))의 책임이며 이 패키지에 두지 않는다.

## 1. 경계와 원칙

판단 기준은 하나다. **"CMS의 `Operation`을 AI SDK 도구로 연결해 대화를 실행하고, 변경 작업은 표준 `toolApproval`로 승인을 거쳐 실행하며, 단발 값을 생성하는 최소 서버 엔진을 만드는 데 필요한가?"**

**`ai`가 하는 일**
- **코어 플러그인 등록 (`ai`)**: `monti.config.ts`에 `plugins: [ai()]`(필요 시 `ai({ exclude })`) 한 줄로 PostgreSQL `ai` 스키마 테이블 3개(`settings`, `conversations`, `messages`) 마이그레이션, 내장 공급자 4종(`openai`, `anthropic`, `google`, `openrouter`)의 `keyServices` 연결 확인, 사이트별 도구 제외 목록을 등록한다.
- **설정과 모델 조회 (`settings`, `models`)**: 코어 `api_keys`(`monti.withStoredKey`)에 저장된 키 중 기본 키·모델 1쌍과 공통 지침을 관리하고, 키별 모델 목록은 DB 캐시 없이 필요할 때 공급자 API에서 직접 조회한다.
- **CMS `Operation` → AI SDK 도구 자동 변환**: `monti.spec()`에서 `sensitive: true`와 `exclude`만 제외하고 나머지 모든 코어·플러그인 작업을 특정 이름 하드코딩 없이 AI SDK 도구로 변환한다.
- **표준 스트림과 도구 승인 (`run`)**: AI SDK v7 표준 `streamText` + `toolApproval` + `toUIMessageStream`(`@ai-sdk/react`의 `useChat` 호환)을 그대로 사용한다.
  - `read`는 즉시 실행하고, `write`·`effect`는 호출 시 일시정지해 `tool-approval-request`를 내보내며 승인·거절(`approvals`) 후 대화를 이어서 실행한다.
  - `conversationId`가 있으면 PostgreSQL에 대화·메시지를 저장하는 사이드바 채팅으로, `conversationId` 없이 `messages`를 직접 넘기면 DB에 남기지 않는 에디터 버블용 임시 채팅으로 동작한다.
- **단발 생성 (`complete`)**: 제목·요약·대체 텍스트·선택지 등 칸 채우기용 무상태 1회 생성(`generateText` 및 `schema` 지정 시 `Output.object`)을 제공한다.

**`ai`가 하지 않는 일**
- HTTP(`Request`·`Response`), 세션 쿠키 인증, 본문 크기 제한, SSE 와이어 포맷 변환(`@monti-cms/http` 한 입구에서 통합 처리).
- 별도 `proposals` 테이블, `dryRun` 미리보기, 자체 커스텀 스트림 이벤트 포맷, 코어 데이터 검증 중복 구현.
- `ai.key_models` 모델 목록 DB 캐시 테이블, 5분 만료 DB 분산 락, 코어 작업별 수동 설명 사전 하드코딩.
- 서버 환경 변수(`OPENAI_API_KEY` 등) 암묵 조회(`packages/ai/env.d.ts`로 펜스 강제).
- 관리자 화면·에디터 UI 렌더링(`@monti-cms/admin`).

## 2. 공개 API

```ts
import type { Database, Monti, Plugin, startMonti } from "@monti-cms/core";
import type { AsyncIterableStream, ModelMessage, UIMessageChunk } from "ai";
import type { Kysely } from "kysely";

export type StartedMonti = ReturnType<typeof startMonti>;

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

export interface AiSettings {
	keyId: string | null;
	model: string | null;
	instructions: string;
}

export interface UpdateAiSettingsInput {
	keyId?: string | null;
	model?: string | null;
	instructions?: string;
}

export interface ToolApprovalDecision {
	approvalId: string;
	approved: boolean;
	reason?: string;
}

export type AiRunInput =
	| { conversationId: string; message: string; signal?: AbortSignal }
	| { conversationId: string; approvals: readonly ToolApprovalDecision[]; signal?: AbortSignal }
	| { messages: readonly ModelMessage[]; tools?: boolean; signal?: AbortSignal };

export interface CompleteInput {
	prompt: string;
	/** 지정하면 해당 JSON Schema에 맞는 구조화 값(선택지·숫자·객체 등)을 `Output.object`로 생성한다. */
	schema?: Record<string, unknown>;
	signal?: AbortSignal;
}

export interface MontiAi {
	settings: {
		get(): Promise<AiSettings>;
		update(input: UpdateAiSettingsInput): Promise<AiSettings>;
	};
	models: {
		list(input: { keyId: string; signal?: AbortSignal }): Promise<ModelInfo[]>;
	};
	conversations: {
		list(): Promise<ConversationSummary[]>;
		create(input?: { title?: string }): Promise<ConversationSummary>;
		get(input: { id: string }): Promise<ConversationDetail>;
		delete(input: { id: string }): Promise<void>;
	};
	run(input: AiRunInput): Promise<AsyncIterableStream<UIMessageChunk>>;
	complete(input: CompleteInput): Promise<{ value: unknown }>;
}

export function ai(options?: AiPluginOptions): Plugin;
export function startAi(options: StartAiOptions): MontiAi;
```

- **조립 방식**: 최종 사용자는 `monti.config.ts`의 `plugins`에 `ai()`(필요 시 `ai({ exclude: [...] })`) 한 줄만 등록한다(`name: "@monti-cms/ai"`). 서버·`@monti-cms/http`는 `startAi({ db, monti })`로 엔진을 만들며, `monti.config.get()`에 등록된 `ai` 플러그인에서 `exclude` 설정을 읽어 사용한다.
- **오류 규격**: 도메인 거절 오류는 코어와 동일하게 `MontiError`(`BAD_REQUEST`, `NOT_FOUND`, `CONFLICT`, `FORBIDDEN`)를 던진다.

## 3. 데이터베이스 구조 (`ai` 스키마)

`@monti-cms/ai` 마이그레이션(`0001-initial`)은 `search_path`를 바꾸지 않고 스키마 한정 이름만 사용해 `ai` 스키마에 테이블 3개를 만들며(`public.api_keys(id)` 명시 참조), `ai.settings`에 초기 기본 행(`id = true`, `instructions = ""`)을 넣는다.

| 테이블 | 열과 제약 |
|---|---|
| `ai.settings` | `id` (boolean PK, `(true)` 고유 색인으로 단일 행 강제 `23505`), `key_id` (text FK → `public.api_keys(id) ON DELETE SET NULL`), `model` (text), `instructions` (text NOT NULL DEFAULT `""`). 조회 시 `key_id`가 `null`이면 `model`도 `null`로 돌려준다 |
| `ai.conversations` | `id` (uuid PK), `title` (text NOT NULL DEFAULT `""`), `created_at` (timestamptz), `updated_at` (timestamptz) |
| `ai.messages` | `id` (uuid PK), `conversation_id` (uuid FK → `ai.conversations(id) ON DELETE CASCADE`), `position` (integer NOT NULL, `UNIQUE (conversation_id, position)`), `role` (`'user' \| 'assistant' \| 'tool'`), `content` (jsonb — AI SDK `ModelMessage["content"]`), `created_at` (timestamptz) |

## 4. 핵심 동작 규칙

### 4.1 설정과 공급자 (`settings`, `models`, `providers`)
- **내장 공급자 4종**: `"openai"`, `"anthropic"`, `"google"`, `"openrouter"`. 각 공식 AI SDK 어댑터(`@ai-sdk/openai`, `@ai-sdk/anthropic`, `@ai-sdk/google`, `@openrouter/ai-sdk-provider`)를 사용하며, 키 원문은 항상 코어의 `monti.withStoredKey`로만 꺼내 쓴다.
- **설정 수정 (`settings.update`)**: 생략(`undefined`)한 필드는 유지한다. `keyId: null`이면 `model`도 `null`로 비우고, `keyId`를 다른 키로 바꾸며 `model`을 생략하면 `model`을 `null`로 비운다. 결과 `keyId`가 `null`인데 `model`만 지정하거나, 없거나 비-AI 서비스인 `keyId`를 주면 `BAD_REQUEST`다.
- **모델 목록 (`models.list`)**: `api_keys`에 없는 키는 `NOT_FOUND`, 비-AI 서비스 키는 `BAD_REQUEST`다. DB에 캐시하지 않고 해당 공급자 API에서 바로 조회해 돌려준다.

### 4.2 도구 변환, 스트리밍 실행, 단발 생성 (`tools`, `run`)
- **도구 노출**: `monti.spec()`에서 `sensitive: true`인 작업과 `ai({ exclude })`에 포함된 작업만 제외한다(`exclude`에 존재하지 않는 이름이 있으면 `BAD_REQUEST`). `<resource>.<action>`을 `<resource>_<action>`으로 매핑하고(충돌 시 `BAD_REQUEST`), 입력 스키마와 실행 입력에서 `__preset_id`는 제외한다.
- **도구 승인 (`toolApproval`)**: AI SDK v7 `streamText`의 `toolApproval`과 `toUIMessageStream`을 그대로 사용한다.
  - `kind === "read"` → `"not-applicable"` (즉시 실행)
  - `kind === "write" | "effect"` → `"user-approval"` (호출 시 일시정지하고 `tool-approval-request` 반환)
- **저장형 대화 (`conversationId`)**:
  - `ai.run({ conversationId, approvals })`: 대기 중인 `approvalId` 결정을 받아 승인된 도구를 순서대로(`toolCallConcurrency: 1`) 실행하고 결과·오류·거절을 모델에 넘겨 대화를 이어 간다. 없는/중복/누락된 `approvalId`는 `BAD_REQUEST`, 이미 응답된 `approvalId`는 `CONFLICT`다.
  - 대기 중인 승인 요청이 남아 있는 대화에 새 `message`를 보내면 미응답 요청을 자동 거절 마감한 뒤 새 메시지를 진행한다.
  - 같은 대화의 동시 `run` 호출은 프로세스 내 활성 대화 집합으로 `CONFLICT` 거절하고, 종료·오류·`AbortSignal`·스트림 조기 종료 시 `finally`에서 해제한다.
- **임시 대화 (`messages`, 에디터 버블 등)**:
  - `conversationId` 없이 `messages` 배열을 넘기면 DB에 대화방을 만들거나 저장하지 않고 동일한 `UIMessageChunk` 스트림을 돌려준다. `tools`는 기본 `false`(필요 시 `true`로 CMS 도구 활성화)다.
- **단발 생성 (`complete`)**:
  - 설정된 기본 `keyId`·`model`(미설정 시 `BAD_REQUEST`)로 도구·DB 저장 없이 AI SDK `generateText`를 1회 호출해 `{ value }`를 반환한다(`schema`가 있으면 `Output.object({ schema: jsonSchema(schema) })` 사용).

## 5. 폴더 구조와 작업 단계

단방향 3층 구조(`db/` → `providers/`·`tools/` → `run/` → `index.ts`), 함수 30줄 제한, `types.ts` 타입 전용 규칙을 따른다.

```text
packages/ai/src/
├── index.ts                공개 API (ai, startAi, 공개 타입)
├── db/                     층 0: ai 스키마 타입·마이그레이션·단순 쿼리 (내부 import 금지)
│   ├── types.ts
│   ├── migrations/
│   │   └── 0001-initial.ts
│   ├── settings.ts
│   └── conversations.ts
├── providers/              층 1a: 4종 AI SDK 모델 생성, keyServices, 모델 목록 조회 (db만)
│   ├── types.ts
│   ├── adapters.ts
│   └── models.ts
├── tools/                  층 1b: monti.spec() → AI SDK ToolSet + toolApproval 변환 (db만)
│   ├── types.ts
│   └── build.ts
├── run/                    층 2: ai, startAi, run(streamText + toUIMessageStream), complete(generateText)
│   ├── types.ts
│   ├── plugin.ts
│   ├── complete.ts
│   ├── loop.ts
│   └── start.ts
└── __test__/               실제 PostgreSQL 테스트 DB 및 로컬 node:http LLM 대역 서버
```

1. **1단계 (`db/` 초기 스키마)**: `docs/acceptance/ai/db.md` 승인 → `0001-initial` 마이그레이션과 3개 테이블·제약 검증.
2. **2단계 (`tools/`)**: `docs/acceptance/ai/tools.md` 승인 → `sensitive`·`exclude` 필터, 이름 매핑, `toolApproval` 설정 검증.
3. **3단계 (`providers/` · `settings`)**: `docs/acceptance/ai/providers.md` 승인 → `settings.get`·`update`, 4종 `keyServices`·`models.list` 검증.
4. **4단계 (`run/` · `index.ts`)**: `docs/acceptance/ai/run.md` 승인 → `conversations.*`, `run`(저장형 채팅·`toolApproval` 재개·임시 버블 채팅·중단), `complete`, `README.md`·`README.ko.md` 및 Stryker 마무리.

## 6. 정하지 않은 것 (추후 필요 시)

- `@monti-cms/http`의 통합 `/api/ai/*` 라우트 연결.
- 관리자 화면 전용 클라이언트 도구(`screen.*`, `list.*`) 및 열린 글 임시 수정(`useDraft`) 연동.
- 모델 목록 캐싱, 채팅·단발 생성 모델 분리, 토큰 사용량·예산 추적.
