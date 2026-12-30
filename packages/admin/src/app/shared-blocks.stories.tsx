import type { BlockRenderProps, MarkRenderProps, RenderComponents } from "@monti-cms/render";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { BookOpen } from "lucide-react";
import { useState } from "react";
import { configure, expect, screen, userEvent, waitFor } from "storybook/test";
import { type AdminPluginEditorViewProps, defineAdminPlugin } from "../entities/plugin/plugin.ts";
import { callout } from "../fixtures/custom-blocks.ts";
import { createStoryServer, type StoryServer } from "../fixtures/story-http-server.ts";
import { ENTRY_ID, seedFixtures } from "../pages/editor/ui/story-fixtures.ts";
import { findBody, line, press, putCaret, selectTextInEditor, slash, text } from "../pages/editor/ui/story-harness.tsx";
import type { EditorBlockComponents } from "../shared/lib/editor-block-view.ts";
import { useSiteBlocks } from "../shared/lib/site-blocks.ts";
import { ReadingDoc } from "../shared/ui/reading-doc.tsx";
import { MontiAdmin, type MontiAdminProps } from "./monti-admin.tsx";

// 공개 `<MontiAdmin />`에 준 사이트의 맞춤 블록 · 마크 · 컴포넌트 스토리 (`ADM-APP-64` · `ADM-APP-65`와 회귀).

configure({ asyncUtilTimeout: 5000 });

/** 마지막에 그린 관리자의 props를 바꿔 다시 그린다. */
let rerender: (props: MontiAdminProps) => void;

function AdminHost({ initial }: { initial: MontiAdminProps }) {
	const [props, setProps] = useState(initial);
	rerender = setProps;
	return <MontiAdmin {...props} />;
}

const meta = {
	title: "Tests/App/SharedBlocks",
	parameters: { layout: "fullscreen" },
	beforeEach: () => {
		localStorage.clear();
		const { href } = window.location;
		window.history.replaceState(null, "", `/admin/c/posts/${ENTRY_ID}`);
		return () => window.history.replaceState(null, "", href);
	},
} satisfies Meta;
export default meta;

/** `mark`가 표식으로 붙은 사이트의 컴포넌트들. 부를 때마다 모두 새 참조다. */
const componentsMarked = (mark: string, more: RenderComponents = {}) =>
	({
		callout: ({ children }: BlockRenderProps) => <aside data-callout={mark}>{children}</aside>,
		color: ({ attrs, children }: MarkRenderProps<{ value: string }>) => <em data-color={attrs.value}>{children}</em>,
		codeBlock: ({ children }: BlockRenderProps) => <pre data-code="site">{children}</pre>,
		link: ({ children }: MarkRenderProps) => <span data-link="site">{children}</span>,
		...more,
	}) as RenderComponents;

const overrideCode = (({ children }: BlockRenderProps) => (
	<pre data-code="override">{children}</pre>
)) as RenderComponents["codeBlock"];
const overrides = {
	link: ({ children }: MarkRenderProps) => <span data-link="override">{children}</span>,
} as RenderComponents;

function ReadingView({ context }: AdminPluginEditorViewProps) {
	const body = context.draft?.body;
	const { marks: shared } = useSiteBlocks();
	return body ? (
		<>
			<section aria-label="기본" data-marks={shared?.map(({ type }) => type).join()}>
				<ReadingDoc doc={body} />
			</section>
			<section aria-label="오버라이드">
				<ReadingDoc doc={body} codeBlock={overrideCode} components={overrides} idPrefix="override-" />
			</section>
		</>
	) : null;
}

const readingPlugin = defineAdminPlugin({
	name: "reading",
	editorViews: [{ id: "main", icon: BookOpen, label: "읽기", Component: ReadingView }],
});

const marks = [{ type: "color" }];
const NOTE_BOX = { type: "noteBox", holds: "blocks" } as const;

