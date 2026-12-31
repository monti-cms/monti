import type { BlockRenderProps, MarkRenderProps, RenderComponents } from "@monti-cms/render";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { memo } from "react";
import { expect, screen, userEvent, waitFor, within } from "storybook/test";
import { z } from "zod";
import type { Block } from "../../../data/types.ts";
import type {
	EditorBlockComponents,
	EditorBlockComponentsFor,
	EditorBlockViewProps,
} from "../../../shared/lib/editor-block-view.ts";
import type { EditorMarkConfigsFor, EditorMarkEditorProps } from "../../../shared/lib/editor-marks.ts";
import { ENTRY_ID } from "./story-fixtures.ts";
import {
	bodyScene,
	EditorHarness,
	editorScene,
	findBody,
	focusReturns,
	line,
	press,
	pressEscape,
	putCaret,
	saveBody,
	text,
} from "./story-harness.tsx";

// 편집기 본문에서만 쓰는 맞춤 블록 컴포넌트 `editorComponents`(docs/acceptance/admin/pages/editor/custom-blocks.md).

const meta: Meta<typeof EditorHarness> = {
	title: "Tests/Editor/EditorComponents",
	component: EditorHarness,
	parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj<typeof EditorHarness>;

const tabs = {
	type: "tabs",
	holds: "blocks",
	children: ["tab"],
	attrs: z.object({ defaultValue: z.string().optional() }),
} as const;
const tab = { type: "tab", holds: "blocks", attrs: z.object({ label: z.string().min(1) }) } as const;
const blocks = [tabs, tab] as const;

const blogBox = (name: string) =>
	function BlogBox({ children }: BlockRenderProps) {
		return <section data-blog={name}>{children}</section>;
	};
const components = { tabs: blogBox("tabs"), tab: blogBox("tab") } as RenderComponents;

/** 마지막 `setAttrs`가 돌려준 값과, 에디터 뷰가 마지막으로 받은 것. */
let accepted: boolean | null = null;
const received: Record<string, Pick<EditorBlockViewProps, "readOnly" | "addChild">> = {};

const editorComponents: EditorBlockComponentsFor<typeof blocks> = {
	tabs: ({ attrs, children, readOnly, selected, setAttrs, addChild, remove }) => {
		received.tabs = { readOnly, addChild };
		return (
			<section data-editor="tabs" data-chosen={selected} data-default={attrs.defaultValue}>
				<div>
					<button
						type="button"
						onClick={() => {
							accepted = setAttrs({ defaultValue: "둘째" });
						}}
					>
						기본 탭 바꾸기
					</button>
					<button type="button" onClick={() => addChild?.()}>
						탭 더하기
					</button>
					<button type="button" onClick={remove}>
						탭 묶음 지우기
					</button>
				</div>
				{children}
			</section>
		);
	},
	tab: ({ attrs, children, readOnly, setAttrs, addChild, selectOuter }) => {
		received.tab = { readOnly, addChild };
		return (
			<section data-editor="tab">
				<div>
					<span>{attrs.label}</span>
					<button
						type="button"
						onClick={() => {
							accepted = setAttrs({ label: "" });
						}}
					>
						이름 비우기
					</button>
					<button type="button" onClick={() => selectOuter?.()}>
						탭 묶음 고르기
					</button>
				</div>
				{children}
			</section>
		);
	},
};

const site = { blocks, components, editorComponents };

const MEDIA_ID = "6f1c1c0e-6f0b-4c55-9a43-0f2f5f1b7a10";
const TAB: Block = { id: "tab-1", type: "tab", attrs: { label: "첫째" }, children: [line("t-1", "탭 글")] };
const TABS: Block = {
	id: "tabs-1",
	type: "tabs",
	attrs: { mediaId: MEDIA_ID, meta: "keep" },
	children: [TAB],
};

const drawn = (root: HTMLElement, name: string) => [...root.querySelectorAll<HTMLElement>(`[data-editor="${name}"]`)];

async function findDrawn(root: HTMLElement, name: string): Promise<HTMLElement> {
	return waitFor(() => {
		const [found] = drawn(root, name);
		if (!found) throw new Error(`${name}의 에디터 뷰가 본문에 그려지지 않았다`);
		return found;
	});
}

const direct = bodyScene([TABS, line("p-1", "끝")], [], { site });

export const EditsThroughEditorView: Story = {
	name: "ADM-CBL-15 공개 editorComponents를 넘긴 블록은 에디터 전용 뷰로 그려지고 setAttrs·addChild·remove·selectOuter로 직접 편집·저장·되돌리기된다",
	render: direct.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await waitFor(() => {
			if (!body.querySelector("[data-blog], [data-editor]")) throw new Error("블록이 아직 그려지지 않았다");
		});
		// ADM-CBL-15.1
		expect([drawn(body, "tabs").length, drawn(body, "tab").length, body.querySelector("[data-blog]")]).toEqual([
			1,
			1,
			null,
		]);

		await press("이름 비우기");
		// ADM-CBL-15.1
		expect([accepted, drawn(body, "tab")[0]?.textContent?.includes("첫째")]).toEqual([false, true]);
		await press("기본 탭 바꾸기");
		// ADM-CBL-15.1
		expect(accepted).toBe(true);
		const edited = await saveBody(canvasElement, direct);
		// ADM-CBL-15.1
		expect(edited[0]).toEqual({ ...TABS, attrs: { mediaId: MEDIA_ID, meta: "keep", defaultValue: "둘째" } });

		await press("탭 더하기");
		const form = within(await screen.findByRole("form", { name: "tab" }));
		await userEvent.type(form.getByRole("textbox", { name: "label" }), "둘째{Enter}");
		await waitFor(() => {
			if (drawn(body, "tab").length !== 2) throw new Error("자식이 아직 늘지 않았다");
		});
		await userEvent.click(within(drawn(body, "tab")[0] as HTMLElement).getByRole("button", { name: "탭 묶음 고르기" }));
		// ADM-CBL-15.2
		await waitFor(() => expect(drawn(body, "tabs")[0]?.dataset.chosen).toBe("true"));
		const grown = await saveBody(canvasElement, direct);
		// ADM-CBL-15.2
		expect(grown[0]?.children?.map(({ type, attrs }) => [type, attrs])).toEqual([
			["tab", { label: "첫째" }],
			["tab", { label: "둘째" }],
		]);

		await press("탭 묶음 지우기");
		// ADM-CBL-15.3
		await waitFor(() => expect(drawn(body, "tabs")).toEqual([]));
		await press("되돌리기");
		// ADM-CBL-15.3
		await waitFor(() => expect(drawn(body, "tab").length).toBe(2));
	},
};

