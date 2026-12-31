import type { BlockRenderProps, MarkRenderProps, RenderComponents } from "@monti-cms/render";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { MessageSquareText, Pilcrow } from "lucide-react";
import { forwardRef, lazy, memo, useEffect } from "react";
import { expect, screen, userEvent, waitFor, within } from "storybook/test";
import { z } from "zod";
import type { Block } from "../../../data/types.ts";
import type { EditorMarkConfigs } from "../../../shared/lib/editor-marks.ts";
import { ENTRY_ID } from "./story-fixtures.ts";
import {
	bodyScene,
	EditorHarness,
	editorScene,
	findBody,
	focusReturns,
	line,
	pasteHtml,
	press,
	pressEscape,
	putCaret,
	saveBody,
	selectTextInEditor,
	text,
} from "./story-harness.tsx";

// 사이트와 함께 쓰는 맞춤 마크(docs/acceptance/admin/pages/editor/custom-blocks.md).

const meta: Meta<typeof EditorHarness> = {
	title: "Tests/Editor/CustomMarks",
	component: EditorHarness,
	parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj<typeof EditorHarness>;

const COLORS = z.enum(["red", "yellow"]).optional();
const marks = [
	{ type: "highlight" },
	{
		type: "color",
		attrs: z
			.object({ color: COLORS, background: COLORS })
			.refine((attrs) => Boolean(attrs.color || attrs.background), "글자색이나 배경색을 골라 주세요"),
	},
	{ type: "tooltip", attrs: z.object({ text: z.string().min(1) }) },
];

const components = {
	highlight: ({ children }: MarkRenderProps) => <mark data-mark="highlight">{children}</mark>,
	color: ({ attrs, children }: MarkRenderProps<{ color?: string; background?: string }>) => (
		<span data-mark="color" data-color={attrs.color} data-background={attrs.background}>
			{children}
		</span>
	),
	tooltip: ({ attrs, children }: MarkRenderProps<{ text: string }>) => (
		<abbr data-mark="tooltip" title={attrs.text}>
			{children}
		</abbr>
	),
} as RenderComponents;
const site = { marks, components };

const drawn = (root: HTMLElement, name: string) => [...root.querySelectorAll<HTMLElement>(`[data-mark="${name}"]`)];

const findDrawn = (root: HTMLElement, name: string, value: string) =>
	waitFor(() => {
		const found = drawn(root, name).find((each) => each.textContent === value);
		if (!found) throw new Error(`${name} 마크가 '${value}'에 그려지지 않았다`);
		return found;
	});

/** 고른 글자에 거는 마크의 속성 창을 연다. */
async function openMark(type: string) {
	await press(type);
	return within(await screen.findByRole("dialog", { name: type }));
}

async function choose(form: ReturnType<typeof within>, name: string, option: string) {
	await userEvent.click(form.getByRole("combobox", { name }));
	await userEvent.click(await screen.findByRole("option", { name: option }));
	// 목록이 다 닫혀야 그 아래의 칸을 누를 수 있다.
	await waitFor(() => {
		if (screen.queryByRole("listbox")) throw new Error("목록이 아직 열려 있다");
	});
}

const contentOf = (blocks: readonly Block[], id: string) => blocks.find((block) => block.id === id)?.content;

const LINK = { type: "link", href: "https://example.dev" };
const formatted = editorScene(
	(fixtures) => {
		const post = fixtures.entries.find(({ id }) => id === ENTRY_ID);
		const snapshot = fixtures.publishedSnapshots?.[ENTRY_ID];
		if (!post || !snapshot) throw new Error("글이나 발행본이 없다");
		post.body = {
			blocks: [
				line("p-1", "강조할 글"),
				line("p-2", "색칠할 글"),
				line("p-3", "설명할 글"),
				{ id: "p-4", type: "paragraph", content: [text("지울 글", [{ type: "color", color: "red" }, LINK])] },
				{ id: "p-5", type: "paragraph", content: [text("보통 링크", [LINK])] },
			],
		};
		snapshot.body = {
			blocks: [
				{ id: "p-1", type: "paragraph", content: [text("발행한 색", [{ type: "color", background: "yellow" }])] },
			],
		};
	},
	{ site },
);

export const EditCustomMarks: Story = {
	name: "ADM-CBL-18 등록된 커스텀 마크를 서식 툴바에서 토글하거나 Zod 속성 팝오버로 적용·수정·해제하면 본문에 사이트 컴포넌트로 그려지고 저장·되돌리기·서식 지우기가 동작한다",
	render: formatted.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		// ADM-CBL-18.1
		await waitFor(() => expect(drawn(body, "color").map((each) => each.textContent)).toEqual(["지울 글"]));

		selectTextInEditor(canvasElement, "강조할");
		await press("highlight");
		await findDrawn(body, "highlight", "강조할");
		selectTextInEditor(canvasElement, "색칠할");
		const first = await openMark("color");
		await choose(first, "color", "red");
		await userEvent.click(first.getByRole("button", { name: "적용" }));
		await focusReturns(body);
		const again = await openMark("color");
		await choose(again, "background", "yellow");
		await userEvent.click(again.getByRole("button", { name: "적용" }));
		await focusReturns(body);
		selectTextInEditor(canvasElement, "설명할");
		const form = await openMark("tooltip");
		await userEvent.type(form.getByRole("textbox", { name: "text" }), "도움말{Enter}");
		await focusReturns(body);
		const colored = await findDrawn(body, "color", "색칠할");
		const explained = await findDrawn(body, "tooltip", "설명할");
		// ADM-CBL-18.1
		expect([{ ...colored.dataset }, explained.title]).toEqual([
			{ mark: "color", color: "red", background: "yellow" },
			"도움말",
		]);
		const saved = await saveBody(canvasElement, formatted);
		// ADM-CBL-18.1
		expect(["p-1", "p-2", "p-3"].map((id) => contentOf(saved, id))).toEqual([
			[text("강조할", [{ type: "highlight" }]), text(" 글")],
			[text("색칠할", [{ type: "color", color: "red", background: "yellow" }]), text(" 글")],
			[text("설명할", [{ type: "tooltip", text: "도움말" }]), text(" 글")],
		]);

		selectTextInEditor(canvasElement, "설명할");
		await userEvent.click((await openMark("tooltip")).getByRole("button", { name: "제거" }));
		await waitFor(() => {
			if (drawn(body, "tooltip").length > 0) throw new Error("tooltip이 아직 남아 있다");
		});
		await press("되돌리기");
		// ADM-CBL-18.2
		expect((await findDrawn(body, "tooltip", "설명할")).title).toBe("도움말");

		selectTextInEditor(canvasElement, "지울 글");
		const clear = await screen.findByRole("button", { name: "서식 지우기" });
		// ADM-CBL-18.3
		await waitFor(() => expect(clear).toBeEnabled());
		await userEvent.click(clear);
		// 앞의 되돌리기로 저장한 본문과 같아졌으므로 바뀐 것은 이 문단뿐이다.
		const cleared = await saveBody(canvasElement, formatted);
		// ADM-CBL-18.3
		expect(contentOf(cleared, "p-4")).toEqual([text("지울 글", [LINK])]);

		await press("발행 및 글 작업");
		await userEvent.click(await screen.findByRole("menuitem", { name: "발행본 보기" }));
		const published = await findDrawn(canvasElement, "color", "발행한 색");
		window.getSelection()?.selectAllChildren(published);
		document.dispatchEvent(new Event("selectionchange"));
		await new Promise((resolve) => setTimeout(resolve, 100));
		// ADM-CBL-18.4
		expect([published.dataset.background, screen.queryByRole("toolbar", { name: "글자 서식" })]).toEqual([
			"yellow",
			null,
		]);
	},
};

