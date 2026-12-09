# `@monti-cms/ai` 개발 기준

이 문서는 `@monti-cms/ai`(`packages/ai`)를 개발할 때 따르는 기준이다. 코어의 계약(`Operation`, `Plugin`, `transaction`, `withStoredKey`)은 [core.md](core.md)를, HTTP 인증·쿠키·오류 응답 규격은 [http.md](http.md)를 따른다.

## 1. 경계와 원칙

판단 기준은 하나다. **"CMS의 `Operation`을 LLM 도구로 연결해 대화를 스트리밍하고, 변경 제안을 보관·승인하며, 단발 텍스트·값을 생성하는 데 필요한가?"**

**`ai`가 하는 일**
- **코어 플러그인 연결 (`aiPlugin`)**: PostgreSQL `ai` 스키마 테이블 마이그레이션(`migrations`), 내장 AI 공급자 키 연결 확인(`keyServices`), 사이트별 도구 제외 목록(`exclude`)을 코어에 등록한다. AI 자체 기능을 CMS `Operation`(`Plugin.operations`)에 추가하지 않는다.
- **키·모델 설정**: 코어의 `api_keys`(`monti.withStoredKey`)에 저장된 키로 내장 공급자(`openai`, `anthropic`, `google`, `openrouter`)의 모델 목록을 조회·캐시하고, 대화용·단발 생성용 키와 모델 선택 및 사이트 공통 지침을 저장한다.
- **CMS `Operation` → LLM 도구 자동 변환**: `monti.spec()`에서 `sensitive: true`가 아닌 모든 작업을 특정 이름 하드코딩 없이 자동으로 LLM 도구로 변환한다.
- **제안 보관과 승인 적용**: 읽기(`read`) 도구는 즉시 호출해 결과를 돌려주고, 변경 작업(`write`·`effect`)은 사전 실행 없이 입력 형식만 검사해 제안(`ai.proposals`)으로 보관한다. 사람이 승인한 제안만 실제로 실행한다(`write` 단계들은 `monti.transaction((tx, trx) => ...)`으로 원자 적용하고 `effect` 단계가 있으면 이어서 실행).
- **채팅 스트리밍과 단발 생성(`completions`)**: 멀티턴 대화 실행·실시간 SSE 스트리밍·중단(`AbortSignal`)과, 대화·제안 저장 및 도구 전송 없이 결과 하나만 바로 생성해 돌려주는 `POST /completions`를 Web Standard HTTP 핸들러(`createAiHttpHandler`)로 제공한다.

**`ai`가 하지 않는 일**
- CMS 데이터 검증·트랜잭션·API 키 암호화 금고 중복 구현(`@monti-cms/core`에 위임).
- 코어나 다른 플러그인의 특정 `Operation` 이름을 하드코딩해 임의로 차단하는 일.
- 관리자 화면 렌더링, 열린 글의 임시 수정 표시(`useDraft`), 답변 Markdown 화면 렌더링(`@monti-cms/admin`, `@monti-cms/mdx`).
- 서버 환경 변수(`OPENAI_API_KEY` 등) 암묵 조회 및 공개 API의 테스트 전용 가짜 공급자 노출.

## 2. 공개 API