const published = editorScene(
	(fixtures) => {
		const snapshot = fixtures.publishedSnapshots?.[ENTRY_ID];
		if (!snapshot) throw new Error("발행본이 없다");
		snapshot.body = { blocks: [TABS] };
	},
	{ site },
);

export const PublishedEditorView: Story = {
	name: "ADM-CBL-16 발행본 읽기 전용 보기에서는 editorComponents가 readOnly: true로 그려지고 쓰기 동작이 모두 무효화된다",
	render: published.render,
	play: async ({ canvasElement }) => {
		await findBody(canvasElement);
		await press("발행 및 글 작업");
		await userEvent.click(await screen.findByRole("menuitem", { name: "발행본 보기" }));
		await waitFor(() => {
			if (!canvasElement.querySelector("[data-blog], [data-editor]")) throw new Error("발행본이 아직 열리지 않았다");
		});
		// ADM-CBL-16.1
		expect(received).toEqual({
			tabs: { readOnly: true, addChild: undefined },
			tab: { readOnly: true, addChild: undefined },
		});

		const view = await findDrawn(canvasElement, "tabs");
		const before = view.outerHTML;
		accepted = null;
		await press("기본 탭 바꾸기");
		await press("탭 묶음 지우기");
		// ADM-CBL-16.2
		expect([accepted, view.isConnected, view.outerHTML]).toEqual([false, true, before]);
	},
};

