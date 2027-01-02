# `@monti-cms/ai` 개발 기준

이 문서는 `@monti-cms/ai`(`packages/ai`)를 개발할 때 따르는 기준이다. 코어의 계약(`Operation`, `Plugin`, `MontiError`, `withStoredKey`)은 [core.md](core.md)를 따른다. `@monti-cms/ai`와 `@monti-cms/http`([http.md](http.md))는 서로 의존하지 않는 `core`의 형제 패키지이며, AI 전용 Web Standard HTTP·SSE 핸들러와 브라우저 클라이언트는 `@monti-cms/ai/http`·`@monti-cms/ai/client` subpath로 제공한다(세션 쿠키 이름과 오류 JSON 규약은 `@monti-cms/http`와 동일).

## 1. 경계와 원칙

판단 기준은 하나다. **"CMS의 `Operation`을 AI SDK 도구로 연결해 대화를 실행하고, 변경 작업은 표준 `toolApproval`로 승인을 거쳐 실행하는 최소 서버 엔진을 만드는 데 필요한가?"**

**`ai`가 하는 일**
- **코어 플러그인 등록 (`ai`)**: `monti.config.ts`에 `plugins: [ai()]`(필요 시 `ai({ exclude })`) 한 줄로 PostgreSQL `ai` 스키마 테이블 3개(`settings`, `conversations`, `messages`) 마이그레이션, 내장 공급자 5종(`openai`, `anthropic`, `google`, `openrouter`, `openai-compatible`)의 `keyServices`(화면에 보일 이름 `OpenAI`·`Anthropic`·`Google`·`OpenRouter`·`OpenAI 호환`과 연결 확인), 사이트별 도구 제외 목록을 등록한다.
- **설정과 모델 조회 (`settings`, `models`)**: 코어 `api_keys`(`monti.withStoredKey`)에 저장된 키 중 사이트 기본 키·모델 1쌍을 관리하고, 키별 모델 목록은 DB 캐시 없이 필요할 때 공급자 API에서 직접 조회한다.
- **CMS `Operation` → AI SDK 도구 자동 변환**: `monti.spec()`에서 `sensitive: true`와 `exclude`만 제외하고 나머지 모든 코어·플러그인 작업을 AI SDK 도구로 변환한다(단, 기존 글 내용 수정과 폴더 이동을 나누기 위해 `entries.update`의 기본 분리는 7절의 합의를 따른다).
- **표준 스트림과 도구 승인 (`run`)**: AI SDK v7 표준 `streamText` + `toolApproval` + `toUIMessageStream`(`@ai-sdk/react`의 `useChat` 호환)을 그대로 사용한다.
  - `read`는 즉시 실행하고, `write`·`effect`는 호출 시 일시정지해 `tool-approval-request`를 내보내며 승인·거절(`approvals`) 후 대화를 이어서 실행한다.
  - 저장형 대화(`conversationId`)는 AI SDK 공식 영속화 가이드대로 `UIMessage`를 `ai.messages`에 저장하고 모델 호출 시 `convertToModelMessages`로 변환한다.
  - 에디터 버블용 임시 대화(`messages`)는 DB에 저장하지 않으며 서버 CMS 도구를 붙이지 않는다.

**`ai`가 하지 않는 일**
- Next.js·Hono 등 특정 웹 프레임워크 바인딩, CORS 미들웨어, `POST /session` 로그인·쿠키 발급(세션 발급은 `@monti-cms/http`의 책임이며 `@monti-cms/ai/http`는 발급된 쿠키를 `monti.session.get`으로 검증만 한다).
- 별도 `proposals` 테이블, `dryRun` 미리보기, 자체 커스텀 스트림 이벤트 포맷, 코어 데이터 검증 중복 구현.
- `ai.key_models` 모델 목록 DB 캐시 테이블, 다중 서버 분산 락(단일 관리자·단일 서버 프로세스 기준), 코어 작업별 수동 설명 사전 하드코딩.
- 서버 환경 변수(`OPENAI_API_KEY`, `OPENAI_BASE_URL` 등) 암묵 조회(`agent-guard`의 `process.env` 접근 차단 및 명시적 공식 `baseURL`·`apiKey` 전달로 방지).
- 관리자 앱 코어 뼈대 렌더링(`@monti-cms/admin`). 단, AI 전용 관리자 UI(`에이전트` 페이지 · 하단 `Monti` 팝업 · `설정 > AI` 탭)는 `@monti-cms/revisions/admin`과 동일하게 `@monti-cms/ai/admin`(`defineAdminPlugin`) 서브패스로 분리 제공한다(2026-12-27 합의, 인수 조건은 `docs/acceptance/ai/admin.md`). 편집기 제안 공급은 다음 단계다.

## 2. 공개 API