```ts
import type { Database, Monti, Plugin } from "@monti-cms/core";
import type { Kysely } from "kysely";

/** `startMonti`가 돌려주는 서버 엔진(`withStoredKey` 포함). */
export type StartedMonti = Monti & {
	withStoredKey<T>(key: { id: string; service: string }, use: (apiKey: string) => Promise<T>): Promise<T>;
};

/** 코어 리소스 트리에서 자동 추출한 `<resource>.<action>` 및 `<resource>.*` 자동완성 후보(+ 타 플러그인 작업 문자열 허용). */
export type AiExcludeTarget = CoreOperationPath | CoreResourceWildcard | (string & {});

export interface AiPluginOptions {
	/** LLM 도구 노출과 실행에서 제외할 `<resource>.<action>` 또는 `<resource>.*` 목록. */
	exclude?: readonly AiExcludeTarget[];
}

export interface AiCookieOptions {
	/** 세션 쿠키 이름 (기본: `"monti_session"`). */
	name?: string;
}

export interface AiHttpHandlerOptions {
	/** 핸들러가 마운트된 접두 경로 (기본: `"/api/ai"`). */
	basePath?: string;
	/** 세션 검증에 읽을 쿠키 설정 (`@monti-cms/http`와 동일 기본값). */
	cookie?: AiCookieOptions;
}

export interface CreateAiHttpHandlerInput {
	db: Kysely<Database>;
	monti: StartedMonti;
}

export type AiHttpHandler = (request: Request) => Promise<Response>;

export function aiPlugin(options?: AiPluginOptions): Plugin;
export function createAiHttpHandler(input: CreateAiHttpHandlerInput, options?: AiHttpHandlerOptions): AiHttpHandler;
```

- **사용 모양**: `monti.config.ts`의 `plugins`에 `aiPlugin({ exclude })`를 넣고, 서버에서는 `createAiHttpHandler({ db, monti })`로 핸들러를 만든다. 핸들러는 `monti.config.get()`의 `plugins`에서 등록된 `aiPlugin` 설정을 읽으며, `aiPlugin`이 빠져 있거나 `exclude`에 `monti.spec()`에 없는 이름이 적혀 있으면 설정 오류로 거절한다.

## 3. 데이터베이스 구조 (`ai` 스키마)

PostgreSQL `public` 스키마는 코어와 컬렉션 테이블 전용이다([core.md](core.md) 5절). `@monti-cms/ai` 마이그레이션은 전용 스키마 `ai`에 아래 5개 테이블을 둔다.

| 테이블 | 역할 |
|---|---|
| `ai.settings` | 단일 설정 행(`id = true`). 대화용(`chat_key_id`, `chat_model`)·단발 생성용(`completion_key_id`, `completion_model`) 키/모델 선택과 공통 지침(`instructions`) |
| `ai.key_models` | API 키별 공급자 모델 목록 캐시(`models`, `fetched_at`, `failed_at`). 코어 `api_keys` 삭제 시 `ON DELETE CASCADE`로 함께 정리 |
| `ai.conversations` | 대화방(`title`, `created_at`, `updated_at`)과 같은 대화의 동시 실행 방지 잠금(`run_id`, `run_started_at`) |
| `ai.messages` | 대화 안의 순서(`position`)별 메시지(`role`: `'user' \| 'assistant' \| 'tool'`, `parts`, `model`) |
| `ai.proposals` | 쓰기 제안 묶음(`status`: `'pending' \| 'applied' \| 'rejected'`, `steps`, `baselines`, `decided_at`) |

```mermaid
erDiagram
  api_keys ||--o| ai_settings : "chat_key_id / completion_key_id (ON DELETE SET NULL)"
  api_keys ||--o| ai_key_models : "key_id (ON DELETE CASCADE)"
  ai_conversations ||--o{ ai_messages : "conversation_id (ON DELETE CASCADE)"
  ai_messages ||--o{ ai_proposals : "conversation_id, message_id (ON DELETE CASCADE)"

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
    jsonb parts
    text model
    timestamptz created_at
  }

  ai_proposals {
    uuid id PK
    uuid conversation_id FK
    uuid message_id FK
    text status
    jsonb steps
    jsonb baselines
    timestamptz created_at
    timestamptz decided_at
  }
```

## 4. 도구 변환과 노출 규칙

`monti.spec()`의 작업 목록에서 특정 작업 이름을 하드코딩하지 않고 아래 두 가지 규칙으로만 LLM 도구를 구성한다. 제외된 작업은 LLM이 이름을 추측해 호출해도 실행기에서 똑같이 차단한다.