const SECRET = "에디터 컴포넌트의 비밀 스택";
const isolated = bodyScene(
	[
		{ id: "broken-1", type: "brokenEditor", children: [line("b-1", "깨진 글")] },
		{ id: "async-1", type: "asyncEditor", children: [line("a-1", "늦은 글")] },
		line("p-1", "끝"),
	],
	[],
	{
		site: {
			blocks: [
				{ type: "brokenEditor", holds: "blocks", attrs: z.object({ title: z.string().optional() }) },
				{ type: "asyncEditor", holds: "blocks" },
			],
			components: { brokenEditor: blogBox("brokenEditor"), asyncEditor: blogBox("asyncEditor") } as RenderComponents,
			editorComponents: {
				brokenEditor: () => {
					throw new Error(SECRET);
				},
				asyncEditor: async ({ children }) => <div>{children}</div>,
			},
		},
	},
);

export const IsolatesBrokenEditorViews: Story = {
	name: "ADM-CBL-17 editorComponents가 렌더 예외를 던지거나 비동기 Promise를 반환해도 폴백 카드로 격리되어 본문 편집과 속성 편집·지우기가 유지된다",
	// React는 오류 경계가 받은 오류도 콘솔에 적으므로 의도한 오류 메시지만 허용한다. 그 밖의 콘솔 오류(Promise)는 실패다.
	parameters: { layoutLint: { allowConsoleError: [SECRET] } },
	render: isolated.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		const types = ["brokenEditor", "asyncEditor"];
		const cardOf = (type: string) =>
			body.querySelector<HTMLElement>(`[data-monti-custom="${type}"] [data-slot="block-fallback-card"]`);
		await waitFor(() => {
			if (body.querySelectorAll("[data-monti-custom]").length !== 2) throw new Error("블록이 아직 그려지지 않았다");
		});
		// ADM-CBL-17.1
		expect([
			types.map((type) => cardOf(type)?.textContent?.includes("이 블록을 그리지 못했어요")),
			body.textContent?.includes("비밀 스택"),
		]).toEqual([[true, true], false]);

		for (const type of types) {
			await putCaret(cardOf(type)?.querySelector("p"));
			await userEvent.keyboard("!");
		}
		await putCaret(cardOf("brokenEditor")?.querySelector("p"));
		await press("속성 편집");
		const attrs = within(await screen.findByRole("dialog", { name: "brokenEditor" }));
		await userEvent.type(attrs.getByRole("textbox", { name: "title" }), "새 제목");
		pressEscape();
		await waitFor(() => {
			if (screen.queryByRole("dialog")) throw new Error("속성 창이 아직 열려 있다");
		});
		const [broken, late] = await saveBody(canvasElement, isolated);
		// ADM-CBL-17.2
		expect([broken?.attrs, broken?.children?.[0]?.content, late?.children?.[0]?.content]).toEqual([
			{ title: "새 제목" },
			[text("깨진 글!")],
			[text("늦은 글!")],
		]);

		await putCaret(cardOf("brokenEditor")?.querySelector("p"));
		await press("지우기");
		const removed = await saveBody(canvasElement, isolated);
		// ADM-CBL-17.3
		expect(removed.map(({ type }) => type)).toEqual(["asyncEditor", "paragraph"]);
	},
};

const ADDING = ["ownAdd", "brokenAdd", "asyncAdd", "blogAdd", "asyncBlogAdd", "plainAdd"];
const adding = bodyScene(
	ADDING.map((type) => ({ id: type, type, children: [line(`${type}-1`, `${type} 글`)] })),
	[],
	{
		site: {
			blocks: ADDING.map((type) => ({ type, holds: "blocks", children: ["paragraph"] }) as const),
			components: {
				blogAdd: blogBox("blogAdd"),
				asyncBlogAdd: async ({ children }: BlockRenderProps) => <div>{children}</div>,
			} as RenderComponents,
			editorComponents: {
				ownAdd: ({ children, addChild }) => (
					<section data-editor="ownAdd">
						<button type="button" onClick={() => addChild?.()}>
							문단 더하기
						</button>
						{children}
					</section>
				),
				brokenAdd: () => {
					throw new Error(SECRET);
				},
				asyncAdd: memo(async ({ children }: EditorBlockViewProps) => (
					<div>{children}</div>
				)) as unknown as EditorBlockComponents[string],
			},
		},
	},
);

