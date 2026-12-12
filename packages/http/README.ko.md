# @monti-cms/http

[English](README.md) | 한국어

`@monti-cms/core`를 위한 프레임워크 중립 Web Standard REST API 핸들러, 세션 쿠키 인증, 타입 안전 HTTP 클라이언트입니다.

## 서버 핸들러 (`@monti-cms/http`)

`createHttpHandler(monti, options?)`는 `monti.spec()`에 등록된 모든 코어·플러그인 공개 Operation을 표준 `(request: Request) => Promise<Response>` 핸들러로 노출합니다. Next.js Route Handler, Hono, Astro, React Router, SvelteKit, Cloudflare Workers, Bun, Node.js 어디서든 그대로 연결할 수 있습니다.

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

### 핸들러 옵션

| 옵션 | 기본값 | 설명 |
|---|---|---|
| `basePath` | `"/api"` | 마운트 접두 경로. `""` 또는 `"/"`면 루트 기준 매칭 |
| `cookie.name` | `"monti_session"` | 세션 쿠키 이름 |
| `cookie.path` | `"/"` | 쿠키 `Path` 속성 |
| `cookie.sameSite` | `"lax"` | 쿠키 `SameSite` 속성 (`"lax"` \| `"strict"` \| `"none"`). `"none"`이면 `Secure` 자동 강제 |
| `cookie.secure` | 자동 (`https:` 또는 `sameSite: "none"`) | 쿠키 `Secure` 속성. TLS 종료 리버스 프록시 앞단에서는 `true` 명시 |
| `cookie.maxAge` | `2_592_000` (30일) | 쿠키 `Max-Age` 초 |

### REST 매핑과 인증

- `GET /<base>/<resource>` → `<resource>.list` (단일 리소스는 `<resource>.get`)
- `GET /<base>/<resource>/:id` → `<resource>.get`
- `POST /<base>/<resource>` → `<resource>.create` (`201`, 단 `session.create`는 `200 { ok: true }`)
- `PATCH /<base>/<resource>/:id` 또는 `PATCH /<base>/<resource>` → `<resource>.update`
- `DELETE /<base>/<resource>/:id` 또는 `DELETE /<base>/<resource>` → `<resource>.delete` (`undefined` 반환 시 `204`)
- `POST /<base>/<resource>/<action>` → 고유 액션 `<resource>.<action>`
- 쓰기 요청에 `?dryRun=true`를 붙이면 DB나 쿠키를 바꾸지 않고 `monti.dryRun`으로 결과를 미리 봅니다.
- `POST /admin`, `POST /session`, `GET /session`을 제외한 모든 엔드포인트는 유효한 `HttpOnly` 세션 쿠키가 필요합니다.

## HTTP 클라이언트 (`@monti-cms/http/client`)

`@monti-cms/http/client`는 브라우저와 서버 런타임 어디서나 쓸 수 있는 프레임워크 무관 타입 안전 Proxy 클라이언트를 제공합니다. `@monti-cms/core`는 타입(`import type`)만 참조하므로 브라우저 번들에 코어 런타임 코드가 섞이지 않습니다.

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

// DB를 바꾸지 않고 쓰기 결과를 미리 본다 (?dryRun=true)
const preview = await client.dryRun.entries.update({
	id: items[0].id,
	fields: { title: "미리보기 제목" },
});
```

### 플러그인 Operation 확장

`Monti` 타입에 플러그인 클라이언트 인터페이스를 합쳐 사용합니다.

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
// 플러그인의 쓰기 작업도 `client.dryRun`으로 미리 볼 수 있습니다
const preview = await client.dryRun.tools.ping({ note: "preview" });
```

### 공개 클라이언트 API

- `createHttpClient<M = Monti>(options?: HttpClientOptions): HttpClient<M>`
  - `baseUrl`: API 접두 경로 또는 절대 주소(기본 `"/api"`, 끝 슬래시 제거, `?`·`#` 포함 시 생성 즉시 거절).
  - `fetch`: 사용할 `HttpFetch` 구현(기본 `globalThis.fetch`).
  - `credentials`: 쿠키 전송 정책(기본 `"same-origin"`).
  - `headers`: 정적 `HeadersInit` 또는 동기·비동기 함수. 기본 헤더 위에 호출별 헤더를 대소문자 무관하게 덮어쓰며, JSON 본문 요청에서는 `content-type: application/json`이 항상 최종 적용됩니다.
- 호출별 `HttpCallOptions` (모든 작업의 선택적 두 번째 인자): `{ signal?: AbortSignal, headers?: HeadersInit }`.
- `HttpClientError`: 클라이언트 입력 검증 실패(`400 BAD_REQUEST`), 비-`2xx` 서버 오류 응답(표준 `{ error: { code, message, details } }` 보존, 비-JSON·비표준 응답은 원문이나 요청 비밀값을 노출하지 않고 상태별 기본 코드로 변환), 깨진 `2xx` JSON(`INVALID_RESPONSE`) 시 던져집니다. `fetch`의 네트워크·취소 오류는 감싸지 않고 그대로 전파되며 자동으로 재시도하지 않습니다.
- 공개 타입: `HttpClient`, `HttpDryRunClient`, `HttpClientOptions`, `HttpCallOptions`, `HttpFetch`, `Jsonified`.
