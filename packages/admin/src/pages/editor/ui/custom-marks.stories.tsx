import type { MarkRenderProps, RenderComponents } from "@monti-cms/render";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect } from "react";
import { expect, screen, userEvent, waitFor, within } from "storybook/test";
import { z } from "zod";
import type { Block } from "../../../data/types.ts";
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
	name: "회귀: 맞춤 마크가 걸린 글을 복사해 붙이면 속성째 옮겨 오고, 정의에 맞지 않는 마크는 글자만 남는다",
	render: counted.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await putCaret(body.querySelectorAll("p")[1]);
		const mark = (type: string, attrs: object, value: string) =>
			`<span data-monti-custom-mark="customMark_${type}" data-monti-attrs='${JSON.stringify(attrs)}'>${value}</span>`;
		pasteHtml(
			body,
			`<p>${mark("color", { color: "red", extra: "keep" }, "빨강")}${mark("tooltip", { text: "" }, "빈 설명")}</p>`,
		);
		const [, second] = await saveBody(canvasElement, counted);
		expect(second?.content).toEqual([
			text("붙일 곳"),
			text("빨강", [{ type: "color", color: "red", extra: "keep" }]),
			text("빈 설명"),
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