const SECRET = "마크 컴포넌트의 비밀 스택";
const UNSAFE = ["plainMark", "brokenMark", "asyncMark"];
const isolated = bodyScene(
	[
		line("p-1", "설명할 글"),
		...UNSAFE.map((type) => ({ id: type, type: "paragraph", content: [text(`${type} 글`, [{ type }])] })),
	],
	[],
	{
		site: {
			marks: [...marks, ...UNSAFE.map((type) => ({ type }))],
			components: {
				...components,
				brokenMark: () => {
					throw new Error(SECRET);
				},
				asyncMark: async ({ children }: MarkRenderProps) => <em>{children}</em>,
			} as RenderComponents,
		},
	},
);

export const IsolatesBrokenMarks: Story = {
	name: "ADM-CBL-19 커스텀 마크 속성 검증 실패 시 오류를 알리고 커밋을 막으며, 컴포넌트 미등록·예외·비동기 마크에서도 글자 편집이 유지된다",
	// React는 오류 경계가 받은 오류도 콘솔에 적으므로 의도한 오류 메시지만 허용한다. 그 밖의 콘솔 오류(Promise)는 실패다.
	parameters: { layoutLint: { allowConsoleError: [SECRET] } },
	render: isolated.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		selectTextInEditor(canvasElement, "설명할");
		const form = await openMark("tooltip");
		const field = form.getByRole("textbox", { name: "text" });
		await userEvent.click(form.getByRole("button", { name: "적용" }));
		// ADM-CBL-19.1
		await waitFor(() => expect(field).toHaveFocus());
		// ADM-CBL-19.1
		expect([form.getByRole("alert").textContent, drawn(body, "tooltip").length]).toEqual([
			"text: 값을 입력해 주세요",
			0,
		]);
		await userEvent.type(field, "도움말{Enter}");
		await focusReturns(body);
		// ADM-CBL-19.1
		expect((await findDrawn(body, "tooltip", "설명할")).title).toBe("도움말");

		const lineOf = (type: string) => [...body.querySelectorAll("p")].find((each) => each.textContent?.startsWith(type));
		for (const type of UNSAFE) {
			await putCaret(lineOf(type));
			await userEvent.keyboard("!");
		}
		// ADM-CBL-19.2
		expect([UNSAFE.map((type) => lineOf(type)?.textContent), body.textContent?.includes("비밀 스택")]).toEqual([
			UNSAFE.map((type) => `${type} 글!`),
			false,
		]);
		const saved = await saveBody(canvasElement, isolated);
		// ADM-CBL-19.2
		expect(UNSAFE.map((type) => contentOf(saved, type))).toEqual(
			UNSAFE.map((type) => [text(`${type} 글!`, [{ type }])]),
		);
	},
};

