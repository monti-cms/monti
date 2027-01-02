# @monti-cms/ai

English | [한국어](README.ko.md)

Monti's server-side AI assistant package: turns your site's `Operation` tree into Vercel AI SDK v7 tools with approval gates for mutations, and streams `UIMessageChunk` chats.

## Setup

Register `ai()` in `monti.config.ts`, apply its migrations alongside core migrations, and start the assistant alongside `startMonti`:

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

`startAi` checks at startup that `ai()` is registered on `monti` and that every entry in `exclude` exists in `monti.spec()` (throwing `MontiError("BAD_REQUEST")` on typos).

## Built-in Providers & Settings

`@monti-cms/ai` registers `keyServices` for five providers (`openai`, `anthropic`, `google`, `openrouter`, `openai-compatible`) on `@monti-cms/core`'s encrypted key store (`monti.keys.*`). Provider keys are always read via `monti.withStoredKey` — environment variables such as `OPENAI_API_KEY` or `OPENAI_BASE_URL` are ignored.

`openai-compatible` is for any server that follows the OpenAI API (Chat Completions and `GET /models`), such as Kimi. Its keys carry their own `base_url`, which must be a public `https://` address. Every request resolves the host, refuses non-public IPs, connects only to the IPs it verified, and never follows redirects.

```ts
// 1. Store and check a key via core
// The service must be one a plugin registers; `monti.keys.services()` lists them.
const key = await monti.keys.create({ service: "openai", name: "OpenAI", secret: "sk-..." });

// An OpenAI-compatible key also needs the API address
await monti.keys.create({
  service: "openai-compatible",
  name: "Kimi",
  secret: "sk-...",
  base_url: "https://api.moonshot.ai/v1",
});

// 2. Fetch available models directly from the provider API (no DB cache)
const models = await assistant.models.list({ keyId: key.id });

// 3. Configure the site default key + model pair
await assistant.settings.update({
  keyId: key.id,
  model: models[0].id,
  expectedKeyTarget: { service: key.service, baseUrl: key.base_url },
});
```

The default model belongs to the key's provider and normalized API address. Changing either leaves the default model unset until another is selected; returning to the original target restores its model if no new selection replaced it. Renaming or rotating a key does not unset the model. `expectedKeyTarget` is optional: pass the target reviewed when selecting the model to reject stale settings saves with `CONFLICT`; omitting it selects for the current target.

On upgrade, apply all migrations as above. `0002-model-target` preserves existing valid defaults by associating them with the currently stored target; it cannot determine whether an old model was already stale before the upgrade.

## API

| Method | Description |
|---|---|
| `ai(options?)` | Core plugin registering the `ai` schema migrations (`settings`, `conversations`, `messages`), 5 built-in `keyServices`, and optional `exclude` list (`<resource>.<action>` or `<resource>.*`) |
| `startAi({ db, monti })` | Validates plugin registration and `exclude`, builds AI SDK tools from `monti.spec()`, and returns `MontiAi` |
| `settings.get()` / `settings.update(input)` | Gets or partially updates the site default `{ keyId, model }` pair |
| `models.list({ keyId, signal? })` | Fetches models directly from the stored key's provider API |
| `conversations.{list, create, get, delete}` | Manages stored conversations and their persisted `UIMessage[]` history |
| `run(input)` | Streams `ReadableStream<UIMessageChunk>` (`@ai-sdk/react` `useChat` compatible) for stored chats (`{ conversationId, message }`), tool approval resumes (`{ conversationId, approvals }`), or stateless bubble chats (`{ messages }`, no DB writes and no server CMS tools). Pass optional `{ keyId, model }` to override the default model for a single run |

## Tool Exposure & Approval

- All non-sensitive operations in `monti.spec()` (core and plugins) except `exclude` are exposed as `<resource>_<action>` tools.
- `read` operations execute immediately (`"not-applicable"`).
- `write` and `effect` operations pause with `tool-approval-request` (`"user-approval"`), save the `approval-requested` state in `ai.messages`, and execute sequentially (`toolCallConcurrency: 1`) only after `run({ conversationId, approvals })` persists the user's decision.
- `@monti-cms/ai` core (`db/`·`providers/`·`tools/`·`run/`) stays HTTP-agnostic; mount the Web Standard HTTP/SSE handler from `@monti-cms/ai/http` and connect browsers with `@monti-cms/ai/client`.