```ts
import type { Database, Monti, Plugin, startMonti } from "@monti-cms/core";
import type { UIMessage, UIMessageChunk } from "ai";
import type { Kysely } from "kysely";

export type StartedMonti = ReturnType<typeof startMonti>;

export type CoreResourceName = Exclude<keyof Monti, "spec" | "transaction" | "dryRun" | "onEvent" | "flushEvents">;
export type CoreOperationPath = {
	[K in CoreResourceName]: `${K}.${Extract<keyof Monti[K], string>}`;
}[CoreResourceName];
export type AiExcludeTarget = CoreOperationPath | `${CoreResourceName}.*` | (string & {});

export interface AiPluginOptions {
	/** LLM 도구 노출과 실행에서 제외할 `<resource>.<action>` 또는 `<resource>.*` 목록. */
	exclude?: readonly AiExcludeTarget[];
}

export interface StartAiOptions {
	/** `startMonti`에 넘긴 것과 동일한 데이터베이스 연결. */
	db: Kysely<Database>;
	monti: StartedMonti;
}

export interface AiSettings {
	keyId: string | null;
	model: string | null;
}

export interface UpdateAiSettingsInput {
	keyId?: string | null;
	model?: string | null;
}

export interface AiModelInfo {
	id: string;
	name?: string;
}

export interface ConversationSummary {
	id: string;
	title: string;
	createdAt: Date;
	updatedAt: Date;
}

export interface ConversationDetail extends ConversationSummary {
	messages: UIMessage[];
}

export interface ToolApprovalDecision {
	approvalId: string;
	approved: boolean;
	reason?: string;
}

export type AiRunInput =
	| { conversationId: string; message: string; keyId?: string; model?: string; signal?: AbortSignal }
	| {
			conversationId: string;
			approvals: readonly ToolApprovalDecision[];
			keyId?: string;
			model?: string;
			signal?: AbortSignal;
	  }
	| { messages: readonly UIMessage[]; keyId?: string; model?: string; signal?: AbortSignal };

export interface MontiAi {
	settings: {
		get(): Promise<AiSettings>;
		update(input: UpdateAiSettingsInput): Promise<AiSettings>;
	};
	models: {
		list(input: { keyId: string; signal?: AbortSignal }): Promise<AiModelInfo[]>;
	};
	conversations: {
		list(): Promise<ConversationSummary[]>;
		create(input?: { title?: string }): Promise<ConversationSummary>;
		get(input: { id: string }): Promise<ConversationDetail>;
		delete(input: { id: string }): Promise<void>;
	};
	run(input: AiRunInput): Promise<ReadableStream<UIMessageChunk>>;
}

export function ai(options?: AiPluginOptions): Plugin;
export function startAi(options: StartAiOptions): Promise<MontiAi>;
```

- **조립과 시작 시 검사**: 최종 사용자는 `monti.config.ts`의 `plugins`에 `ai()`(필요 시 `ai({ exclude: [...] })`) 한 줄만 등록한다(`name: "@monti-cms/ai"`). `ai()`는 반환하는 `Plugin` 인스턴스를 키로 모듈 내부 `WeakMap<Plugin, AiPluginOptions>`에 옵션을 보관한다. 서버나 상위 어댑터는 `await startAi({ db, monti })`를 호출하며, `startAi`는 시작 시점에 `await monti.config.get({})`으로 등록된 `ai` 플러그인을 찾아 `exclude`가 `monti.spec()`에 존재하는지 즉시 검증한다(`ai` 플러그인 미등록 또는 `exclude` 오타 시 `MontiError("BAD_REQUEST")`).
- **오류 규격**: 도메인 거절 오류는 코어와 동일하게 `MontiError`(`BAD_REQUEST`, `NOT_FOUND`, `CONFLICT`, `FORBIDDEN`)를 던진다.

## 3. 데이터베이스 구조 (`ai` 스키마)

`@monti-cms/ai` 마이그레이션(`0001-initial`)은 `search_path`를 변경하지 않고 스키마 한정 이름만 사용해 `ai` 스키마에 고정 테이블 3개를 만들며(`public.api_keys(id)` 명시 참조), `ai.settings`에 초기 기본 행(`id = true`, `key_id = null`, `model = null`)을 넣는다. `conversations.id`와 `messages.id`는 코드에서 `randomUUID()`로 생성한다.

| 테이블 | 열 정의와 제약 |
|---|---|
| `ai.settings` | `id boolean PRIMARY KEY DEFAULT true`, `key_id text REFERENCES public.api_keys(id) ON DELETE SET NULL`, `model text`. 코어 `admin`과 동일한 `((true))` 고유 색인으로 두 번째 행 삽입을 `23505`로 차단한다. 조회 시 `key_id`가 `null`이면 `model`도 `null`로 정규화해 돌려준다 |
| `ai.conversations` | `id uuid PRIMARY KEY`, `title text NOT NULL DEFAULT ''`, `created_at timestamptz NOT NULL DEFAULT now()`, `updated_at timestamptz NOT NULL DEFAULT now()` |
| `ai.messages` | `id uuid PRIMARY KEY`, `conversation_id uuid NOT NULL REFERENCES ai.conversations(id) ON DELETE CASCADE`, `position integer NOT NULL`, `role text NOT NULL` (`'user' \| 'assistant'`, 애플리케이션 타입 계약), `parts jsonb NOT NULL` (`UIMessage["parts"]`), `created_at timestamptz NOT NULL DEFAULT now()`. `UNIQUE (conversation_id, position)` |

