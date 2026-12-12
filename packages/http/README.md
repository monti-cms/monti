# @monti-cms/http

English | [한국어](README.ko.md)

Framework-agnostic Web Standard REST API handler, session cookie auth, and typed HTTP client for `@monti-cms/core`.

## Server Handler (`@monti-cms/http`)

`createHttpHandler(monti, options?)` exposes every public core and plugin Operation from `monti.spec()` as a standard `(request: Request) => Promise<Response>` handler that works in Next.js Route Handlers, Hono, Astro, React Router, SvelteKit, Cloudflare Workers, Bun, and Node.js.

```ts
import { createHttpHandler } from "@monti-cms/http";

export const handler = createHttpHandler(monti, {
	basePath: "/api",
	cookie: {
		name: "monti_session",
		path: "/",
		sameSite: "lax",
	},
});
```

### Handler Options

| Option | Default | Description |
|---|---|---|
| `basePath` | `"/api"` | Mount path prefix. `""` or `"/"` matches from root |
| `cookie.name` | `"monti_session"` | Session cookie name |
| `cookie.path` | `"/"` | Cookie `Path` attribute |
| `cookie.sameSite` | `"lax"` | Cookie `SameSite` attribute (`"lax"` \| `"strict"` \| `"none"`). `"none"` enforces `Secure` |
| `cookie.secure` | Auto (`https:` or `sameSite: "none"`) | Cookie `Secure` attribute. Set `true` behind TLS-terminating proxies |
| `cookie.maxAge` | `2_592_000` (30 days) | Cookie `Max-Age` in seconds |

### REST Mapping & Auth

- `GET /<base>/<resource>` → `<resource>.list` (or `<resource>.get` for singletons)
- `GET /<base>/<resource>/:id` → `<resource>.get`
- `POST /<base>/<resource>` → `<resource>.create` (`201`, except `session.create` → `200 { ok: true }`)
- `PATCH /<base>/<resource>/:id` or `PATCH /<base>/<resource>` → `<resource>.update`
- `DELETE /<base>/<resource>/:id` or `DELETE /<base>/<resource>` → `<resource>.delete` (`204` when `undefined`)
- `POST /<base>/<resource>/<action>` → `<resource>.<action>` for custom actions
- Append `?dryRun=true` on write operations to preview results via `monti.dryRun` without mutating DB or cookies.
- All endpoints except `POST /admin`, `POST /session`, and `GET /session` require a valid `HttpOnly` session cookie.

## HTTP Client (`@monti-cms/http/client`)

`@monti-cms/http/client` provides a framework-agnostic, typed Proxy client for browsers and server runtimes. It imports `@monti-cms/core` types only (`import type`) and adds zero core runtime code to client bundles.

```ts
import { createHttpClient } from "@monti-cms/http/client";

const client = createHttpClient({
	baseUrl: "/api",
	credentials: "same-origin",
});

await client.session.create({ email: "admin@example.com", password: "secret" });
const { items } = await client.entries.list({
	collection: "posts",
	status: "draft",
	publication: ["draft", "changed"],
	where: { views: { from: 10, to: 100 } },
});

// Preview a write without committing to the database (?dryRun=true)
const preview = await client.dryRun.entries.update({
	id: items[0].id,
	fields: { title: "Preview title" },
});
```

### Extending with Plugin Operations

Combine `Monti` with your plugin's client interface:

```ts
import type { Monti } from "@monti-cms/core";
import { createHttpClient } from "@monti-cms/http/client";

interface ToolsClient {
	tools: {
		ping: (input: { note: string }) => Promise<{ pong: string }>;
	};
}

const client = createHttpClient<Monti & ToolsClient>();
const result = await client.tools.ping({ note: "hello" });
// Plugin write operations are also available on `client.dryRun`
const preview = await client.dryRun.tools.ping({ note: "preview" });
```

### Public Client API

- `createHttpClient<M = Monti>(options?: HttpClientOptions): HttpClient<M>`
  - `baseUrl`: API prefix or absolute origin URL (default `"/api"`, trailing slash stripped; `?` and `#` are rejected at creation time).
  - `fetch`: Custom `HttpFetch` implementation (default `globalThis.fetch`).
  - `credentials`: Fetch credentials mode (default `"same-origin"`).
  - `headers`: Static `HeadersInit` or sync/async factory merged case-insensitively before per-call headers. Requests with a JSON body always send `content-type: application/json`.
- Per-call `HttpCallOptions` (optional second argument on every operation): `{ signal?: AbortSignal, headers?: HeadersInit }`.
- `HttpClientError`: Thrown on client input validation failures (`400 BAD_REQUEST`), non-`2xx` responses (preserving server `{ error: { code, message, details } }` or mapping non-JSON/non-standard failures by HTTP status without leaking raw HTML or request secrets), and invalid JSON on `2xx` responses (`INVALID_RESPONSE`). Network and abort errors from `fetch` propagate unmodified with no automatic retries.
- Exported types: `HttpClient`, `HttpDryRunClient`, `HttpClientOptions`, `HttpCallOptions`, `HttpFetch`, `Jsonified`.
