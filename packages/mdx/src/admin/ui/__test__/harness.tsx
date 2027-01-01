import type { AdminPlugin, AdminPluginApi, AdminPluginContext } from "@monti-cms/admin";
import type { Block } from "@monti-cms/core";
import { TooltipProvider } from "@monti-cms/ui";
import { createRoot } from "react-dom/client";
import { beforeEach, onTestFinished, vi } from "vitest";
import { page } from "vitest/browser";
import "../../../../dev/styles.css";

// MDX 보기 화면을 진짜 브라우저에 띄우는 도구. 편집기 대신 맥락과 닫기 함수를 건넨다.

/** `posts` 글을 여는 편집기의 맥락. */
export const editorContext = (fields: Record<string, unknown>, ...blocks: Block[]): AdminPluginContext => ({
	screen: "editor",
	collection: "posts",
	collectionSchema: { body: true, fields: { title: { type: "text" } } },
	entryId: "e1",
	locale: "ko",
	draft: { slug: null, fields, body: { blocks } },
});

// 관리자는 데스크톱 화면이다.
beforeEach(() => page.viewport(1440, 900));

/** `plugin`의 MDX 보기를 연다. `move`는 편집기가 새 맥락을 건넨 것과 같다. */
export function openView(
	plugin: AdminPlugin,
	context: AdminPluginContext,
	language: AdminPluginApi["language"] = "ko",
) {
	const Component = plugin.editorViews?.[0]?.Component;
	if (!Component) throw new Error("MDX 보기가 등록되어 있지 않다");
	const onClose = vi.fn();
	const api: AdminPluginApi = {
		language,
		replaceEntry: vi.fn<AdminPluginApi["replaceEntry"]>(),
		href: (to) => to,
		navigate: vi.fn(),
		resource: vi.fn(),
		uploadMedia: vi.fn<AdminPluginApi["uploadMedia"]>(),
		insertBodyBlocks: () => false,
		openStatusBar: () => {},
		invalidate: vi.fn(async () => {}),
	};
	const container = document.body.appendChild(document.createElement("div"));
	container.style.height = "100dvh";
	const root = createRoot(container);
	const move = (next: AdminPluginContext) =>
		root.render(
			<TooltipProvider>
				<Component context={next} api={api} onClose={onClose} />
			</TooltipProvider>,
		);
	const close = () => {
		root.unmount();
		container.remove();
	};
	onTestFinished(close);
	move(context);
	return { close, move, onClose };
}

/** 클립보드에 쓰는 일을 가로챈다. */
export function interceptClipboard(write: (text: string) => Promise<void>) {
	const spy = vi.spyOn(navigator.clipboard, "writeText").mockImplementation(write);
	onTestFinished(() => spy.mockRestore());
	return spy;
}

export const button = (name: string) => page.getByRole("button", { name, exact: true });

/** 화면에 보이는 MDX 원문. 아직 없으면 `null`이다. */
export const shownSource = (): string | null => document.querySelector("pre")?.textContent ?? null;

/** `kind` 모양을 입힌 원문 조각들의 글자. */
export const shownParts = (kind: string): (string | null)[] =>
	[...document.querySelectorAll(`[data-kind="${kind}"]`)].map(({ textContent }) => textContent);