- **모델의 연결 대상**: `0002-model-target`은 `ai.settings`에 모델을 고를 때의 `model_service text`와 `model_base_url text` 열을 추가한다. 기존의 유효한 AI 키·모델에는 현재 저장된 공급자와 정규화 주소를 채워 기존 설정을 유지한다. 과거에 이미 키 연결 대상이 달라졌는지는 추론할 수 없다. 키나 모델이 비어 있거나 비-AI 서비스인 경우에는 연결 대상을 채우지 않는다. `0001-initial`은 변경하지 않는다.

## 4. 핵심 동작 규칙

### 4.1 설정과 공급자 (`settings`, `models`, `providers`)
- **공식 주소가 있는 공급자 4종**: `"openai"`, `"anthropic"`, `"google"`, `"openrouter"`. 각 공식 AI SDK 어댑터(`@ai-sdk/openai`, `@ai-sdk/anthropic`, `@ai-sdk/google`, `@openrouter/ai-sdk-provider`)를 사용하되, SDK가 `OPENAI_BASE_URL`·`ANTHROPIC_BASE_URL` 같은 환경 변수를 몰래 읽지 않도록 공식 `baseURL`을 명시한다. 키 원문은 항상 코어의 `monti.withStoredKey`로만 꺼내 쓰며, 모델 조회·키 연결 확인 요청은 `redirect: "error"`로 자격 증명 전달 리다이렉트를 차단한다.
- **OpenAI 호환 공급자(`"openai-compatible"`)**: Kimi처럼 OpenAI API 형식을 따르는 서버에 쓴다. 키마다 저장한 `base_url`(core의 `baseUrl: true` 서비스)로만 요청하고, 주소가 없거나 쓸 수 없으면 `BAD_REQUEST`다. 모델은 `createOpenAI({ baseURL, apiKey, fetch }).chat(model)`(Chat Completions)로 만들고, 모델 목록과 연결 확인은 `GET <base_url>/models`의 `{ data: [{ id, name? }] }`를 읽는다. 오류를 `200`으로 답하는 서버가 있으므로 둘 다 같은 형식 검사(`providers/model-list.ts`)를 거치고, 형식이 다르면 응답 본문을 담지 않은 오류로 실패한다.
  - **내부망 요청(SSRF)·DNS 바꿔치기 차단**: 사용자가 적은 주소로 나가는 요청은 모두 `providers/public-fetch.ts`를 거친다. 요청할 때마다 이름을 DNS로 풀어 하나라도 공개 IP가 아니면 연결하지 않고, 확인한 그 IP로만 연결하므로 그사이 DNS 응답이 바뀌어도 내부 서버에 닿지 않는다. 인증서는 원래 호스트 이름으로 검증한다. 리다이렉트는 거절한다. 오류에는 키도 응답 본문도 내부 IP도 담지 않는다. IP 대역 및 실제 연결 주소 검증은 Core 서버 진입점의 `isPublicNetworkAddress`를 공유한다. 런타임은 공백이 있는 주소를 따로 거절하며, DNS 결과 원문을 모두 검증해 그대로 연결에 사용한다. 저장 주소의 로컬 이름 차단은 저장 시점 규칙으로 남고 DNS 확인을 대신하지 않는다.
- **제한 시간**: 키 연결 확인과 모델 목록 조회는 DNS 조회부터 응답 본문을 다 받을 때까지 15초 안에 끝나지 않으면 연결을 끊고 실패한다. 오래 이어지는 답변(`run`)에는 이 제한을 걸지 않는다.
- **설정 수정 (`settings.update`)**: 트랜잭션 안에서 현재 설정 행을 기준으로 부분 수정한다(생략한 필드는 유지). `keyId: null`로 키를 비우며 `model`을 생략하면 `model`도 `null`로 비우고, `keyId`를 다른 키로 바꾸며 `model`을 생략하면 이전 키의 모델이 남지 않도록 `model`을 `null`로 비운다. 결과 `keyId`가 `null`인데 `model`이 지정된 경우(`{ keyId: null, model: "..." }` 포함)나, 없거나 비-AI 서비스인 `keyId`(동시 삭제에 의한 FK 오류 `23503` 포함)는 `BAD_REQUEST`다.
- **모델 목록 (`models.list`)**: `api_keys`에 없는 키는 `NOT_FOUND`, 비-AI 서비스 키는 `BAD_REQUEST`다. DB에 캐시하지 않고 해당 공급자 API에서 바로 조회해 돌려준다.
- **기본 모델의 유효성**: 설정 행과 현재 키의 공급자·정규화 주소를 함께 읽는다. 키가 없거나 AI 공급자가 아니면 `{ keyId: null, model: null }`, 같은 ID라도 모델을 고른 대상과 다르면 `{ keyId, model: null }`을 반환한다. 조회는 저장값을 변경하지 않는다. 이름·비밀값·동일 정규화 주소만 바뀌면 유지하고, 새 모델을 고르지 않은 채 정확히 원래 연결 대상으로 돌아오면 그 모델을 다시 사용한다. 키 ID를 바꾸거나 명시적으로 모델을 비우는 수정은 기존 연결 대상도 비운다. 모델을 명시하는 저장은 검증한 현재 키 대상에만 묶는다. `expectedKeyTarget: { service, baseUrl }`은 선택적 입력이며 현재 저장된 대상과 불일치하면 `CONFLICT`다(비밀값·주소 원문을 오류에 넣지 않음). 생략하는 호출은 현재 대상에 대해 모델을 명시한 것으로 본다. 검증 직후 키가 바뀌어도 검증하지 않은 대상에 모델을 연결하지 않는다. 기본값 실행에서는 바인딩된 공급자로 `withStoredKey`를 호출하고 실제 키와 함께 받은 주소까지 비교한 뒤 모델을 만들므로 확인과 사용 사이의 대상 변경으로 새 곳에 이전 모델을 보내지 않는다. 명시적 `keyId`와 `model` 실행 및 같은 연결 대상에 저장된 공급자 목록 밖 모델 ID의 허용은 그대로다.
- **관리자 모델 선택**: 키 목록 변경은 기본 설정 조회도 무효화한다. 모델 목록 캐시는 키 ID·공급자·정규화 주소로 구분하여 같은 ID의 대상 변경도 이전 요청을 중단하고 늦은 결과를 버린다. 이름·비밀값만 바뀌면 모델 조회를 무효화하지 않는다. 미저장 선택도 고를 때의 대상에 속하며, 현재 대상이 바뀌면 모델을 비운다. 관리자는 모델을 명시해 저장할 때 고른 대상의 `expectedKeyTarget`을 함께 보낸다. 키 목록 재조회 실패 중 기존 저장 차단은 유지한다.