/** 지금 화면에 살아 있는 `counted` 마크의 수. */
let alive = 0;
function Counted({ children }: MarkRenderProps) {
	useEffect(() => {
		alive += 1;
		return () => {
			alive -= 1;
		};
	}, []);
	return (
		<span data-mark="counted">
			{children}
			<small data-bubble="">덧붙인 글</small>
		</span>
	);
}
const counted = bodyScene([line("p-1", "앞 가운데 뒤"), line("p-2", "붙일 곳")], [], {
	site: { marks: [...marks, { type: "counted" }], components: { ...components, counted: Counted } as RenderComponents },
});

export const RegressionMarkViews: Story = {
	name: "회귀: 맞춤 마크를 걸어도 고른 글자가 그대로이고, 사이트가 덧붙인 글은 고칠 수 없으며, 마크를 지우면 컴포넌트도 사라진다",
	render: counted.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		selectTextInEditor(canvasElement, "가운데");
		await press("counted");
		await focusReturns(body);
		const view = await waitFor(() => {
			const [found] = drawn(body, "counted");
			if (!found) throw new Error("마크가 아직 그려지지 않았다");
			return found;
		});
		await new Promise((resolve) => setTimeout(resolve, 100));
		expect([
			window.getSelection()?.toString(),
			view.querySelector<HTMLElement>("[data-bubble]")?.isContentEditable,
			alive,
		]).toEqual(["가운데", false, 1]);

		await userEvent.keyboard("새 글");
		const [first] = await saveBody(canvasElement, counted);
		expect(first?.content).toEqual([text("앞 "), text("새 글", [{ type: "counted" }]), text(" 뒤")]);

		selectTextInEditor(canvasElement, "새 글");
		await press("counted");
		await waitFor(() => expect([alive, drawn(body, "counted").length]).toEqual([0, 0]));
	},
};