export const RegressionHostAdd: Story = {
	name: "회귀: 그려진 editorComponents 곁에는 기본 `+ 추가`를 두지 않고, 그리지 못했거나 블로그 컴포넌트로 그린 블록에는 둔다",
	parameters: { layoutLint: { allowConsoleError: [SECRET] } },
	render: adding.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await findDrawn(body, "ownAdd");
		const boxOf = (type: string) => body.querySelector<HTMLElement>(`[data-monti-custom="${type}"]`) as HTMLElement;
		const hostAdds = (type: string) => within(boxOf(type)).queryAllByRole("button", { name: "paragraph 추가" });
		await waitFor(() => expect(ADDING.map((type) => hostAdds(type).length)).toEqual([0, 1, 1, 1, 1, 1]));
		await press("문단 더하기");
		for (const type of ADDING.slice(1)) await userEvent.click(hostAdds(type)[0] as HTMLElement);
		const saved = await saveBody(canvasElement, adding);
		expect(saved.map(({ children }) => children?.length)).toEqual(ADDING.map(() => 2));
	},
};

const book = { type: "book", holds: "nothing", attrs: z.object({ info: z.object({ title: z.string() }) }) } as const;
const shelf = { type: "shelf", holds: "blocks", children: ["book"] } as const;
let shelfAdd: EditorBlockViewProps["addChild"];
const shelfScene = bodyScene([{ id: "shelf-1", type: "shelf", children: [] }], [], {
	site: {
		blocks: [shelf, book],
		editorComponents: {
			shelf: ({ children, addChild }: EditorBlockViewProps) => {
				shelfAdd = addChild;
				return <section data-editor="shelf">{children}</section>;
			},
		} as EditorBlockComponents,
	},
});

export const ExplicitChildOnly: Story = {
	name: "회귀: 자식이 모두 자동으로 넣을 수 없는 종류여도 `addChild`에 속성을 직접 넘기면 더하고, 속성 없이 부르면 `false`를 돌려준다",
	render: shelfScene.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await findDrawn(body, "shelf");
		expect([
			shelfAdd?.(),
			shelfAdd?.("book"),
			shelfAdd?.("book", { info: {} }),
			shelfAdd?.("book", { info: { title: "첫 책" } }),
		]).toEqual([false, false, false, true]);
		const [saved] = await saveBody(canvasElement, shelfScene);
		expect(saved?.children?.map(({ type, attrs }) => [type, attrs])).toEqual([["book", { info: { title: "첫 책" } }]]);
	},
};

const strictTabs = { ...tabs, attrs: z.object({ defaultValue: z.string().min(1).optional() }) } as const;
const strictBlocks = [strictTabs, tab] as const;
const COLORS = z.enum(["red", "yellow"]).optional();
const mixedMarks = [
	{
		type: "color",
		attrs: z.object({ color: COLORS, background: COLORS }).refine((attrs) => Boolean(attrs.color || attrs.background)),
	},
	{
		type: "pairMark",
		attrs: z.object({ a: z.string().optional(), b: z.string().optional() }).refine((attrs) => Boolean(attrs.b)),
	},
] as const;

type TabsView = EditorBlockViewProps<{ defaultValue?: string }>;
/** 컨테이너 에디터가 마지막으로 받은 것과, 마크 `Editor`가 마지막으로 받은 것. */
let container: TabsView | null = null;
let markEditor: Pick<EditorMarkEditorProps, "apply"> | null = null;

const markBox = (name: string) =>
	function MarkBox({ attrs, children }: MarkRenderProps) {
		return (
			<span data-mark={name} data-attrs={JSON.stringify(attrs)}>
				{children}
			</span>
		);
	};