### 4.2 도구 변환과 스트리밍 실행 (`tools`, `run`)
- **도구 노출과 스키마 정규화**:
  - `monti.spec()`에서 `sensitive: true`인 작업과 `ai({ exclude })`에 포함된 작업만 제외한다. `<resource>.<action>`을 `<resource>_<action>`으로 매핑한다(이름 충돌 시 `BAD_REQUEST`).
  - 코어 `entries.get`처럼 최상위가 `anyOf`·`oneOf`인 스키마는 Anthropic API 호환을 위해 최상위 `type: "object"`로 정규화한다(실제 입력 검증은 코어 실행 시 Zod가 수행).
  - 도구 실행 결과는 함수·순환 참조를 제거해 안전하게 직렬화한다(`config.get`의 플러그인·스토리지 함수 객체가 그대로 직렬화되지 않는다).
- **도구 승인 (`toolApproval`)**: AI SDK v7 `streamText`(`stopWhen: stepCountIs(20)`, `toolCallConcurrency: 1`)와 독립 `toUIMessageStream({ originalMessages, generateMessageId: randomUUID, onError, onEnd })`을 사용한다. 호출 시 `keyId`·`model`을 함께 넘기면 해당 키·모델로 실행하고(둘 중 하나만 넘기면 `BAD_REQUEST`), 생략하면 `ai.settings`의 기본값을 사용한다.
  - `kind === "read"` → `"not-applicable"` (즉시 실행)
  - `kind === "write" | "effect"` → `"user-approval"` (호출 시 일시정지해 `approval-requested` 상태로 저장·전송)
  - `toUIMessageStream`의 `onError`는 `MontiError`의 메시지만 노출하고, 그 밖의 내부·공급자 원본 오류(키 포함 가능성)는 일반 오류 문구로 가린다(`streamText`의 기본 `console.error` 출력도 막는다).
- **저장형 대화 (`conversationId`)**:
  - `ai.run({ conversationId, approvals })`: 실행 전에 대기 중인 `approvalId`를 직접 검사해 없는·중복·누락된 `approvalId`나 빈 배열은 `BAD_REQUEST`, 이미 응답된 `approvalId`는 `CONFLICT`로 거절한다. 검증을 통과하면 **도구 실행 전에 먼저 승인 결정을 `ai.messages`에 저장**해 스트림이 중간에 끊겨도 같은 `approvalId`가 두 번 실행되지 않게 한다. 이후 `convertToModelMessages`로 `streamText`를 재개해 승인된 도구를 순서대로 실행하고, `onEnd`에서 갱신된 `UIMessage` 행을 upsert한다.
  - 글 발행·취소의 승인에는 최초 조회한 `expected_version`·`expected_published_version`(미발행은 `null`)을 그대로 저장해 전달한다. 이전 날짜 기반 비교 키나 누락된 버전을 새 값으로 자동 치환하지 않으며 승인 실행 오류로 남긴다.
  - 대기 중(`approval-requested`)이거나 중단된(`approval-responded`, 결과 없음) 도구 파트가 남아 있는 대화에 새 `message`를 보내면, 미응답 파트와 거절 후 중단된 파트는 `output-denied`로, 승인 후 중단된 파트는 `output-error`로 확정 저장한 뒤 새 `user` 메시지를 붙여 모델에 넘긴다.
  - 단일 서버 프로세스 기준 프로세스 내 활성 대화 집합으로 같은 대화의 동시 `run` 및 실행 중 `conversations.delete`를 모두 `CONFLICT`로 거절한다. 응답 중단(`AbortSignal` 또는 읽개 취소)은 스트림 및 후속 모델·도구 실행만 즉시 멈춘다. 이미 시작한 승인 도구는 실제 작업이 끝날 때까지 기다리고, 성공 결과 또는 안전하게 처리한 실제 오류를 대응하는 저장 메시지에 반영한다. 실제 결과 저장이 끝난 뒤 대화 잠금을 해제한다. 아직 시작하지 않은 도구는 기존 중단 규칙을 따른다.