export const RegressionPasteMarks: Story = {
	name: "회귀: 맞춤 마크가 걸린 글을 복사해 붙이면 원형 보존 마크까지 속성째 맞춤 마크로 옮겨 오고, 정의에 맞지 않는 마크는 글자만 남는다",
	render: counted.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await putCaret(body.querySelectorAll("p")[1]);
		const mark = (type: string, attrs: object, value: string) =>
			`<span data-monti-custom-mark="customMark_${type}" data-monti-attrs='${JSON.stringify(attrs)}'>${value}</span>`;
		const raw = (value: object, word: string) => `<span data-monti-raw-mark='${JSON.stringify(value)}'>${word}</span>`;
		pasteHtml(
			body,
			`<p>${mark("color", { color: "red", extra: "keep" }, "빨강")}${mark("tooltip", { text: "" }, "빈 설명")}${raw({ type: "tooltip", text: "원형" }, "원형 설명")}${raw({ type: "tooltip", text: "" }, "빈 원형")}</p>`,
		);
		expect((await findDrawn(body, "tooltip", "원형 설명")).title).toBe("원형");
		const [, second] = await saveBody(canvasElement, counted);
		expect(second?.content).toEqual([
			text("붙일 곳"),
			text("빨강", [{ type: "color", color: "red", extra: "keep" }]),
			text("빈 설명"),
			text("원형 설명", [{ type: "tooltip", text: "원형" }]),
			text("빈 원형"),
		]);
	},
};

const composed = bodyScene([{ id: "p-1", type: "paragraph", content: [text("알림 글", [{ type: "counted" }])] }], [], {
	site: { marks: [{ type: "counted" }], components: { counted: Counted } as RenderComponents },
});

export const RegressionComposeInMark: Story = {
	name: "회귀: 맞춤 마크 안에서 한글을 조합하는 동안 글자가 사라지지 않고, 조합하며 버린 컴포넌트도 남지 않는다",
	render: composed.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		const view = await waitFor(() => {
			const [found] = drawn(body, "counted");
			if (!found) throw new Error("마크가 아직 그려지지 않았다");
			return found;
		});
		const letters = document.createTreeWalker(view, NodeFilter.SHOW_TEXT).nextNode() as globalThis.Text;
		await putCaret(letters.parentElement);
		// 브라우저가 조합할 때처럼 이벤트 사이에 글자를 DOM에 바로 적는다.
		const wait = () => new Promise((resolve) => setTimeout(resolve, 60));
		body.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
		for (const typed of ["ㅎ", "하", "한"]) {
			letters.data = `알림 글${typed}`;
			window.getSelection()?.collapse(letters, letters.length);
			await wait();
		}
		body.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, data: "한" }));
		await waitFor(() => expect([alive, drawn(body, "counted").length]).toEqual([1, 1]));
		const [first] = await saveBody(canvasElement, composed);
		expect(first?.content).toEqual([text("알림 글한", [{ type: "counted" }])]);
	},
};

const wrapped = {
	memoMark: memo(async ({ children }: MarkRenderProps) => <em>{children}</em>),
	refMark: forwardRef<HTMLElement, MarkRenderProps>((async ({ children }: MarkRenderProps, _ref: unknown) => (
		<em>{children}</em>
	)) as unknown as Parameters<typeof forwardRef<HTMLElement, MarkRenderProps>>[0]),
	lazyMark: lazy(async () => ({
		default: (async ({ children }: MarkRenderProps) => <em>{children}</em>) as unknown as () => null,
	})),
	calmMark: memo(({ children }: MarkRenderProps) => <span data-mark="calm">{children}</span>),
};
const WRAPPED = Object.keys(wrapped);
const wrappedScene = bodyScene(
	WRAPPED.map((type) => ({ id: type, type: "paragraph", content: [text(`${type} 글`, [{ type }])] })),
	[],
	{ site: { marks: WRAPPED.map((type) => ({ type })), components: wrapped as unknown as RenderComponents } },
);