1. **`spec.sensitive === true` 자동 제외**: 비밀번호·세션 토큰·API 키·업로드 티켓처럼 민감으로 표시된 작업은 코어든 외부 플러그인이든 자동으로 제외한다.
2. **`options.exclude` 사용자 제외**: 사이트 설정에 지정된 `<resource>.<action>` 또는 `<resource>.*` 작업을 제외한다(예: 영구 삭제나 발행을 AI 제안에서도 막고 싶은 사이트는 `exclude`로 제어한다).

- **이름·스키마 변환**: 공급자 도구 이름 규칙(`^[a-zA-Z0-9_-]{1,64}$`)에 맞춰 `<resource>.<action>`을 `<resource>_<action>`으로 매핑하고(변환 이름 충돌 시 초기화 오류), 입력 JSON Schema에서 내부 연결용 `__preset_id` 속성은 숨긴다. 코어 내장 작업에는 기본 요약 설명을 붙이고, 외부 플러그인이 추가한 작업(`read`·`write`·`effect`)도 코드 수정 없이 이름과 입력 스키마만으로 바로 도구화된다.

## 5. 제안 보관과 승인

### 5.1 도구 실행과 제안 생성 (`write` · `effect` 단일 규칙)

- **읽기 (`kind === "read"`)**: `monti.<resource>.<action>(input)`을 즉시 호출해 결과를 LLM에 돌려준다.
- **변경 작업 (`kind === "write" | "effect"`) — 실행 없이 입력 검사 후 제안 저장**:
  - 제안 생성 단계에서는 DB나 외부 서비스를 미리 실행하지 않고, 명세의 입력 스키마(글·템플릿 쓰기는 현재 `monti.schema.get()`의 컬렉션·필드 및 `validateDoc` 본문 구조 포함)만 검사한다.
  - 입력 형식이 잘못되었으면 제안에 넣지 않고 오류 메시지를 도구 결과(`isError: true`)로 돌려주어 LLM이 고쳐서 다시 호출하게 한다.
  - 명세의 입력 스키마에 `__preset_id`가 있는 생성·복제 작업은 제안에 담을 때 실행기가 소문자 UUID를 발급해 `__preset_id`에 고정 저장하고 생성 예정 `id`를 도구 결과로 알려 주어, 뒤따르는 제안 단계가 그 `id`를 참조할 수 있게 한다(LLM이 임의 값을 보내도 덮어쓴다).
  - 단계(`{ operation, kind, input }`)를 현재 활성 `'pending'` 제안에 순서대로 추가하고(실행 도중 앞선 제안이 이미 승인·거절되었으면 새 `'pending'` 제안으로 분기), 승인 전 대기 안내를 돌려준다.

### 5.2 덮어쓰기 충돌 방지(`409`)와 승인 실행

- **덮어쓰기 충돌 방지**: 제안 이전에 이미 존재하던 대상을 변경하는 `write` 단계는 제안 생성 시점의 커밋된 상태(`baselines`)를 대상별로 기록해 둔다. 승인 시점에 그 대상이 제안 이후 사람에 의해 먼저 수정되어 상태가 달라졌으면 덮어쓰지 않고 `409 CONFLICT`로 거절한다(같은 제안 앞 단계에서 `__preset_id`로 새로 만들 대상은 비교에서 제외한다).
- **다중 대상 부분 선택 (`selectedIds`)**: `ids` 배열을 받는 다건 작업 단계는 승인 요청 `{ selectedIds?: Record<number, string[]> }`로 일부 ID만 추려 적용할 수 있다(빈 배열이나 원래 `ids` 밖의 ID는 `400 BAD_REQUEST`).
- **승인 (`POST <base>/proposals/:id/apply`)**: 제안 행을 잠가 `'pending'` 상태와 노출 정책·충돌(`baselines`)을 확인한 뒤, `write` 단계들을 `monti.transaction(async (tx, trx) => ...)`으로 원자 적용하고 `effect` 단계가 있으면 순서대로 직접 실행해 제안 상태를 `'applied'`로 마감한다(`write` 트랜잭션 단계에서 실패하면 전체 롤백되어 외부 `effect`는 실행되지 않고 제안은 `'pending'`으로 남는다).
- **거절 (`POST <base>/proposals/:id/reject`)**: `'pending'` 제안을 `'rejected'`로 바꾸며, 이미 결정된 제안은 `409 CONFLICT`로 거절한다.