## HTTP & SSE Handler (`@monti-cms/ai/http`)

`createAiHttpHandler` exposes all AI endpoints over Web Standard `Request` / `Response`, validates the admin session cookie via `monti.session.get` (same `"monti_session"` default cookie name and error JSON format as `@monti-cms/http`), enforces strict JSON schemas and a 1 MiB body limit, forwards `request.signal`, and streams `/run` as AI SDK v7 UI Message SSE (`Cache-Control: no-store` on every response):

```ts
import { createAiHttpHandler } from "@monti-cms/ai/http";

export const aiHandler = createAiHttpHandler({
	ai: assistant,
	monti,
	basePath: "/api/ai", // default; "" or "/" mounts at root
	cookie: { name: "monti_session" }, // default
});
```

| Method | Path | Calls | Response |
|---|---|---|---|
| `GET` | `/settings` | `ai.settings.get()` | `200` JSON |
| `PATCH` | `/settings` | `ai.settings.update(body)` | `200` JSON |
| `GET` | `/models?keyId=...` | `ai.models.list({ keyId, signal })` | `200` JSON |
| `GET` | `/conversations` | `ai.conversations.list()` | `200` JSON |
| `POST` | `/conversations` | `ai.conversations.create(body)` | `201` JSON |
| `GET` | `/conversations/:id` | `ai.conversations.get({ id })` | `200` JSON |
| `DELETE` | `/conversations/:id` | `ai.conversations.delete({ id })` | `204` empty |
| `POST` | `/run` | `ai.run({ ...body, signal })` | `200` SSE (`createUIMessageStreamResponse`) |

## Browser Client (`@monti-cms/ai/client`)

`@monti-cms/ai/client` has zero runtime dependencies on server code or external packages and provides typed REST calls plus `chatTransportOptions` for AI SDK v7's `DefaultChatTransport`:

```ts
import { createAiClient } from "@monti-cms/ai/client";
import { DefaultChatTransport } from "ai";

const aiClient = createAiClient({ baseUrl: "/api/ai" });

// Settings, models, conversations
const settings = await aiClient.settings.get();
const conversation = await aiClient.conversations.create({ title: "Draft" });

// Stored chat (and tool approval resumes) via DefaultChatTransport
const storedTransport = new DefaultChatTransport(
	aiClient.chatTransportOptions({ conversationId: conversation.id }),
);

// Stateless editor bubble chat (no conversationId)
const bubbleTransport = new DefaultChatTransport(aiClient.chatTransportOptions());
```

## Admin UI (`@monti-cms/ai/admin`)

Pass the default export of `@monti-cms/ai/admin` to `<MontiAdmin />` and load its styles after the admin's. The server must mount `@monti-cms/ai/http` at `/api/ai`.

```tsx
import { MontiAdmin } from "@monti-cms/admin";
import aiAdmin from "@monti-cms/ai/admin";

export const Admin = () => <MontiAdmin plugins={[aiAdmin]} />;
```

```css
@import "@monti-cms/admin/styles.css";
@import "@monti-cms/ai/admin.css";
```

It adds three screens that share one conversation state:

- **`에이전트` page** (`/admin/p/ai/agent`): chat with the assistant, approve or reject its write operations, and reopen or delete past chats.
- **`Monti` status bar popup**: the same conversation on top of any screen. A running answer continues when you expand it to the page.
- **`설정 > AI` tab** (`/admin/settings/ai/model`): pick the site default key and model. Keys come from `도구 > API 키`.

When an approved write finishes, the admin screens showing that resource refresh. A badge on the page and the popup button counts the requests waiting for your answer.

For another address or request options, create the plugin once outside of render. It takes the same options as `createAiClient`, or a ready-made client as `{ client }`:

```ts
import { createAiAdminPlugin } from "@monti-cms/ai/admin";

const aiAdmin = createAiAdminPlugin({ baseUrl: "https://cms.example.com/api/ai", credentials: "include" });
```

The admin UI needs the optional peers `@monti-cms/admin`, `@monti-cms/ui`, `@tanstack/react-query`, `lucide-react`, `react`, and `react-dom`. `pnpm --filter @monti-cms/ai dev` opens it on in-memory data without a server or an AI provider (`?scenario=default|extreme|empty`).
