# @monti-cms/ai

English | [한국어](README.ko.md)

Monti's server-side AI assistant package: turns your site's `Operation` tree into Vercel AI SDK v7 tools with approval gates for mutations, streams `UIMessageChunk` chats, and generates single-shot values.

## Setup

Register `ai()` in `monti.config.ts`, apply its migration alongside core migrations, and start the assistant alongside `startMonti`:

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
import { coreMigrations, migrate, startMonti } from "@monti-cms/core";

const monti = startMonti({ db, schema, config, schemaFile, configFile, secret });
await migrate(db, "@monti-cms/core", coreMigrations);
for (const plugin of config.plugins ?? []) {
	if (plugin.migrations) await migrate(db, plugin.name, plugin.migrations);
}

const assistant = await startAi({ db, monti });
```

`startAi` checks at startup that `ai()` is registered on `monti` and that every entry in `exclude` exists in `monti.spec()` (throwing `MontiError("BAD_REQUEST")` on typos).

## Built-in Providers & Settings

`@monti-cms/ai` registers `keyServices` for four providers (`openai`, `anthropic`, `google`, `openrouter`) on `@monti-cms/core`'s encrypted key store (`monti.keys.*`). Provider keys are always read via `monti.withStoredKey` — environment variables such as `OPENAI_API_KEY` or `OPENAI_BASE_URL` are ignored.

```ts
// 1. Store and check a key via core
const key = await monti.keys.create({ service: "openai", name: "OpenAI", secret: "sk-..." });

// 2. Fetch available models directly from the provider API (no DB cache)
const models = await assistant.models.list({ keyId: key.id });

// 3. Configure the site default key + model pair
await assistant.settings.update({ keyId: key.id, model: models[0].id });
```

## API

| Method | Description |
|---|---|
| `ai(options?)` | Core plugin registering the `ai` schema migration (`settings`, `conversations`, `messages`), 4 built-in `keyServices`, and optional `exclude` list (`<resource>.<action>` or `<resource>.*`) |
| `startAi({ db, monti })` | Validates plugin registration and `exclude`, builds AI SDK tools from `monti.spec()`, and returns `MontiAi` |
| `settings.get()` / `settings.update(input)` | Gets or partially updates the site default `{ keyId, model }` pair |
| `models.list({ keyId, signal? })` | Fetches models directly from the stored key's provider API |
| `conversations.{list, create, get, delete}` | Manages stored conversations and their persisted `UIMessage[]` history |
| `run(input)` | Streams `ReadableStream<UIMessageChunk>` (`@ai-sdk/react` `useChat` compatible) for stored chats (`{ conversationId, message }`), tool approval resumes (`{ conversationId, approvals }`), or stateless bubble chats (`{ messages }`, no DB writes and no server CMS tools). Pass optional `{ keyId, model }` to override the default model for a single run |
| `complete({ prompt, schema?, signal? })` | Stateless one-shot text or JSON-Schema-validated structured value generation using the default `{ keyId, model }` |

## Tool Exposure & Approval

- All non-sensitive operations in `monti.spec()` (core and plugins) except `exclude` are exposed as `<resource>_<action>` tools.
- `read` operations execute immediately (`"not-applicable"`).
- `write` and `effect` operations pause with `tool-approval-request` (`"user-approval"`), save the `approval-requested` state in `ai.messages`, and execute sequentially (`toolCallConcurrency: 1`) only after `run({ conversationId, approvals })` persists the user's decision.
- HTTP routes, session cookie auth, and SSE framing are intentionally outside `@monti-cms/ai` so your app or framework adapter composes `@monti-cms/ai` and `@monti-cms/http` together.