## 6. 공급자 · 채팅 스트리밍 · 단발 생성 · HTTP API

### 6.1 공급자와 보안

- **내장 공급자 4종**: `"openai"`, `"anthropic"`, `"google"`, `"openrouter"`의 `keyServices` 연결 확인과 모델 호출을 제공한다.
- **키 유출 차단**: 고정된 공식 HTTPS 주소로만 요청하고(서버 환경 변수 미사용), `redirect: "error"`로 리다이렉트를 차단하며, HTTP 응답·저장 메시지·SSE 이벤트 전 구간에서 API 키 원문이 오류 문자열에 섞여 나가지 않게 마스킹한다. 모든 외부 요청에는 시간 상한(`AbortSignal.timeout`)을 둔다.

### 6.2 채팅 스트리밍(`runs`)과 단발 생성(`completions`)

- **채팅 실행 (`POST <base>/conversations/:id/runs`)**:
  - 같은 대화에서 이미 실행이 돌고 있으면 `409 CONFLICT`로 막고, 완료·오류·연결 중단(`request.signal`) 시 내 실행 잠금만 안전하게 해제한다.
  - 최대 20스텝 안에서 모델 호출과 도구 실행을 반복하며 완료된 메시지를 즉시 저장한다. 응답은 `text/event-stream; charset=utf-8` SSE 스트림으로 텍스트 조각, 도구 호출·결과, 제안 생성·갱신, 완료·오류 이벤트를 순서대로 보낸다.
- **단발 생성 (`POST <base>/completions`)**:
  - 칸 채우기·요약·대체 텍스트 생성 등 채팅과 무관한 무상태 1회 요청이다. 대화·메시지·제안 테이블에 아무것도 저장하지 않고 CMS 도구 목록도 보내지 않는다.
  - 입력(`{ prompt, context?, schema? }`)을 받아 `ai.settings`의 단발 생성 슬롯(`completion_key_id`·`completion_model`, 미설정 시 대화 슬롯 `chat_key_id`·`chat_model`, 둘 다 없으면 `400 BAD_REQUEST`)을 1회 호출해 `200 { value }` JSON으로 반환한다.

### 6.3 HTTP 엔드포인트와 공통 규격

| 메서드 | 상대 경로 (`<base>` 뒤) | 동작 | 응답 |
|---|---|---|---|
| `GET` | `/settings` | AI 설정 조회 | `200` JSON |
| `PATCH` | `/settings` | AI 설정 수정 (없는 키 또는 비-AI 서비스 키는 `400`) | `200` JSON |
| `GET` | `/keys/:id/models` | 저장된 AI 키의 캐시된 모델 목록 조회 | `200` JSON |
| `POST` | `/keys/:id/models/refresh` | 공급자에서 모델 목록을 새로 받아 `ai.key_models` 갱신 | `200` JSON |
| `GET` | `/conversations` | 대화방 목록 최신순 조회 | `200` JSON |
| `POST` | `/conversations` | 새 대화방 생성 (`{ title? }`) | `201` JSON |
| `GET` | `/conversations/:id` | 대화방 상세 조회 (`messages`, `proposals` 포함) | `200` JSON |
| `DELETE` | `/conversations/:id` | 대화방 삭제 (실행 중이면 `409`) | `204` |
| `POST` | `/conversations/:id/runs` | 사용자 메시지 전송 및 SSE 스트리밍 실행 | `200` `text/event-stream` |
| `GET` | `/proposals` | 제안 목록 조회 (`?conversation_id=`, `?status=`) | `200` JSON |
| `GET` | `/proposals/:id` | 제안 단건 조회 | `200` JSON |
| `POST` | `/proposals/:id/apply` | 제안 원자 승인 적용 (`{ selectedIds? }`) | `200` JSON |
| `POST` | `/proposals/:id/reject` | 제안 거절 | `200` JSON |
| `POST` | `/completions` | 무저장 · 무도구 단발 값 생성 (`{ prompt, context?, schema? }`) | `200` `{ value }` |

