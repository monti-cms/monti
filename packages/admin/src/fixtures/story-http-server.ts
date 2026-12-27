import type { HttpFetch } from "@monti-cms/http/client";
import { AdminClientError } from "../shared/api/client.ts";
import { createMemoryClient, type MemoryClient } from "../shared/api/memory-client.ts";

// 스토리에서 실제 서버를 대신하는 `fetch`: 받은 HTTP 요청을 메모리 클라이언트의 작업으로 풀어 JSON으로 답하고, 요청을 모두 적어 둔다.

interface StoryRequest {
	method: string;
	/** 서버 주소를 뗀 경로(`/entries`). 이 서버의 주소가 아니면 받은 경로 전체다. */
	path: string;
	query: URLSearchParams;
	credentials: RequestInit["credentials"];
	headers: Headers;
	body: unknown;
}

/** 정해 둔 답. `undefined`면 메모리 클라이언트가 이어서 답한다. */
type StoryAnswer = (request: StoryRequest) => Response | undefined | Promise<Response | undefined>;

const SINGLETONS = new Set(["schema", "config", "session"]);
const WRITE_ACTIONS: Record<string, string> = { PATCH: "update", DELETE: "delete" };
const STATUS: Record<string, number> = {
	BAD_REQUEST: 400,
	UNAUTHORIZED: 401,
	FORBIDDEN: 403,
	NOT_FOUND: 404,
	CONFLICT: 409,
};

function queryValue(raw: string): unknown {
	if (raw === "null") return null;
	if (raw === "true" || raw === "false") return raw === "true";
	return /^\d+$/.test(raw) ? Number(raw) : raw;
}

function inputOf({ query, body }: StoryRequest): Record<string, unknown> {
	const fields = [...new Set(query.keys())].map((key) => {
		const values = query.getAll(key).map(queryValue);
		return [key, values.length > 1 ? values : values[0]];
	});
	return { ...Object.fromEntries(fields), ...(body as object | undefined) };
}

/** `GET /entries/1?locale=ko` → `entries.get({ id: "1", locale: "ko" })`. */
function operationOf(request: StoryRequest) {
	const [resource = "", rest] = request.path.split("/").filter(Boolean).map(decodeURIComponent);
	const input = inputOf(request);
	if (request.method === "POST") return { target: { resource, action: rest ?? "create" }, input };
	const read = rest !== undefined || SINGLETONS.has(resource) ? "get" : "list";
	const action = WRITE_ACTIONS[request.method] ?? read;
	return { target: { resource, action }, input: rest === undefined ? input : { ...input, id: rest } };
}

export function errorJson(code: string, message: string): Response {
	return Response.json({ error: { code, message } }, { status: STATUS[code] ?? 500 });
}

async function answerFrom(client: MemoryClient, request: StoryRequest): Promise<Response> {
	const { target, input } = operationOf(request);
	try {
		const out = await client.call(target, input);
		return out === undefined ? new Response(null, { status: 204 }) : Response.json(out);
	} catch (error) {
		if (error instanceof AdminClientError) return errorJson(error.code, error.message);
		throw error;
	}
}

/** `basePath` 아래에서 답하는 서버 하나. */
export function createStoryServer(basePath = "/api", client = createMemoryClient()) {
	const requests: StoryRequest[] = [];
	const answers: { match: RegExp; answer: StoryAnswer }[] = [];
	let pending = 0;

	const respond = async (request: StoryRequest) => {
		for (const { match, answer } of answers) {
			if (!match.test(`${request.method} ${request.path}`)) continue;
			const response = await answer(request);
			if (response) return response;
		}
		return answerFrom(client, request);
	};

	const fetch: HttpFetch = async (input, init = {}) => {
		const url = new URL(String(input), "https://story.invalid");
		const isOwn = url.pathname.startsWith(`${basePath}/`);
		const request: StoryRequest = {
			method: init.method ?? "GET",
			path: isOwn ? url.pathname.slice(basePath.length) : url.pathname,
			query: url.searchParams,
			credentials: init.credentials,
			headers: new Headers(init.headers),
			body: typeof init.body === "string" ? JSON.parse(init.body) : undefined,
		};
		requests.push(request);
		if (!isOwn) return errorJson("NOT_FOUND", `이 서버의 주소가 아니다: ${url.pathname}`);
		pending += 1;
		try {
			return await respond(request);
		} finally {
			pending -= 1;
		}
	};

	return {
		client,
		fetch,
		requests,
		/** `"GET /entries"` 꼴의 메서드와 경로가 맞는 요청들. */
		sent: (match: RegExp) => requests.filter(({ method, path }) => match.test(`${method} ${path}`)),
		/** 아직 답하지 않은 요청 수. */
		pending: () => pending,
		/** `match`에 맞는 요청의 답을 정해 둔다. 먼저 정한 것이 이긴다. */
		on: (match: RegExp, answer: StoryAnswer) => {
			answers.push({ match, answer });
		},
		/** `match`에 맞는 요청을 돌려준 함수를 부를 때까지 붙잡는다. 그 뒤에는 바로 답한다. */
		hold: (match: RegExp) => {
			let release = () => {};
			const released = new Promise<undefined>((resolve) => {
				release = () => resolve(undefined);
			});
			answers.unshift({ match, answer: () => released });
			return release;
		},
	};
}

export type StoryServer = ReturnType<typeof createStoryServer>;

/** 글이 맨 위 폴더의 이 제목 하나뿐인 서버. */
export function createSinglePostServer(basePath: string, title: string): StoryServer {
	const server = createStoryServer(basePath);
	renameOnlyPost(server, title);
	return server;
}

/** 서버의 글을 이 제목 하나로 바꾼다. */
export function renameOnlyPost({ client }: StoryServer, title: string) {
	client.updateSnapshot((prev) => {
		const post = prev.entries.find(({ collection }) => collection === "posts");
		const others = prev.entries.filter(({ collection }) => collection !== "posts");
		return post
			? { ...prev, entries: [{ ...post, folder_id: null, fields: { ...post.fields, title } }, ...others] }
			: prev;
	});
}
