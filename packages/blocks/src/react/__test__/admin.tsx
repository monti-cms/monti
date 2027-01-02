/// <reference types="vite/client" />
import "@monti-cms/admin/styles.css";
import "@monti-cms/blocks/styles.css";
import { type HttpAdminClient, MontiAdmin, type MontiAdminProps } from "@monti-cms/admin";
import * as site from "@monti-cms/blocks/admin";
import type { Block, Doc } from "@monti-cms/core";
import { createRoot } from "react-dom/client";
import { onTestFinished, vi } from "vitest";
import { type Locator, page, userEvent } from "vitest/browser";

// 공개 `<MontiAdmin />`을 진짜 브라우저에 띄우는 도구. 서버는 글 하나만 아는 가짜 `fetch`다.

const ID = "00000001-0000-4000-8000-000000000001";
const NOW = "2026-12-31T00:00:00.000Z";
const PUBLISHED_UPDATED_AT = "2026-12-30T00:00:00.000Z";
type WireEntry = Awaited<ReturnType<HttpAdminClient["entries"]["get"]>>;

/** 원문이 따로 있는 번역 글로 열 때의 원문 본문과, 원문 블록 `id`에 이어진 번역 블록 `id`. */
export interface Translated {
	source: readonly Block[];
	links?: Readonly<Record<string, string>>;
	/** 원문이 바뀐 뒤 아직 확인하지 않은 블록 `id`. */
	outdated?: readonly string[];
}

const schemaOf = (locales: readonly string[]) => ({
	locales,
	collections: {
		posts: { label: "글", body: true, fields: { title: { type: "text", label: "제목", required: true } } },
	},
});

const allBlocks = (blocks: readonly Block[]): Block[] =>
	blocks.flatMap((block) => [block, ...allBlocks(block.children ?? [])]);

/** 원문 블록마다의 확인 상태. 원문이 바뀐 블록은 다른 글을 확인한 것이다. */
const statusOf = ({ source, links = {}, outdated = [] }: Translated) => ({
	id: ID,
	collection: "posts",
	locale: "en",
	source_locale: "ko",
	fields: { title: { status: "seen", seen_value: "첫 글" } },
	blocks: allBlocks(source).map((block) => {
		const link = links[block.id];
		if (link === undefined) return { id: block.id, status: "unseen" };
		const isOld = outdated.includes(block.id);
		const seen_value = isOld ? { ...block, content: [{ type: "text", text: "예전 글" }] } : block;
		return { id: block.id, status: isOld ? "outdated" : "seen", link, seen_value };
	}),
	removed_blocks: [],
});

/** 글 하나를 읽고 고치고 발행하는 서버. `published`가 있으면 발행한 뒤 고친 글이고, `translated`가 있으면 그 글의 영어 번역이다. */
function postServer(draft: readonly Block[], published?: readonly Block[], translated?: Translated) {
	const saved: Doc[] = [];
	const publishes: unknown[] = [];
	const locale = translated ? "en" : "ko";
	const post: WireEntry = {
		id: ID,
		collection: "posts",
		locale,
		source_locale: "ko",
		folder_id: null,
		slug: "first",
		published_at: published ? NOW : null,
		published_updated_at: published ? PUBLISHED_UPDATED_AT : null,
		created_at: published ? PUBLISHED_UPDATED_AT : NOW,
		updated_at: NOW,
		version: "v1:1:2",
		published_version: published ? "v1:1:1" : null,
		locales: { ko: "draft", [locale]: published ? "changed" : "draft" },
		fields: { title: "첫 글" },
		body: { blocks: [...draft] },
	};
	let publishedBody: Doc | undefined = published ? { blocks: [...published] } : undefined;
	const source: WireEntry = {
		...post,
		locale: "ko",
		slug: "source",
		published_at: null,
		published_updated_at: null,
		version: "v1:1:3",
		published_version: null,
		body: { blocks: [...(translated?.source ?? [])] },
	};
	let revision = 3;
	const nextVersion = () => `v1:1:${++revision}`;
	const touch = () => {
		post.version = nextVersion();
		post.updated_at = new Date(Date.parse(post.updated_at) + 1000).toISOString();
		return { ...post };
	};
	const answers: Record<string, (query: URLSearchParams, body: { body?: Doc }) => unknown> = {
		"GET /session": () => ({ admin: { id: ID, email: "admin@example.dev" } }),
		"GET /schema": () => schemaOf(translated ? ["ko", "en"] : ["ko"]),
		"GET /config": () => ({ name: "블로그", dev: false, storage: false, site: {} }),
		"GET /entries": () => ({ items: [post], next: null, total: 1 }),
		"GET /media": () => ({ items: [], next: null }),
		[`GET /translationStatus/${ID}`]: () => translated && statusOf(translated),
		[`GET /entries/${ID}`]: (query) => {
			if (translated && query.get("locale") !== "en") return source;
			if (query.get("draft") === "true" || post.published_updated_at === null) return post;
			return {
				...post,
				version: post.published_version ?? post.version,
				updated_at: post.published_updated_at,
				body: publishedBody,
			};
		},
		[`PATCH /entries/${ID}`]: (_query, { body }) => {
			if (body) {
				saved.push(body);
				post.body = body;
				if (post.published_at) post.locales = { ...post.locales, [locale]: "changed" };
			}
			return touch();
		},
		"POST /entries/publish": (_query, input) => {
			publishes.push(input);
			post.published_at ??= NOW;
			post.published_updated_at = post.updated_at;
			post.published_version = nextVersion();
			publishedBody = post.body;
			post.locales = { ...post.locales, [locale]: "published" };
			return { ...post };
		},
	};
	const fetch: MontiAdminProps["fetch"] = async (input, init = {}) => {
		const url = new URL(String(input), window.location.origin);
		const path = `${init.method ?? "GET"} ${url.pathname.replace(/^\/api/, "")}`;
		const body = typeof init.body === "string" ? JSON.parse(init.body) : {};
		return Response.json(answers[path]?.(url.searchParams, body) ?? []);
	};
	return { fetch, saved, publishes, locale };
}