export const RegressionWrappedAsyncMarks: Story = {
	name: "회귀: memo · forwardRef · lazy로 감싼 비동기 마크도 글자만 남아 편집되고, 감싼 보통 마크는 그대로 그려진다",
	render: wrappedScene.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await findDrawn(body, "calm", "calmMark 글");
		const lineOf = (type: string) => [...body.querySelectorAll("p")].find((each) => each.textContent?.startsWith(type));
		for (const type of WRAPPED) {
			await putCaret(lineOf(type));
			await userEvent.keyboard("!");
		}
		expect([body.querySelector("em"), WRAPPED.map((type) => lineOf(type)?.textContent)]).toEqual([
			null,
			WRAPPED.map((type) => `${type} 글!`),
		]);
	},
};

const note = {
	type: "note",
	attrs: z
		.object({ level: z.enum(["low", "mid", "high"]), locks: z.array(z.string()).optional() })
		.refine((attrs) => !(attrs.locks && attrs.level === "high"), "잠긴 글은 high로 바꿀 수 없어요"),
};
const LOCKED = { type: "note", level: "low", locks: ["a"] };
const mixed = bodyScene(
	[
		{
			id: "p-1",
			type: "paragraph",
			content: [text("열린 글", [{ type: "note", level: "low" }]), text("잠긴 글", [LOCKED]), text("맨 글")],
		},
	],
	[],
	{ site: { marks: [note] } },
);

export const RegressionMixedPieces: Story = {
	name: "회귀: 속성이 다른 글자를 함께 골라 고치면 조각마다 검사해, 하나라도 맞지 않으면 까닭을 알리고 아무것도 바꾸지 않는다",
	render: mixed.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		const before = body.querySelector("p")?.outerHTML;
		body.focus();
		window.getSelection()?.selectAllChildren(body.querySelector("p") as Element);
		document.dispatchEvent(new Event("selectionchange"));
		const form = await openMark("note");
		await choose(form, "level", "high");
		await userEvent.click(form.getByRole("button", { name: "적용" }));
		expect((await form.findByRole("alert")).textContent).toBe("잠긴 글은 high로 바꿀 수 없어요");
		expect(body.querySelector("p")?.outerHTML).toBe(before);

		await choose(form, "level", "mid");
		expect(form.queryByRole("alert")).toBeNull();
		await userEvent.click(form.getByRole("button", { name: "적용" }));
		await focusReturns(body);
		const [changed] = await saveBody(canvasElement, mixed);
		expect(changed?.content).toEqual([
			text("열린 글", [{ type: "note", level: "mid" }]),
			text("잠긴 글", [{ ...LOCKED, level: "mid" }]),
			text("맨 글", [{ type: "note", level: "mid" }]),
		]);
	},
};

/** 아이콘 단추여도 글 칸 하나에 다 서지 못하는 수의 마크. */
const MANY = ["highlight", ...Array.from({ length: 15 }, (_, at) => `strong-emphasis-${at + 1}`)];
const LONG = "a".repeat(80);
const CROWD = [...MANY, "color", "tooltip", LONG];
const crowdedScene = (editorMarks?: EditorMarkConfigs) =>
	bodyScene([line("p-1", `${"글 칸의 오른쪽 끝까지 이어지는 문장이에요. ".repeat(3)}끝말`)], [], {
		site: {
			marks: [...MANY.map((type) => ({ type })), ...marks.slice(1), { type: LONG }],
			components,
			editorMarks,
		},
	});
const crowded = crowdedScene();

const nameOf = (button: Element) => button.getAttribute("aria-label") ?? button.textContent ?? "";
/** `root` 안에서 맞춤 마크를 거는 단추들. 내장 서식의 단추는 뺀다. */
const markButtons = (root: HTMLElement, types: readonly string[] = CROWD) =>
	within(root)
		.getAllByRole("button")
		.filter((each) => types.includes(nameOf(each)));