- **임시 대화 (`messages`, 에디터 버블 등)**:
  - `conversationId` 없이 `UIMessage[]`를 넘기면 DB에 저장하지 않고 서버 CMS 도구 없이 `ReadableStream<UIMessageChunk>`를 돌려준다.

## 5. HTTP 핸들러(`@monti-cms/ai/http`)와 브라우저 클라이언트(`@monti-cms/ai/client`)

`@monti-cms/ai` 본체(`db/`·`providers/`·`tools/`·`run/`)는 HTTP를 전혀 모르며, 프레임워크 중립 Web Standard HTTP·SSE 핸들러는 `@monti-cms/ai/http`, 브라우저용 타입 안전 클라이언트는 `@monti-cms/ai/client` subpath로 제공한다.

### 5.1 서버 HTTP·SSE 핸들러 (`@monti-cms/ai/http`)

```ts
import type { Monti } from "@monti-cms/core";
import type { MontiAi } from "./run/types";

export interface AiHttpCookieOptions {
	/** 세션 쿠키 이름 (기본: `"monti_session"`). 빈 문자열·공백·`;`·`=`·ASCII 제어 문자는 생성 시 거절한다. */
	name?: string;
}

export interface AiHttpHandlerOptions {
	ai: MontiAi;
	monti: Pick<Monti, "session">;
	/** 핸들러가 마운트된 접두 경로 (기본: `"/api/ai"`). `""`·`"/"`는 루트, 끝 슬래시는 뗀다. `?`·`#`가 있으면 생성 시 거절한다. */
	basePath?: string;
	/** 세션 쿠키 설정 (`@monti-cms/http`와 동일한 기본 이름 `"monti_session"`). */
	cookie?: AiHttpCookieOptions;
}

export type AiHttpHandler = (request: Request) => Promise<Response>;

export function createAiHttpHandler(options: AiHttpHandlerOptions): AiHttpHandler;
```

- **라우트 8종 (`basePath` 뒤 상대 경로 매칭, 끝 슬래시 제거, 각 세그먼트 `decodeURIComponent`, HTTP 메서드 대문자 정규화)**:

| 메서드 | 상대 경로 | 호출 | 성공 응답 |
|---|---|---|---|
| `GET` | `/settings` | `ai.settings.get()` | `200` JSON |
| `PATCH` | `/settings` | `ai.settings.update(body)` | `200` JSON |
| `GET` | `/models` | `ai.models.list({ keyId, signal: request.signal })` | `200` JSON |
| `GET` | `/conversations` | `ai.conversations.list()` | `200` JSON |
| `POST` | `/conversations` | `ai.conversations.create(body)` | `201` JSON |
| `GET` | `/conversations/:id` | `ai.conversations.get({ id })` | `200` JSON |
| `DELETE` | `/conversations/:id` | `ai.conversations.delete({ id })` | `204` 빈 응답 |
| `POST` | `/run` | `ai.run({ ...body, signal: request.signal })` | `200` SSE (`createUIMessageStreamResponse`) |

- **요청 처리 순서**:
  1. **경로 매칭** (고정 공개 라우트 8종이라 인증보다 먼저 매칭해 `404`/`405`를 구분하는 의도된 순서다): `basePath` 경계 밖·없는 경로 → `404 NOT_FOUND`, 다른 메서드로 열린 경로 → `405 METHOD_NOT_ALLOWED` + `Allow` 헤더(`GET, POST, PATCH, DELETE` 순서), 잘못된 퍼센트 인코딩 → `400 BAD_REQUEST`.
  2. **세션 인증**: 모든 라우트에서 `Cookie` 헤더의 `cookie.name` 토큰을 `monti.session.get({ token })`으로 검증한다. 쿠키 없거나 `{ admin: null }`이면 `ai.*`를 호출하지 않고 `401 UNAUTHORIZED`를 반환한다.
  3. **입력 검증**:
     - `GET /models`: 쿼리 `keyId`가 정확히 1개(비어 있지 않은 문자열) 있어야 하고, 그 외 쿼리 키는 허용하지 않는다(`400 BAD_REQUEST`).
     - 그 외 모든 라우트(`GET /settings`, `GET /conversations`, `GET /conversations/:id`, `POST`, `PATCH`, `DELETE`): 쿼리 파라미터가 하나라도 있으면 `400 BAD_REQUEST`로 거절한다.
     - 본문 크기 상한은 UTF-8 바이트 기준 **1 MiB (`1_048_576`바이트)**이며, 스트림을 읽는 도중 넘으면 즉시 취소하고 `413 PAYLOAD_TOO_LARGE`로 거절한다.
     - 본문이 비어 있지 않으면 `Content-Type` 미디어 타입이 `application/json`(대소문자 무관, 파라미터 허용)이어야 하고 최상위 JSON 일반 객체여야 한다(`400 BAD_REQUEST`). `PATCH /settings`, `POST /conversations`, `DELETE /conversations/:id`는 빈 본문을 `{}`로 허용한다(CSRF 방어는 `@monti-cms/http`와 동일하게 `SameSite=Lax` 쿠키와 비어 있지 않은 본문의 `application/json` 강제에 기댄다).
     - 각 라우트 본문은 모두 **`z.strictObject`**로 검증해 모르는 키(`signal` 포함)·타입 오류·분기 혼합(`{ conversationId, message, approvals }`, `{ conversationId, messages }` 등)은 `ai.*` 호출 전 `400 BAD_REQUEST`로 거절한다.
       - `PATCH /settings`: `{ keyId?: string | null, model?: string | null }`
       - `POST /conversations`: `{ title?: string }`
       - `POST /run`: 다음 3개 `strictObject` 분기 중 정확히 하나 (`{ conversationId: string, message: string, keyId?: string, model?: string }` | `{ conversationId: string, approvals: { approvalId: string, approved: boolean, reason?: string }[], keyId?: string, model?: string }` | `{ messages: { id: string, role: "user" | "assistant" | "system", parts: unknown[] }[], keyId?: string, model?: string }`). `messages`의 세부 파트 변환은 `ai.run` 내부의 AI SDK `convertToModelMessages`가 맡는다.
     - `ai.models.list`, `ai.run`에는 항상 `request.signal`을 전달한다.
  4. **응답과 오류**:
     - 모든 응답(JSON·`204`·SSE·오류)에 `Cache-Control: no-store`를 포함한다.
     - `POST /run`은 `ai.run(...)`이 스트림을 반환하면 AI SDK `createUIMessageStreamResponse({ stream, headers: { "cache-control": "no-store" } })`로 응답하고, 스트림 시작 전 거절(동시 실행 `CONFLICT`, 미존재 대화 `NOT_FOUND` 등)은 표준 오류 JSON으로 응답한다.
     - 오류 응답 본문은 `@monti-cms/http`와 동일한 `{ error: { code, message, details? } }` 형식이다(`MontiError` 5종 → `400`·`401`·`403`·`404`·`409`, 본문 초과 → `413 PAYLOAD_TOO_LARGE`, 예기치 않은 예외 → 원문·스택·API 키를 숨긴 `500 INTERNAL_ERROR`).

### 5.2 브라우저 클라이언트 (`@monti-cms/ai/client`)

`@monti-cms/ai/client`는 브라우저 번들에 서버·DB·AI SDK 런타임 코드가 섞이지 않도록 `db/`·`providers/`·`tools/`·`run/`·`http/`와 모든 외부 런타임 패키지를 import하지 않으며(`@monti-cms/core`·`ai`는 `import type`만 허용, `.dependency-cruiser.cjs`로 강제), 일반 JSON API 호출과 함께 AI SDK v7의 `new DefaultChatTransport(client.chatTransportOptions(...))`에 바로 넘길 수 있는 트랜스포트 옵션을 제공한다.

```ts
import type { HttpChatTransportInitOptions, UIMessage } from "ai";
import type { AiModelInfo, AiSettings, UpdateAiSettingsInput } from "./run/types";

