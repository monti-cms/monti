# @monti-cms/ai

[English](README.md) | 한국어

Monti의 서버 측 AI 어시스턴트 패키지입니다. 사이트의 `Operation` 트리를 Vercel AI SDK v7 도구로 자동 변환하고, 쓰기·외부 효과 작업은 승인을 거쳐 실행하며, 표준 `UIMessageChunk` 채팅 스트림과 단발 값 생성을 제공합니다.

## 설정

`monti.config.ts`에 `ai()` 플러그인을 등록하고 마이그레이션을 적용한 뒤, `startMonti`와 함께 `startAi`를 시작합니다.

```ts
// monti.config.ts
import type { MontiConfig } from "@monti-cms/core";
import { ai } from "@monti-cms/ai";

export default {
	name: "My Site",
	plugins: [ai({ exclude: ["trash.delete"] })],
} satisfies MontiConfig;
```

```ts
import { startAi } from "@monti-cms/ai";
import { migrateMonti, startMonti } from "@monti-cms/core";

await migrateMonti({ db, schema, config });
const monti = startMonti({ db, schema, config, schemaFile, configFile, secret });
const assistant = await startAi({ db, monti });
```

`startAi`는 시작 시점에 `ai()` 플러그인 등록 여부와 `exclude`에 적은 작업 이름이 `monti.spec()`에 존재하는지 검사해 오타를 `MontiError("BAD_REQUEST")`로 바로 잡아냅니다.

## 내장 공급자와 기본 설정

`@monti-cms/ai`는 4종 AI 공급자(`openai`, `anthropic`, `google`, `openrouter`)의 `keyServices`를 `@monti-cms/core`의 암호화 키 저장소(`monti.keys.*`)에 등록합니다. 공급자 키는 항상 `monti.withStoredKey`로만 꺼내 쓰며 `OPENAI_API_KEY`, `OPENAI_BASE_URL` 같은 서버 환경 변수는 무시합니다.

```ts
// 1. 코어 키 저장소에 API 키 저장
const key = await monti.keys.create({ service: "openai", name: "OpenAI", secret: "sk-..." });

// 2. 공급자 API에서 사용 가능한 모델 목록 직접 조회 (DB 캐시 없음)
const models = await assistant.models.list({ keyId: key.id });

// 3. 사이트 기본 키·모델 1쌍 설정
await assistant.settings.update({ keyId: key.id, model: models[0].id });
```

## API

| 메서드 | 설명 |
|---|---|
| `ai(options?)` | `ai` 스키마 마이그레이션(`settings`, `conversations`, `messages`), 내장 4종 `keyServices`, 선택 `exclude` 목록(`<resource>.<action>` 또는 `<resource>.*`)을 등록하는 코어 플러그인 |
| `startAi({ db, monti })` | 플러그인 등록과 `exclude`를 검증하고 `monti.spec()`으로 AI SDK 도구를 만들어 `MontiAi`를 반환 |
| `settings.get()` / `settings.update(input)` | 사이트 기본 `{ keyId, model }` 1쌍을 조회하거나 부분 수정 |
| `models.list({ keyId, signal? })` | 저장된 키의 공급자 API에서 모델 목록을 직접 조회 |
| `conversations.{list, create, get, delete}` | 저장형 대화 목록·생성·`UIMessage[]` 상세 조회·삭제 |
| `run(input)` | 저장형 채팅(`{ conversationId, message }`), 도구 승인 재개(`{ conversationId, approvals }`), 무상태 임시 채팅(`{ messages }`, DB 저장·서버 CMS 도구 없음)을 `@ai-sdk/react` `useChat` 호환 `ReadableStream<UIMessageChunk>`로 실행. 호출 시 선택 `{ keyId, model }`을 함께 넘겨 해당 턴만 다른 모델로 실행 가능 |
| `complete({ prompt, schema?, signal? })` | 기본 `{ keyId, model }`로 서버 CMS 도구·DB 저장 없이 텍스트 또는 JSON Schema 검증 구조화 값을 1회 생성 |