/** 글자를 골라 막대를 띄우고 `더 보기`를 연다. 막대가 글 칸 안에 섰는지와, 막대와 `더 보기`에 나온 마크를 차례대로 돌려준다. */
async function openCrowded(canvasElement: HTMLElement, body: HTMLElement) {
	selectTextInEditor(canvasElement, "끝말");
	const bar = await screen.findByRole("toolbar", { name: "글자 서식" });
	await press("더 보기");
	const popover = await screen.findByRole("dialog", { name: "더 보기" });
	// 초점이 창으로 옮겨 오기 전에 누른 Escape는 본문이 받아 막대째 닫는다.
	await waitFor(() => {
		if (!popover.contains(document.activeElement)) throw new Error("더 보기 창에 초점이 없다");
	});
	const list = within(popover);
	const column = (body.parentElement as Element).getBoundingClientRect();
	const { left, right } = bar.getBoundingClientRect();
	return {
		list,
		isInside: left >= column.left - 1 && right <= column.right + 1,
		names: [...markButtons(bar), ...markButtons(popover)].map(nameOf),
	};
}

export const RegressionCrowdedNarrow: Story = {
	name: "회귀: 맞춤 마크가 많아도 900×800에서 서식 막대가 글 칸을 벗어나지 않고 모든 마크를 걸고 고칠 수 있다",
	globals: { viewport: { value: "narrow" } },
	parameters: { viewport: { options: { narrow: { name: "900×800", styles: { width: "900px", height: "800px" } } } } },
	render: crowded.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		const { list, isInside, names } = await openCrowded(canvasElement, body);
		expect([window.innerWidth, isInside, names]).toEqual([900, true, CROWD]);

		await userEvent.click(list.getByRole("button", { name: "tooltip" }));
		const form = within(await screen.findByRole("dialog", { name: "tooltip" }));
		const field = form.getByRole("textbox", { name: "text" });
		await waitFor(() => expect(field).toHaveFocus());
		await userEvent.type(field, "도움말{Enter}");
		await focusReturns(body);
		expect((await findDrawn(body, "tooltip", "끝말")).title).toBe("도움말");

		await userEvent.click(await screen.findByRole("button", { name: "더 보기", pressed: true }));
		await userEvent.click(await screen.findByRole("button", { name: "tooltip", pressed: true }));
		await press("제거");
		await waitFor(() => expect(drawn(body, "tooltip")).toEqual([]));

		await press("더 보기");
		await press(LONG);
		const [saved] = await saveBody(canvasElement, crowded);
		expect(saved?.content?.at(-1)).toEqual(text("끝말", [{ type: LONG }]));
	},
};

export const RegressionCrowdedDesktop: Story = {
	name: "회귀: 1440×900에서도 모든 맞춤 마크가 막대나 `더 보기`에 있고, 글 칸이 좁아지면 막대의 마크를 줄여 칸 안에 선다",
	globals: { viewport: { value: "desktop" } },
	parameters: {
		viewport: { options: { desktop: { name: "1440×900", styles: { width: "1440px", height: "900px" } } } },
	},
	render: crowded.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		const { isInside, names } = await openCrowded(canvasElement, body);
		expect([window.innerWidth, isInside, names]).toEqual([1440, true, CROWD]);
		pressEscape();
		await focusReturns(body);

		const bar = screen.getByRole("toolbar", { name: "글자 서식" });
		const column = body.parentElement as HTMLElement;
		const shown = () => markButtons(bar).length;
		const wide = shown();
		column.style.width = "480px";
		await waitFor(() => {
			expect(shown()).toBeLessThan(wide);
			expect(bar.getBoundingClientRect().right).toBeLessThanOrEqual(column.getBoundingClientRect().right + 1);
		});
		column.style.width = "";
		await waitFor(() => expect(shown()).toBe(wide));
	},
};

export const RegressionResizeEveryFrame: Story = {
	name: "회귀: `더 보기`가 떠 있는 채 글 칸의 너비가 프레임마다 바뀌어 막대의 마크 수가 달라져도 `ResizeObserver` 오류가 나지 않는다",
	render: crowded.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		const column = body.parentElement as HTMLElement;
		column.style.width = "480px";
		await openCrowded(canvasElement, body);
		const bar = screen.getByRole("toolbar", { name: "글자 서식", hidden: true });
		const shown = () => bar.querySelectorAll("button").length;
		const errors: string[] = [];
		const listen = ({ message }: ErrorEvent) => errors.push(message);
		window.addEventListener("error", listen);
		const before = shown();
		for (let width = 480; width <= 660; width += 10) {
			column.style.width = `${width}px`;
			await new Promise((resolve) => requestAnimationFrame(resolve));
		}
		await waitFor(() => expect(shown()).toBeGreaterThan(before));
		window.removeEventListener("error", listen);
		column.style.width = "";
		expect(errors).toEqual([]);
	},
};