let server: StoryServer;
export const SharesSiteComponents: StoryObj<typeof meta> = {
	name: "ADM-APP-64 공개 MontiAdmin에 blocks·marks·components를 넘기면 편집기 본문과 ReadingDoc이 같은 사이트 컴포넌트를 공유하고 참조·스키마 변경 시 세션과 미저장 본문을 유지한다",
	render: () => {
		const client = seedFixtures((fixtures) => {
			const post = fixtures.entries.find(({ id }) => id === ENTRY_ID);
			if (!post) throw new Error("글이 없다");
			post.body = {
				blocks: [
					{ id: "callout-1", type: "callout", children: [line("c-1", "알림")] },
					line("code-1", "const a = 1;", "codeBlock"),
					{
						id: "p-1",
						type: "paragraph",
						content: [
							text("빨강", [{ type: "color", value: "red" }]),
							text("링크", [{ type: "link", href: "https://example.dev" }]),
						],
					},
					{ id: "p-2", type: "paragraph", content: [] },
				],
			};
		});
		server = createStoryServer("/api", client);
		return (
			<AdminHost
				initial={{
					fetch: server.fetch,
					blocks: [callout],
					marks,
					components: componentsMarked("처음"),
					plugins: [readingPlugin],
				}}
			/>
		);
	},
	play: async ({ canvasElement }) => {
		const calloutIn = () => canvasElement.querySelector<HTMLElement>(".ma-editor-canvas [data-callout]");
		const shown = () => [calloutIn()?.dataset.callout, calloutIn()?.textContent];
		const body = await findBody(canvasElement);
		// ADM-APP-64.1
		expect(shown()).toEqual(["처음", "알림"]);

		await putCaret(calloutIn()?.querySelector("p"));
		await userEvent.keyboard("!!");
		const base = { fetch: server.fetch, marks, plugins: [readingPlugin] };
		rerender({ ...base, blocks: [{ ...callout }], components: componentsMarked("새 참조") });
		// ADM-APP-64.2
		await waitFor(() => expect([...shown(), body.isConnected]).toEqual(["새 참조", "알림!!", true]));

		const noteBox = ({ children }: BlockRenderProps) => <aside data-note-box="">{children}</aside>;
		rerender({
			...base,
			blocks: [callout, NOTE_BOX],
			components: componentsMarked("새 블록", { noteBox: noteBox as RenderComponents[string] }),
		});
		// ADM-APP-64.2
		await waitFor(() => expect(shown()).toEqual(["새 블록", "알림!!"]));
		const reopened = await findBody(canvasElement);
		await putCaret([...reopened.children].filter((child) => child.matches("p")).at(-1));
		await slash("noteBox");
		// ADM-APP-64.2
		await waitFor(() => expect(reopened.querySelector("[data-note-box]")).toBeVisible());
		// ADM-APP-64.2
		expect(server.sent(/^GET \/session$/)).toHaveLength(1);

		await press("읽기");
		const read = (name: string) => {
			const root = screen.getByRole("region", { name });
			return [
				root.querySelector<HTMLElement>("[data-callout]")?.dataset.callout,
				root.querySelector<HTMLElement>("[data-color]")?.dataset.color,
				root.querySelector<HTMLElement>("[data-code]")?.dataset.code,
				root.querySelector<HTMLElement>("[data-link]")?.dataset.link,
				root.querySelector("a")?.target,
			];
		};
		const plain = await screen.findByRole("region", { name: "기본" });
		// ADM-APP-64.3
		expect(plain.dataset.marks).toBe("color");
		// ADM-APP-64.3
		expect([read("기본"), read("오버라이드")]).toEqual([
			["새 블록", "red", "site", undefined, "_blank"],
			["새 블록", "red", "override", "override", undefined],
		]);
	},
};

