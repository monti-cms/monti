/// <reference types="vite/client" />
import "@monti-cms/admin/styles.css";
import "@monti-cms/blocks/styles.css";
import { MontiAdmin, type MontiAdminProps } from "@monti-cms/admin";
import * as site from "@monti-cms/blocks/admin";
import type { Block, Doc } from "@monti-cms/core";
import { createRoot } from "react-dom/client";
import { onTestFinished, vi } from "vitest";
import { type Locator, page, userEvent } from "vitest/browser";

// 공개 `<MontiAdmin />`을 진짜 브라우저에 띄우는 도구. 서버는 글 하나만 아는 가짜 `fetch`다.

const ID = "00000001-0000-4000-8000-000000000001";
const NOW = "2026-12-31T00:00:00.000Z";

const schema = {
	locales: ["ko"],
	collections: {
		posts: { label: "글", body: true, fields: { title: { type: "text", label: "제목", required: true } } },
	},
};

/** 글 하나를 읽고 고치는 서버. `published`가 있으면 발행한 뒤 고친 글이다. */
function postServer(draft: readonly Block[], published?: readonly Block[]) {
	const saved: Doc[] = [];
	const post = {
		id: ID,
		collection: "posts",
		locale: "ko",
		source_locale: "ko",
		folder_id: null,
		slug: "first",
		published_at: published ? NOW : null,
		created_at: NOW,
		updated_at: NOW,
		locales: { ko: published ? "changed" : "draft" },
		fields: { title: "첫 글" },
		body: { blocks: [...draft] } as Doc,
	};
	const answers: Record<string, (query: URLSearchParams, body: { body?: Doc }) => unknown> = {
		"GET /session": () => ({ admin: { id: ID, email: "admin@example.dev" } }),
		"GET /schema": () => schema,
		"GET /config": () => ({ name: "블로그", dev: false, storage: false, site: {} }),
		"GET /entries": () => ({ items: [post], next: null, total: 1 }),
		"GET /media": () => ({ items: [], next: null }),
		[`GET /entries/${ID}`]: (query) =>
			query.get("draft") === "true" ? post : { ...post, body: { blocks: [...(published ?? draft)] } },
		[`PATCH /entries/${ID}`]: (_query, { body }) => {
			if (body) {
				saved.push(body);
				post.body = body;
			}
			post.updated_at = new Date(Date.parse(post.updated_at) + 1000).toISOString();
			return post;
		},
	};
	const fetch: MontiAdminProps["fetch"] = async (input, init = {}) => {
		const url = new URL(String(input), window.location.origin);
		const path = `${init.method ?? "GET"} ${url.pathname.replace(/^\/api/, "")}`;
		const body = typeof init.body === "string" ? JSON.parse(init.body) : {};
		return Response.json(answers[path]?.(url.searchParams, body) ?? []);
	};
	return { fetch, saved };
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

const { blocks, marks, components, editorComponents, editorMarks } = site;
const SITE: Site = { blocks, marks, components, editorComponents, editorMarks };

/** 코드 블록 편집기와 코드 전용 마크까지 이은 구성. */
export const CODE_SITE: Site = { ...SITE, marks: [...marks, ...site.codeMarks], codeEditor: site.codeEditor };

/** `draft`가 본문인 글을 `@monti-cms/blocks/admin`이 연결된 관리자로 연다. */
export async function openPost(draft: readonly Block[], published?: readonly Block[], connected: Site = SITE) {
	await page.viewport(1440, 900);
	const { href } = window.location;
	localStorage.clear();
	window.history.replaceState(null, "", `/admin/c/posts/${ID}`);
	const server = postServer(draft, published);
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