const keyboard = bodyScene([line("p-1", "강조할 글")], [], { site });

/** 초점이 막대의 `name` 단추에 닿을 때까지 Tab을 누른다. */
async function tabToMark(name: string) {
	for (let tries = 0; tries < 60; tries += 1) {
		await userEvent.tab();
		const { activeElement } = document;
		if (activeElement?.closest('[role="toolbar"]') && nameOf(activeElement) === name) return;
	}
	throw new Error(`Tab으로 ${name} 단추에 닿지 못했다`);
}

export const RegressionTabBackToBar: Story = {
	name: "회귀: Tab으로 서식 막대에 들어가 마크를 건 뒤에도, 고른 글자가 그대로면 다시 Tab으로 막대에 들어가 뺄 수 있다",
	render: keyboard.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		selectTextInEditor(canvasElement, "강조할");
		await screen.findByRole("toolbar", { name: "글자 서식" });
		await tabToMark("highlight");
		await userEvent.keyboard("{Enter}");
		await focusReturns(body);
		await findDrawn(body, "highlight", "강조할");

		await tabToMark("highlight");
		expect(document.activeElement).toHaveAttribute("aria-pressed", "true");
		await userEvent.keyboard("{Enter}");
		await focusReturns(body);
		await waitFor(() => expect(drawn(body, "highlight")).toEqual([]));
	},
};

/** 단추의 이름 · 보이는 글자 · 아이콘 · 크기. */
const lookOf = (button: HTMLElement) => ({
	name: nameOf(button),
	text: button.textContent,
	icon: [...(button.querySelector("svg")?.classList ?? [])].find((each) => each.startsWith("lucide-")),
	size: [button.offsetWidth, button.offsetHeight],
});
const ICON_SIZE = [28, 28];

const looks = bodyScene([line("p-1", "강조할 글")], [], {
	site: { ...site, editorMarks: { highlight: { icon: Pilcrow, label: "문단 강조" }, color: { label: "글자색" } } },
});

export const RegressionMarkLooks: Story = {
	name: "회귀: 서식 막대의 맞춤 마크는 늘 28×28 아이콘 단추이고, `editorMarks`의 아이콘과 이름을 쓰며 없으면 기본 아이콘과 `type`을 쓴다",
	render: looks.render,
	play: async ({ canvasElement }) => {
		await findBody(canvasElement);
		selectTextInEditor(canvasElement, "강조할");
		const bar = await screen.findByRole("toolbar", { name: "글자 서식" });
		expect(markButtons(bar, ["문단 강조", "글자색", "tooltip"]).map(lookOf)).toEqual([
			{ name: "문단 강조", text: "", icon: "lucide-pilcrow", size: ICON_SIZE },
			{ name: "글자색", text: "", icon: "lucide-highlighter", size: ICON_SIZE },
			{ name: "tooltip", text: "", icon: "lucide-highlighter", size: ICON_SIZE },
		]);

		await userEvent.hover(within(bar).getByRole("button", { name: "문단 강조" }));
		await waitFor(() => expect(screen.getByText("문단 강조")).toBeVisible());

		const form = await openMark("글자색");
		await waitFor(() => expect(form.getByRole("form", { name: "글자색" })).toBeVisible());
	},
};

const crowdedLooks = crowdedScene({ tooltip: { icon: MessageSquareText, label: "도움말" } });