/** `mark`가 표식으로 붙은 편집기 전용 컴포넌트. 부를 때마다 새 참조다. */
const editorMarked = (mark: string): EditorBlockComponents => ({
	callout: ({ children }) => <aside data-editor-callout={mark}>{children}</aside>,
});

let editorServer: StoryServer;
export const EditorComponentsStayInEditor: StoryObj<typeof meta> = {
	name: "ADM-APP-65 공개 MontiAdmin에 editorComponents를 넘기면 편집기 본문은 에디터 뷰로, ReadingDoc은 블로그 컴포넌트로 그리며 참조가 바뀌어도 세션과 미저장 본문을 유지한다",
	render: () => {
		const client = seedFixtures((fixtures) => {
			const post = fixtures.entries.find(({ id }) => id === ENTRY_ID);
			if (!post) throw new Error("글이 없다");
			post.body = { blocks: [{ id: "callout-1", type: "callout", children: [line("c-1", "알림")] }] };
		});
		editorServer = createStoryServer("/api", client);
		return (
			<AdminHost
				initial={{
					fetch: editorServer.fetch,
					blocks: [callout],
					components: componentsMarked("블로그"),
					editorComponents: editorMarked("처음"),
					plugins: [readingPlugin],
				}}
			/>
		);
	},
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		const shown = () => {
			const view = body.querySelector<HTMLElement>("[data-callout], [data-editor-callout]");
			return [view?.dataset.callout, view?.dataset.editorCallout, view?.textContent];
		};
		await waitFor(() => {
			if (!shown()[2]) throw new Error("콜아웃이 아직 그려지지 않았다");
		});
		// ADM-APP-65.1
		expect(shown()).toEqual([undefined, "처음", "알림"]);

		await putCaret(body.querySelector("p"));
		await userEvent.keyboard("!!");
		rerender({
			fetch: editorServer.fetch,
			blocks: [callout],
			components: componentsMarked("블로그"),
			editorComponents: editorMarked("새 참조"),
			plugins: [readingPlugin],
		});
		// ADM-APP-65.2
		await waitFor(() => expect([...shown(), body.isConnected]).toEqual([undefined, "새 참조", "알림!!", true]));
		// ADM-APP-65.2
		expect(editorServer.sent(/^GET \/session$/)).toHaveLength(1);

		await press("읽기");
		const reading = await screen.findByRole("region", { name: "기본" });
		// ADM-APP-65.3
		expect([
			reading.querySelector<HTMLElement>("[data-callout]")?.dataset.callout,
			reading.querySelector("[data-editor-callout]"),
		]).toEqual(["블로그", null]);
	},
};

let marksServer: StoryServer;
export const RegressionEditorMarks: StoryObj<typeof meta> = {
	name: "회귀: 공개 MontiAdmin에 넘긴 editorMarks가 서식 막대에 쓰이고, 바꿔 넘기면 미저장 본문을 둔 채 바로 바뀐다",
	render: () => {
		const client = seedFixtures((fixtures) => {
			const post = fixtures.entries.find(({ id }) => id === ENTRY_ID);
			if (!post) throw new Error("글이 없다");
			post.body = { blocks: [line("p-1", "색칠할 글")] };
		});
		marksServer = createStoryServer("/api", client);
		return <AdminHost initial={{ fetch: marksServer.fetch, marks, editorMarks: { color: { label: "글자색" } } }} />;
	},
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await putCaret(body.querySelector("p"));
		await userEvent.keyboard("!!");
		selectTextInEditor(canvasElement, "색칠할");
		await waitFor(() => expect(screen.getByRole("button", { name: "글자색" })).toBeVisible());

		rerender({ fetch: marksServer.fetch, marks, editorMarks: { color: { label: "색" } } });
		await waitFor(() => expect(screen.getByRole("button", { name: "색" })).toBeVisible());
		expect([body.isConnected, body.textContent]).toEqual([true, "색칠할 글!!"]);
		expect(marksServer.sent(/^GET \/session$/)).toHaveLength(1);
	},
};