const containerView: EditorBlockComponentsFor<typeof strictBlocks> = {
	tabs: (props) => {
		container = props;
		return <section data-editor="tabs">{props.children}</section>;
	},
	tab: ({ attrs, children }) => (
		<section data-editor="tab">
			<span>{attrs.label}</span>
			{children}
		</section>
	),
};
const markEditors: EditorMarkConfigsFor<typeof mixedMarks> = {
	color: {
		Editor: ({ apply }) => {
			markEditor = { apply: apply as EditorMarkEditorProps["apply"] };
			return <button type="button">색 편집</button>;
		},
	},
	pairMark: {
		Editor: ({ apply }) => {
			markEditor = { apply: apply as EditorMarkEditorProps["apply"] };
			return <button type="button">짝 편집</button>;
		},
	},
};
const TWO_TABS: Block = {
	id: "tabs-1",
	type: "tabs",
	attrs: { defaultValue: "첫 탭", meta: "keep" },
	children: [
		{ id: "tab-1", type: "tab", attrs: { label: "첫 탭", extra: "keep" }, children: [line("t-1", "첫 글")] },
		{ id: "tab-2", type: "tab", attrs: { label: "둘째 탭" }, children: [line("t-2", "둘째 글")] },
	],
};
const mixed = (id: string, type: string, front: object, back: object): Block => ({
	id,
	type: "paragraph",
	content: [text("앞 조각", [{ type, ...front }]), text("뒤 조각", [{ type, ...back }])],
});
const BACK_COLOR = { background: "yellow", extra: "keep" };
const atomic = editorScene(
	(fixtures) => {
		const post = fixtures.entries.find(({ id }) => id === ENTRY_ID);
		const snapshot = fixtures.publishedSnapshots?.[ENTRY_ID];
		if (!post || !snapshot) throw new Error("글이나 발행본이 없다");
		post.body = {
			blocks: [
				line("p-1", "앞"),
				TWO_TABS,
				mixed("p-2", "color", { color: "red" }, { color: "red", ...BACK_COLOR }),
				mixed("p-3", "pairMark", { b: "only" }, { a: "keep", b: "only" }),
			],
		};
		snapshot.body = { blocks: [TWO_TABS] };
	},
	{
		site: {
			blocks: strictBlocks,
			marks: mixedMarks,
			components: { color: markBox("color"), pairMark: markBox("pairMark") } as RenderComponents,
			editorComponents: containerView,
			editorMarks: markEditors,
		},
	},
);

/** 컨테이너의 속성과 자식마다의 속성. */
const tabsNow = () => [container?.attrs, container?.block.children?.map(({ attrs }) => attrs)];
/** 마크 `type`이 걸린 글자와 그 속성. */
const marksNow = (body: HTMLElement, type: string) =>
	[...body.querySelectorAll<HTMLElement>(`[data-mark="${type}"]`)].map((each) => [
		each.textContent,
		JSON.parse(each.dataset.attrs ?? "null"),
	]);

/** `type` 마크가 걸린 두 조각을 함께 골라 속성 창을 연다. */
async function openMixed(body: HTMLElement, type: string) {
	const pieces = body.querySelectorAll(`[data-mark="${type}"]`);
	const [front, back] = [pieces[0], pieces[1]];
	if (!front || !back) throw new Error(`${type} 조각이 둘이 아니다`);
	body.focus();
	window.getSelection()?.setBaseAndExtent(front, 0, back, back.childNodes.length);
	document.dispatchEvent(new Event("selectionchange"));
	markEditor = null;
	await press(type);
	await screen.findByRole("dialog", { name: type });
}