- **인증·본문·오류 (`@monti-cms/http` 동일 규격)**: 모든 요청은 세션 쿠키(`monti.session.get({ token })`) 인증을 거치며(`401`), 본문 `1 MiB` 상한(`413`)·비어 있지 않은 본문의 `Content-Type: application/json`(`400`)·`404`/`405`(`Allow` 헤더)·`Cache-Control: no-store`·`MontiError` JSON 오류 응답 매핑(`400`/`401`/`403`/`404`/`409`/`500`)을 동일하게 적용한다.

## 7. 폴더 구조와 코드 규칙

단방향 층 구조, 함수 본문 30줄 제한(빈 줄 제외), `types.ts` 타입 전용 규칙, `agent-guard` 펜스를 따른다.

```text
packages/ai/src/
├── index.ts                [공개 API] aiPlugin, createAiHttpHandler 및 공개 타입 export
│
├── db/                     층 0: PostgreSQL ai 스키마 타입·마이그레이션·저장소 쿼리 (내부 폴더 import 금지)
│   ├── types.ts            [타입] StartedMonti, AiTables 및 각 테이블 행 타입
│   ├── migrations/
│   │   └── 0001-initial.ts ai 스키마·5개 테이블 생성 및 settings 초기 행 시드
│   └── store.ts            설정·모델 캐시·대화·메시지·제안 CRUD 및 동시 실행 잠금 쿼리
│
├── providers/              층 1: LLM 공급자 어댑터와 키·모델 조회 (db만 import 가능)
│   ├── types.ts            [타입] BuiltInService, ModelInfo, ModelTurnInput, ProviderEvent
│   ├── endpoints.ts        공식 주소, redirect·타임아웃 제어 fetch, 오류 비밀값 마스킹
│   ├── adapters.ts         OpenAI · Anthropic · Google · OpenRouter AI SDK 어댑터
│   └── models.ts           keyServices 연결 확인 및 공급자 모델 목록 조회·캐시 갱신
│
├── tools/                  층 1: CMS Operation → LLM 도구 자동 변환 (db만 import 가능)
│   ├── types.ts            [타입] AiExcludeTarget, AiPluginOptions, ToolDefinition
│   ├── descriptions.ts     코어 작업 기본 설명 조회(타 플러그인 작업 자동 폴백)
│   └── build.ts            sensitive·exclude 필터링, 이름 변환·충돌 검사, 결과 안전 직렬화
│
├── proposals/              층 2: 제안 기록·충돌 검사·승인 적용 (db, tools만 import 가능)
│   ├── types.ts            [타입] ProposalStep, TargetBaseline, ApplyProposalInput
│   ├── baseline.ts         대상별 최초 커밋 상태 기록 및 덮어쓰기 충돌 비교
│   ├── stage.ts            입력·스키마 형식 검사, __preset_id 고정 발급, 제안 단계 기록
│   └── apply.ts            selectedIds 검증 및 승인(monti.transaction + effect 실행)·거절 처리
│
├── run/                    층 3: 채팅 루프·단발 생성·플러그인 조립 (db, providers, tools, proposals 조합)
│   ├── types.ts            [타입] RunRequestInput, SseEvent, CompletionInput, ResolvedAiOptions
│   ├── plugin.ts           aiPlugin 생성 및 등록 설정 해석
│   ├── completions.ts      무저장 · 무도구 단발 생성 실행
│   └── loop.ts             멀티턴 실행 루프, 도구 분배, AbortSignal 중단 처리
│
├── http/                   층 4: Web Standard HTTP·SSE 핸들러 (하위 모든 층 조합)
│   ├── types.ts            [타입] AiCookieOptions, AiHttpHandlerOptions, CreateAiHttpHandlerInput, AiHttpHandler
│   ├── protocol.ts         쿠키 읽기, 세션 인증, 1 MiB 본문 파싱, JSON·오류·SSE Response 생성
│   ├── routes.ts           경로·메서드 매칭(404/405) 및 엔드포인트 디스패치
│   └── handler.ts          createAiHttpHandler 메인 파이프라인
│
└── __test__/               [테스트 도우미] 실제 PostgreSQL 테스트 DB 및 로컬 node:http LLM 대역 서버
```