export type AiFetch = (input: Parameters<typeof fetch>[0], init?: RequestInit) => Promise<Response>;

type AiHeaders = NonNullable<RequestInit["headers"]>;

export interface AiClientOptions {
	/** 접두 경로 또는 베이스 URL (기본: `"/api/ai"`). `""`·`"/"`는 루트, 끝 슬래시 제거. `?`·`#` 포함 시 생성 시 거절. */
	baseUrl?: string;
	fetch?: AiFetch;
	/** 쿠키 전송 정책 (기본: `"same-origin"`). */
	credentials?: RequestInit["credentials"];
	/** 모든 요청에 붙일 기본 헤더(정적 값 또는 동기·비동기 함수). */
	headers?: AiHeaders | (() => AiHeaders | Promise<AiHeaders>);
}

export interface AiCallOptions {
	signal?: AbortSignal;
	headers?: AiHeaders;
}

export interface AiChatTransportOptions {
	/** 지정하면 저장형 대화(`conversationId`), 생략하면 에디터 버블 임시 대화(`messages`)로 보낸다. */
	conversationId?: string;
	keyId?: string;
	model?: string;
}

export class AiClientError extends Error {
	readonly status: number;
	readonly code: string;
	readonly details?: unknown;
	constructor(status: number, code: string, message: string, details?: unknown);
}

export interface AiClientConversationSummary {
	id: string;
	title: string;
	createdAt: string;
	updatedAt: string;
}

export interface AiClientConversationDetail extends AiClientConversationSummary {
	messages: UIMessage[];
}

export interface AiClient {
	/** 스트리밍 실행 URL (`<baseUrl>/run`). */
	readonly runUrl: string;
	/** AI SDK v7 `new DefaultChatTransport(client.chatTransportOptions(...))`에 바로 넘길 옵션. */
	chatTransportOptions(options?: AiChatTransportOptions): HttpChatTransportInitOptions<UIMessage>;
	settings: {
		get(options?: AiCallOptions): Promise<AiSettings>;
		update(input: UpdateAiSettingsInput, options?: AiCallOptions): Promise<AiSettings>;
	};
	models: {
		list(input: { keyId: string }, options?: AiCallOptions): Promise<AiModelInfo[]>;
	};
	conversations: {
		list(options?: AiCallOptions): Promise<AiClientConversationSummary[]>;
		create(input?: { title?: string }, options?: AiCallOptions): Promise<AiClientConversationSummary>;
		get(input: { id: string }, options?: AiCallOptions): Promise<AiClientConversationDetail>;
		delete(input: { id: string }, options?: AiCallOptions): Promise<void>;
	};
}