## 도구 노출과 승인

- `monti.spec()`의 작업(코어·플러그인 포함) 중 `sensitive: true`와 `exclude`만 제외하고 모두 `<resource>_<action>` 도구로 노출합니다.
- `read` 작업은 즉시 실행(`"not-applicable"`)합니다.
- `write`·`effect` 작업은 `tool-approval-request`(`"user-approval"`)로 일시정지해 `ai.messages`에 저장하며, `run({ conversationId, approvals })`로 승인 결정을 먼저 DB에 저장한 뒤 순차 실행(`toolCallConcurrency: 1`)합니다.
- `@monti-cms/ai` 본체(`db/`·`providers/`·`tools/`·`run/`)는 HTTP를 모르도록 유지하며, 프레임워크 중립 Web Standard HTTP·SSE 핸들러는 `@monti-cms/ai/http`, 브라우저 클라이언트는 `@monti-cms/ai/client` subpath로 제공합니다.

## HTTP·SSE 핸들러 (`@monti-cms/ai/http`)

`createAiHttpHandler`는 Web Standard `Request`·`Response`로 AI 엔드포인트를 열고, `monti.session.get`으로 관리자 세션 쿠키를 검증하며(`@monti-cms/http`와 동일한 `"monti_session"` 기본 쿠키 이름·오류 JSON 형식), 엄격한 JSON 스키마와 1 MiB 본문 상한을 적용하고 `request.signal`을 전달하며 `/run`을 AI SDK v7 UI Message SSE로 스트리밍합니다(모든 응답에 `Cache-Control: no-store` 포함):

```ts
import { createAiHttpHandler } from "@monti-cms/ai/http";

export const aiHandler = createAiHttpHandler({
	ai: assistant,
	monti,
	basePath: "/api/ai", // 기본값; "" 또는 "/"는 루트 기준
	cookie: { name: "monti_session" }, // 기본값
});
```

| 메서드 | 경로 | 호출 | 응답 |
|---|---|---|---|
| `GET` | `/settings` | `ai.settings.get()` | `200` JSON |
| `PATCH` | `/settings` | `ai.settings.update(body)` | `200` JSON |
| `GET` | `/models?keyId=...` | `ai.models.list({ keyId, signal })` | `200` JSON |
| `GET` | `/conversations` | `ai.conversations.list()` | `200` JSON |
| `POST` | `/conversations` | `ai.conversations.create(body)` | `201` JSON |
| `GET` | `/conversations/:id` | `ai.conversations.get({ id })` | `200` JSON |
| `DELETE` | `/conversations/:id` | `ai.conversations.delete({ id })` | `204` 빈 응답 |
| `POST` | `/run` | `ai.run({ ...body, signal })` | `200` SSE (`createUIMessageStreamResponse`) |
| `POST` | `/complete` | `ai.complete({ ...body, signal })` | `200` JSON |

## 브라우저 클라이언트 (`@monti-cms/ai/client`)

`@monti-cms/ai/client`는 서버 코드나 외부 런타임 패키지를 import하지 않는 브라우저용 클라이언트로, 타입 안전 REST 메서드와 AI SDK v7 `DefaultChatTransport`용 `chatTransportOptions`를 제공합니다:

```ts
import { createAiClient } from "@monti-cms/ai/client";
import { DefaultChatTransport } from "ai";

const aiClient = createAiClient({ baseUrl: "/api/ai" });

// 설정, 모델 목록, 대화 CRUD, 단발 생성
const settings = await aiClient.settings.get();
const conversation = await aiClient.conversations.create({ title: "초안" });
const { value } = await aiClient.complete({ prompt: "제목 추천" });

// DefaultChatTransport로 저장형 채팅 및 도구 승인 재개 연결
const storedTransport = new DefaultChatTransport(
	aiClient.chatTransportOptions({ conversationId: conversation.id }),
);

// 에디터 버블용 무상태 임시 채팅 (conversationId 생략)
const bubbleTransport = new DefaultChatTransport(aiClient.chatTransportOptions());
```