export const RegressionMoreMarksLooks: Story = {
	name: "회귀: `더 보기`의 맞춤 마크는 아이콘과 이름으로 서고, 눌러서 열면 창이, 키보드로 열면 첫 항목이 초점을 받는다",
	render: crowdedLooks.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		const { list } = await openCrowded(canvasElement, body);
		const popover = screen.getByRole("dialog", { name: "더 보기" });
		expect(document.activeElement).toBe(popover);
		const icons = list.getAllByRole("button").map((each) => [nameOf(each), lookOf(each).icon]);
		expect(icons.slice(-3)).toEqual([
			["color", "lucide-highlighter"],
			["도움말", "lucide-message-square-text"],
			[LONG, "lucide-highlighter"],
		]);
		await userEvent.click(list.getByRole("button", { name: "도움말" }));
		await waitFor(() => expect(screen.getByRole("dialog", { name: "도움말" })).toBeVisible());
		pressEscape();
		await focusReturns(body);

		await tabToMark("더 보기");
		await userEvent.keyboard("{Enter}");
		const [first] = within(await screen.findByRole("dialog", { name: "더 보기" })).getAllByRole("button");
		await waitFor(() => expect(first).toHaveFocus());
	},
};

const rawPaste = bodyScene([line("p-1", "앞 글"), line("p-2", "끝")], [], {
	site: {
		marks,
		blocks: [
			{ type: "banner", holds: "text", attrs: z.object({ tone: z.enum(["info", "warning"]) }) },
			{ type: "group", holds: "blocks" },
		],
		components: {
			...components,
			banner: ({ children }: BlockRenderProps) => <p data-block="banner">{children}</p>,
			group: ({ children }: BlockRenderProps) => <section data-block="group">{children}</section>,
		} as RenderComponents,
	},
});

export const RegressionPasteRawBlocks: Story = {
	name: "회귀: 원형 보존 블록을 붙여넣어도 등록된 블록과 마크는 전용 노드와 마크로 돌아와 바로 고치고, 등록되지 않은 블록은 원형으로 남는다",
	render: rawPaste.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await putCaret(body.querySelector("p"));
		const raw = (value: object) => {
			const data = JSON.stringify(value).replaceAll('"', "&quot;");
			return `<div data-monti-raw-block="x" data-monti-raw="${data}">[x]</div>`;
		};
		const banner = { type: "banner", attrs: { tone: "info", extra: "keep" } };
		const marked = text("도움말 글", [{ type: "tooltip", text: "설명" }]);
		pasteHtml(
			body,
			[
				"<p>에 이어 붙인 글</p>",
				raw({ ...banner, id: "b-1", content: [marked] }),
				raw({ id: "g-1", type: "group", children: [{ ...banner, id: "b-2", content: [text("안쪽 글")] }] }),
				raw({ id: "l-1", type: "legacy", content: [text("옛 글")] }),
				`<div data-monti-custom="customBlocks_group">${raw({ ...banner, id: "b-4", content: [text("담긴 글")] })}</div>`,
				raw({ id: "b-3", type: "banner", attrs: { tone: "loud" }, content: [text("틀린 글")] }),
			].join(""),
		);
		expect((await findDrawn(body, "tooltip", "도움말 글")).title).toBe("설명");
		expect([...body.querySelectorAll("[data-monti-raw-block]")].map((each) => each.textContent)).toEqual([
			"[legacy] 옛 글",
		]);

		await putCaret(body.querySelector('[data-block="group"] [data-block="banner"]'));
		await userEvent.keyboard("!");
		const saved = await saveBody(canvasElement, rawPaste);
		const [before, first, group, legacy, holder] = saved;
		expect(saved.map(({ type }) => type)).toEqual(["paragraph", "banner", "group", "legacy", "group", "paragraph"]);
		expect([before?.content, body.querySelectorAll('[data-block="group"] [data-node-view-content] p').length]).toEqual([
			[text("앞 글에 이어 붙인 글")],
			2,
		]);
		expect(holder?.children?.map(({ type, content }) => [type, content])).toEqual([["banner", [text("담긴 글")]]]);
		expect([first?.attrs, first?.content, legacy?.content]).toEqual([banner.attrs, [marked], [text("옛 글")]]);
		expect(group?.children?.map(({ type, attrs, content }) => [type, attrs, content])).toEqual([
			["banner", banner.attrs, [text("안쪽 글!")]],
		]);
	},
};