export function createAiClient(options?: AiClientOptions): AiClient;
```

- **클라이언트 규칙**:
  - `chatTransportOptions(options?)`는 `api: runUrl`, 클라이언트 `credentials`, 클라이언트 `fetch`(지정 시), 그리고 `prepareSendMessagesRequest`를 돌려준다:
    - 클라이언트 기본 `headers`와 호출별 `headers`를 대소문자 무관하게 병합한다.
    - `conversationId`가 없으면 `{ messages, ...(keyId/model) }` 본문(임시 대화)으로 변환한다.
    - `conversationId`가 있으면(`""` 거절): 마지막 메시지가 `assistant`이고 `parts`에 `state === "approval-responded"` 도구 파트가 있으면 `{ conversationId, approvals, ...(keyId/model) }`로, 마지막 메시지가 `user`이면 `type === "text"` 파트를 합쳐 `{ conversationId, message, ...(keyId/model) }`로 변환한다. 둘 다 아니면 `AiClientError(400, "BAD_REQUEST", ...)`로 거절한다.
  - `conversations.get`·`delete`의 `id`가 `""`·`"."`·`".."`이거나 `models.list`의 `keyId`가 `""`이면 요청을 보내지 않고 `AiClientError(400, "BAD_REQUEST", ...)`로 거절한다.
  - 본문을 JSON으로 직렬화할 수 없으면(순환 참조, `JSON.stringify` 결과가 `undefined`인 값 등) 요청을 보내지 않고 `AiClientError(400, "BAD_REQUEST", ...)`로 거절한다.
  - 기본 `headers` 위에 호출별 `headers`를 대소문자 무관하게 덮어쓰며, JSON 본문 요청에서는 `content-type: application/json`을 최종 적용한다.
  - `204`는 본문을 읽지 않고 `undefined`를 돌려주고, `2xx` 응답은 `response.text()` 후 `JSON.parse`만 `try`로 감싸 본문 스트림 취소(`AbortError`)는 그대로 전파하고 깨진 JSON만 `AiClientError(status, "INVALID_RESPONSE", ...)`로 던진다.
  - 비-`2xx` 응답은 표준 `{ error: { code, message, details? } }`를 그대로 `AiClientError`로 변환하고, 비표준·HTML·빈 실패 응답은 상태 코드별 기본 코드(`400`·`401`·`403`·`404`·`405`·`409`·`413`, 그 외 `INTERNAL_ERROR`)로 변환하며 HTML 원문·요청 본문·요청 헤더를 노출하지 않는다.
  - `fetch` 네트워크 오류(`TypeError`)와 취소(`AbortError`)는 감싸지 않고 그대로 전파하며, 실패해도 자동으로 재시도하지 않는다(`fetch` 1회).

## 6. 폴더 구조와 작업 단계

단방향 층 구조(`db/` → `providers/`·`tools/` → `run/` → `index.ts` / `http/` → `http.ts`, 독립 `client/` → `client.ts`), 함수 30줄 제한, `types.ts` 타입 전용 규칙을 따른다.

```text
packages/ai/src/
├── index.ts                공개 API (`@monti-cms/ai`: ai, startAi, 공개 타입)
├── http.ts                 공개 API (`@monti-cms/ai/http`: createAiHttpHandler, 공개 타입)
├── client.ts               공개 API (`@monti-cms/ai/client`: createAiClient, AiClientError, 공개 타입)
├── db/                     층 0: ai 스키마 타입·마이그레이션·단순 쿼리 (내부 import 금지)
│   ├── types.ts
│   ├── migrations/
│   │   └── 0001-initial.ts
│   ├── settings.ts
│   └── conversations.ts
├── providers/              층 1a: 5종 AI SDK 모델 생성(명시적 baseURL), 사용자가 적은 주소의 공개 IP 검증·고정 연결, keyServices, 모델 목록 조회 (db만)
│   ├── types.ts
│   ├── adapters.ts
│   └── models.ts
├── tools/                  층 1b: monti.spec() → AI SDK ToolSet + toolApproval 변환·스키마 정규화 (db만)
│   ├── types.ts
│   └── build.ts
├── run/                    층 2: ai, startAi, run(streamText + toUIMessageStream)
│   ├── types.ts
│   ├── plugin.ts
│   ├── loop.ts
│   └── start.ts
├── http/                   층 3 (서버): Web Standard HTTP·SSE 핸들러 (run/types만 타입 참조)
│   ├── types.ts
│   ├── protocol.ts         쿠키 파싱·옵션 검증, 1 MiB 본문 읽기, JSON·SSE·오류 응답 생성
│   ├── input.ts            경로 매칭(404/405), 쿼리·JSON 본문 Zod 검증
│   └── handler.ts          createAiHttpHandler 요청 파이프라인
├── client/                 층 1 (브라우저): 프레임워크 무관 AI JSON 클라이언트 (내부/외부 런타임 의존 0개)
│   ├── types.ts
│   ├── error.ts            AiClientError 및 비표준 오류 상태 매핑
│   └── client.ts           createAiClient, baseUrl·헤더·요청 검증·응답 해석
└── __test__/               실제 PostgreSQL 테스트 DB 및 로컬 node:http LLM 대역 서버
```

1. **1단계 (`db/` 초기 스키마)**: `docs/acceptance/ai/db.md` 승인 → `0001-initial` 마이그레이션과 3개 테이블·열 타입·제약·`search_path` 유지 검증.
2. **2단계 (`tools/`)**: `docs/acceptance/ai/tools.md` 승인 → `sensitive`·`exclude` 필터, 이름 매핑·충돌, `anyOf` 최상위 객체 정규화, 안전 직렬화, `toolApproval` 설정 검증.
3. **3단계 (`providers/` · `settings`)**: `docs/acceptance/ai/providers.md` 승인 → `settings.get`·`update`, 5종 `keyServices`·`models.list`, 명시적 `baseURL`·리다이렉트 차단·공개 IP 고정 연결 검증.
4. **4단계 (`run/` · `index.ts`)**: `docs/acceptance/ai/run.md` 승인 → `ai`·`startAi` 시작 시 검사, `conversations.*`, `run`(`UIMessage` 저장·복원, `toolApproval` 일시정지/선저장 재개, 미응답 자동 거절, 버블 임시 채팅, 동시 실행·삭제 충돌), `README.md`·`README.ko.md` 및 Stryker 마무리.
5. **5단계 (`http/` · `client/` + 종단간 테스트)**: `docs/acceptance/ai/http.md`·`docs/acceptance/ai/client.md` 검증 → `@monti-cms/ai/http`·`@monti-cms/ai/client` subpath 구현, 실제 PostgreSQL + `startMonti` + `startAi` + 로컬 LLM 대역 서버 종단간 테스트, `README.md`·`README.ko.md` 갱신 및 Stryker 마무리.

## 7. 글 수정 제안 분리 및 `context` 전달 합의 (2026-12-15, 구현 예정)

본문 제안 UI 디자인이 마무리되는 대로 세부 스키마와 인수 조건을 확정한 뒤 아래 합의를 `@monti-cms/ai`에 반영한다(`@monti-cms/core` 변경 없음, 별도 `proposals` DB 테이블 없음).

- **`entries.update` 기본 분리 (`startAi` 기본 내장)**: 개발자나 최종 사용자가 `exclude`를 따로 적지 않아도 기본 동작하도록 `startAi`가 `entries.update`를 두 도구로 나눠 노출한다(`ai({ exclude: ["entries.update"] })`가 지정되면 둘 다 제외한다).
  - **글 수정 제안 도구** (예: `entries_propose`, `toolApproval: "not-applicable"`): 기존 글의 내용 수정(글 설정 필드·슬러그·본문)을 바꿀 항목만 부분 입력받아 코어 기준으로 유효성만 확인하고 DB를 변경하지 않은 채 즉시 완료한다. 승인 대기에 걸리지 않으므로 사용자가 일부 칸만 다시 요청해도 다른 칸·문단의 제안이 자동 거절되지 않는다.
  - **폴더 이동 도구** (예: `entries_move`, `toolApproval: "user-approval"`): `{ ids, folder_id }`를 받아 기존 승인 흐름을 거쳐 코어 `monti.entries.update`를 실행한다.
- **`run` / `POST /run`의 선택적 `context` 입력**: 클라이언트가 현재 남아 있는 수정 제안, 수락·거절 결과, 사용자의 직접 수정 상태를 `ai.messages`의 `user` 발화 본문에 섞지 않고 모델 호출 시에만 주입할 수 있도록 선택적 `context` 입력을 연다.
- **기존 승인 규칙 유지**: 새 글 생성·발행·삭제·폴더 이동 등 글 내용 수정 외의 모든 `write`·`effect` 작업은 기존 `toolApproval` 일시정지 및 새 메시지 수신 시 미응답 자동 거절 규칙을 그대로 유지한다.
- **후속 확정 항목**: 본문(`body`) 수정 제안의 구체적인 패치 스키마와 `context`의 정확한 타입·크기 상한은 어드민 본문 제안 UI 디자인 확정 후 `docs/acceptance/ai/`에 반영한다.

## 8. 정하지 않은 것 (추후 필요 시)

- `@monti-cms/ai/admin` 다음 단계: 관리자 호스트 확장 슬롯(화면 이동 `openEntry`/`openList`, 편집기 인플레이스 제안 슬롯, 상태 줄 고정 옵션) 연결.
- 주도적 봇·외부 트리거(웹훅·크론·API 키 인증, 연결 독립 백그라운드 실행 상태, 도구별 자동 승인 정책).
- 관리자 화면 전용 클라이언트 도구(`screen.*`, `list.*`) 연동.
- 로컬 개발용 ACP 에이전트 어댑터(`@monti-cms/ai-acp` 등)의 `UIMessageChunk` SSE 연동.
- 모델 목록 캐싱, 도구 결과 크기 상한, 토큰 사용량·예산 추적.