export const button = (name: string): Locator => page.getByRole("button", { name, exact: true });

/** 고칠 수 있는 본문. */
export const body = (): Locator => page.getByRole("textbox", { name: "본문" });

/** 편집기 본문에서 `selector`에 맞는 요소. */
export function inBody<T extends HTMLElement = HTMLElement>(selector: string): T {
	const found = document.querySelector<T>(`.ProseMirror ${selector}`);
	if (!found) throw new Error(`본문에 ${selector}이(가) 없다`);
	return found;
}

/** 관리자에 잇는 사이트의 블록 구성. */
export type Site = Pick<
	MontiAdminProps,
	"blocks" | "marks" | "components" | "editorComponents" | "editorMarks" | "codeEditor"
>;

/** `@monti-cms/blocks/admin`을 그대로 이은 구성. */
const { blocks, marks, components, editorComponents, editorMarks, codeEditor } = site;
export const SITE: Site = { blocks, marks, components, editorComponents, editorMarks, codeEditor };

/** `draft`가 본문인 글을 `@monti-cms/blocks/admin`이 연결된 관리자로 연다. */
export async function openPost(
	draft: readonly Block[],
	published?: readonly Block[],
	connected: Site = SITE,
	translated?: Translated,
) {
	await page.viewport(1440, 900);
	const { href } = window.location;
	localStorage.clear();
	const server = postServer(draft, published, translated);
	window.history.replaceState(null, "", `/admin/c/posts/${ID}?locale=${server.locale}`);
	const container = document.body.appendChild(document.createElement("div"));
	const root = createRoot(container);
	onTestFinished(() => {
		root.unmount();
		container.remove();
		window.history.replaceState(null, "", href);
	});
	root.render(<MontiAdmin fetch={server.fetch} {...connected} />);
	await vi.waitUntil(() => body().query(), { timeout: 8000 });
	return {
		saved: server.saved,
		/** 서버로 간 발행 요청들. */
		publishes: server.publishes,
		/** `저장`을 누르고 서버로 간 본문 블록들을 돌려준다. */
		save: async (): Promise<Block[]> => {
			const before = server.saved.length;
			await button("저장").click();
			await vi.waitUntil(() => server.saved.length > before);
			return server.saved.at(-1)?.blocks ?? [];
		},
	};
}

/** 상단바의 메뉴에서 `발행본 보기`를 고른다. */
export async function openPublished() {
	await button("발행 및 글 작업").click();
	await page.getByRole("menuitem", { name: "발행본 보기" }).click();
	await vi.waitUntil(() => document.querySelector('.ProseMirror[contenteditable="false"]'));
}

/** 본문에서 `from`의 앞부터 `to`의 뒤까지 고른다. */
export function selectText(from: string, to = from) {
	const editable = document.querySelector<HTMLElement>('.ProseMirror[contenteditable="true"]');
	if (!editable) throw new Error("고칠 수 있는 본문이 없다");
	const find = (word: string) => {
		const walker = document.createTreeWalker(editable, NodeFilter.SHOW_TEXT);
		while (walker.nextNode()) {
			const node = walker.currentNode as Text;
			if (node.data.includes(word)) return { node, at: node.data.indexOf(word) };
		}
		throw new Error(`본문에 '${word}'이(가) 없다`);
	};
	const [start, end] = [find(from), find(to)];
	editable.focus();
	window.getSelection()?.setBaseAndExtent(start.node, start.at, end.node, end.at + to.length);
	document.dispatchEvent(new Event("selectionchange"));
}

/** 코드 블록 `id`에서 `word` 앞에 커서를 둔다. */
export function caretBefore(id: string, word: string) {
	const walker = document.createTreeWalker(inBody(`[data-block-id="${id}"] pre`), NodeFilter.SHOW_TEXT);
	while (walker.nextNode()) {
		const node = walker.currentNode as Text;
		if (!node.data.includes(word)) continue;
		body().query()?.focus();
		window.getSelection()?.collapse(node, node.data.indexOf(word));
		document.dispatchEvent(new Event("selectionchange"));
		return;
	}
	throw new Error(`코드에 '${word}'이(가) 없다`);
}

/** 입력기가 글자를 조합하는 중에 누른 Enter. */
export function composingEnter(target: Element) {
	const init = { key: "Enter", code: "Enter", isComposing: true, bubbles: true, cancelable: true };
	target.dispatchEvent(new KeyboardEvent("keydown", init));
}

/** 커서 자리에 글을 붙여넣는다. */
export function pasteText(value: string) {
	const clipboardData = new DataTransfer();
	clipboardData.setData("text/plain", value);
	body()
		.element()
		.dispatchEvent(new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }));
}

/** 칸의 글을 모두 골라 `value`로 바꾼다. */
export async function typeOver(field: Locator, value: string) {
	await field.click();
	await userEvent.keyboard("{ControlOrMeta>}a{/ControlOrMeta}");
	await userEvent.keyboard(value);
}