- **단방향 의존**: `db/` → `providers/` · `tools/`(서로 import 금지) → `proposals/`(`db`, `tools`만) → `run/` → `http/` → `index.ts`. 제품 코드는 `src/__test__/`를 import하지 않는다.
- **테스트 방식**: DB 모킹 없이 실제 PostgreSQL에서 검증하고, LLM 호출은 외부 네트워크 없이 로컬 `node:http` 대역 서버(`src/__test__/`)에 실제 AI SDK를 연결해 검증한다.

## 8. 작업 단계

1. **기반 세팅 (완료)**: 구버전 소스 제거, `packages/ai` 펜스 구성 및 루트·CI 연결.
2. **1단계 (`db/`)**: `docs/acceptance/ai/db.md` AC 승인 → `ai` 스키마 마이그레이션, 외래 키(`CASCADE`·`SET NULL`), CRUD 및 동시 실행 잠금 검증.
3. **2단계 (`tools/`)**: `docs/acceptance/ai/tools.md` AC 승인 → `sensitive`·`exclude`(개별·와일드카드·오타 검증) 필터링, 이름 변환, `__preset_id` 숨김, 결과 직렬화 검증.
4. **3단계 (`proposals/`)**: `docs/acceptance/ai/proposals.md` AC 승인 → 입력 형식 검사, `__preset_id` 고정 발급, 제안 단계 기록, 덮어쓰기 충돌(`409`), `selectedIds`, 승인(`transaction` + `effect` 실행)·거절 검증.
5. **4단계 (`providers/`)**: `docs/acceptance/ai/providers.md` AC 승인 → `redirect: "error"`·타임아웃, 전 구간 비밀값 마스킹, 4종 AI SDK 어댑터, `keyServices`, 모델 캐시 갱신 검증.
6. **5단계 (`run/`)**: `docs/acceptance/ai/run.md` AC 승인 → 멀티턴 실행 루프, 읽기·쓰기 분배, `AbortSignal` 중단, 동시 실행 차단, 단발 `completions` 검증.
7. **6단계 (`http/` + `index.ts`)**: `docs/acceptance/ai/http.md` AC 승인 → 쿠키 인증, 1 MiB 상한, REST·SSE 엔드포인트 통합 검증, `README.md`·`README.ko.md` 및 Stryker 마무리.

## 9. 정하지 않은 것 (추후 필요 시)

- 관리자 화면 전용 클라이언트 도구(`screen.*`, `list.*`) 연결 계약: `@monti-cms/admin` 리팩토링 설계 시 화면 흐름에 맞춰 함께 정한다.
- 긴 리치 텍스트 본문의 부분 편집 보조 도구(`body.read` / `body.edit`).
- OpenAI 호환 커스텀 엔드포인트(`compatible`) 설정, API 키별 토큰 사용량·예산 기능, 외부 파일 다운로드 업로드 도구.