export const AtomicContainerEdits: Story = {
	name: "ADM-CBL-23 컨테이너 에디터의 원자적 자식 제어(`childAt`·`focusChild`·`setChildAttrs`·`removeChild`·`addChild`)와 혼합 마크 조각 정리(`apply(..., { removeEmpty: true })`)가 단일 트랜잭션과 1회 되돌리기로 동작한다",
	render: atomic.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await findDrawn(body, "tabs");
		const before = tabsNow();
		const [own, [first, second]] = [{ defaultValue: "첫 탭", meta: "keep" }, TWO_TABS.children ?? []].map((each) =>
			Array.isArray(each) ? each.map(({ attrs }) => attrs) : each,
		) as [object, object[]];
		/** `되돌리기` 한 번으로 처음으로 돌아온다. */
		const undone = async () => {
			await press("되돌리기");
			// ADM-CBL-23.1
			await waitFor(() => expect(tabsNow()).toEqual(before));
		};

		// ADM-CBL-23.1
		expect([container?.childAt, container?.focusChild?.(1), container?.focusChild?.(2)]).toEqual([null, true, false]);
		// ADM-CBL-23.1
		await waitFor(() => expect(container?.childAt).toBe(1));
		await focusReturns(body);
		await userEvent.keyboard("!");
		// ADM-CBL-23.1
		await waitFor(() =>
			expect(drawn(body, "tab").map((each) => each.textContent)).toEqual(["첫 탭첫 글", "둘째 탭!둘째 글"]),
		);
		await undone();

		// ADM-CBL-23.1
		expect(container?.setChildAttrs?.(0, { label: "바뀐 탭" }, { defaultValue: "바뀐 탭" })).toBe(true);
		// ADM-CBL-23.1
		await waitFor(() =>
			expect(tabsNow()).toEqual([{ ...own, defaultValue: "바뀐 탭" }, [{ ...first, label: "바뀐 탭" }, second]]),
		);
		await undone();
		// ADM-CBL-23.1
		expect([
			container?.setChildAttrs?.(0, { label: "" }, { defaultValue: "바뀐 탭" }),
			container?.setChildAttrs?.(0, { label: "유효 탭" }, { defaultValue: "" }),
			container?.setChildAttrs?.(2, { label: "유효 탭" }),
			container?.removeChild?.(0, { defaultValue: "" }),
			container?.removeChild?.(-1),
			container?.addChild?.("tab", { label: "" }),
			container?.addChild?.("tab", { label: "셋째 탭" }, { defaultValue: "" }),
			container?.addChild?.("paragraph", {}),
		]).toEqual([false, false, false, false, false, false, false, false]);
		// ADM-CBL-23.1
		expect([screen.queryByRole("form", { name: "tab" }), tabsNow()]).toEqual([null, before]);

		// ADM-CBL-23.1
		expect(container?.addChild?.()).toBe(true);
		const label = within(await screen.findByRole("form", { name: "tab" })).getByRole("textbox", { name: "label" });
		// ADM-CBL-23.1
		expect(tabsNow()).toEqual(before);
		await userEvent.type(label, "물어본 탭{Enter}");
		// ADM-CBL-23.1
		await waitFor(() => expect(tabsNow()).toEqual([own, [first, second, { label: "물어본 탭" }]]));
		await undone();

		// ADM-CBL-23.1
		expect(container?.addChild?.("tab", { label: "셋째 탭" }, { defaultValue: "셋째 탭" })).toBe(true);
		// ADM-CBL-23.1
		await waitFor(() =>
			expect(tabsNow()).toEqual([{ ...own, defaultValue: "셋째 탭" }, [first, second, { label: "셋째 탭" }]]),
		);
		await undone();
		// ADM-CBL-23.1
		expect(container?.removeChild?.(0, { defaultValue: undefined })).toBe(true);
		// ADM-CBL-23.1
		await waitFor(() => expect(tabsNow()).toEqual([{ meta: "keep" }, [second]]));
		await undone();

		const colors = marksNow(body, "color");
		await openMixed(body, "color");
		// ADM-CBL-23.2
		expect(markEditor?.apply({ color: undefined }, { removeEmpty: true })).toBe(true);
		// ADM-CBL-23.2
		await waitFor(() => expect(marksNow(body, "color")).toEqual([["뒤 조각", BACK_COLOR]]));
		pressEscape();
		await focusReturns(body);
		await press("되돌리기");
		// ADM-CBL-23.2
		await waitFor(() => expect(marksNow(body, "color")).toEqual(colors));
		const pairs = marksNow(body, "pairMark");
		await openMixed(body, "pairMark");
		// ADM-CBL-23.2
		expect(markEditor?.apply({ b: undefined }, { removeEmpty: true })).toBe(false);
		pressEscape();
		await focusReturns(body);
		// ADM-CBL-23.2
		expect([pairs.length, marksNow(body, "pairMark")]).toEqual([2, pairs]);

		await press("발행 및 글 작업");
		await userEvent.click(await screen.findByRole("menuitem", { name: "발행본 보기" }));
		await waitFor(() => {
			if (!container?.readOnly) throw new Error("발행본이 아직 열리지 않았다");
		});
		// ADM-CBL-23.3
		expect([
			container?.childAt,
			container?.focusChild,
			container?.setChildAttrs,
			container?.removeChild,
			container?.addChild,
		]).toEqual([null, undefined, undefined, undefined, undefined]);
	},
};
