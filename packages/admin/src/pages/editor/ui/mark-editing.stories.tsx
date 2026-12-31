import type { MarkRenderProps, RenderComponents } from "@monti-cms/render";
import type { Meta, StoryObj } from "@storybook/react-vite";
import type { Editor } from "@tiptap/react";
import { forwardRef, lazy, memo } from "react";
import { expect, screen, userEvent, waitFor, within } from "storybook/test";
import { z } from "zod";
import type {
	EditorMarkConfigs,
	EditorMarkConfigsFor,
	EditorMarkEditorProps,
} from "../../../shared/lib/editor-marks.ts";
import { ENTRY_ID } from "./story-fixtures.ts";
import {
	bodyScene,
	EditorHarness,
	editorOf,
	editorScene,
	findBody,
	focusReturns,
	line,
	press,
	pressEscape,
	putCaret,
	saveBody,
	selectTextInEditor,
	text,
} from "./story-harness.tsx";

// 맞춤 마크의 속성을 고치는 창과 커서 카드(docs/refactor/admin.md의 2A단계 커스텀 마크).

const meta: Meta<typeof EditorHarness> = {
	title: "Tests/Editor/MarkEditing",
	component: EditorHarness,
	parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj<typeof EditorHarness>;

const COLORS = z.enum(["red", "yellow"]).optional();
const marks = [
	{ type: "highlight" },
	{ type: "tooltip", attrs: z.object({ text: z.string().min(1, "설명을 적어 주세요") }) },
	{
		type: "color",
		attrs: z
			.object({ color: COLORS, background: COLORS })
			.refine((attrs) => Boolean(attrs.color || attrs.background), "글자색이나 배경색을 골라 주세요"),
	},
	{ type: "mention", attrs: z.object({ target: z.object({ id: z.string().min(1) }) }) },
] as const;

const drawnAs = (name: string) =>
	function Mark({ attrs, children }: MarkRenderProps) {
		return (
			<span data-mark={name} data-attrs={JSON.stringify(attrs)}>
				{children}
			</span>
		);
	};
const components = Object.fromEntries(marks.map(({ type }) => [type, drawnAs(type)])) as RenderComponents;

const TIP = { type: "tooltip", text: "도움말", extra: "keep" };
const COLOR = { type: "color", color: "red" };
const LINK = { type: "link", href: "https://example.dev" };

const drawn = (root: HTMLElement, name: string, value: string) => {
	const found = [...root.querySelectorAll<HTMLElement>(`[data-mark="${name}"]`)].find(
		(each) => each.textContent === value,
	);
	if (!found) throw new Error(`${name} 마크가 '${value}'에 그려지지 않았다`);
	return found;
};
const findDrawn = (root: HTMLElement, name: string, value: string) => waitFor(() => drawn(root, name, value));
const attrsOf = (mark: HTMLElement) => JSON.parse(mark.dataset.attrs ?? "null");

const findWindow = async (name: string) => {
	const dialog = await screen.findByRole("dialog", { name });
	await waitFor(() => {
		if (!dialog.contains(document.activeElement)) throw new Error("속성 창에 초점이 없다");
	});
	return dialog;
};
const noWindow = () =>
	waitFor(() => {
		if (screen.queryByRole("dialog")) throw new Error("속성 창이 아직 열려 있다");
	});
const formatBar = () => screen.queryByRole("toolbar", { name: "글자 서식", hidden: true });
/** 커서 카드. 서식 막대와 이름으로 가린다. */
const findCard = (name: string) => screen.findByRole("toolbar", { name });
const noCard = (name: string) =>
	waitFor(() => {
		if (screen.queryByRole("toolbar", { name })) throw new Error("카드가 아직 떠 있다");
	});
/** 두 요소가 같은 줄에 서는지. */
const isInLine = (one: Element, other: Element) => {
	const [a, b] = [one.getBoundingClientRect(), other.getBoundingClientRect()];
	return Math.abs(a.top + a.height / 2 - (b.top + b.height / 2)) <= 1;
};

const forms = bodyScene([line("p-1", "설명할 글"), line("p-2", "색칠할 글")], [], { site: { marks, components } });

export const RegressionForms: Story = {
	name: "회귀: 속성 창에는 제목이 없고, 한 줄 글 속성 하나는 링크처럼 칸과 단추가 한 줄에 서며, 여러 속성은 칸 목록으로 선다",
	render: forms.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		selectTextInEditor(canvasElement, "설명할");
		await press("tooltip");
		const dialog = await findWindow("tooltip");
		const form = within(dialog);
		const field = form.getByRole("textbox", { name: "text" });
		expect([
			dialog.querySelector('[data-slot="popover-title"]'),
			dialog.textContent,
			isInLine(field, form.getByRole("button", { name: "적용" })),
			form.queryByRole("button", { name: "제거" }),
		]).toEqual([null, "", true, null]);

		await userEvent.click(form.getByRole("button", { name: "적용" }));
		const alert = await form.findByRole("alert");
		expect([alert.textContent, document.activeElement === field]).toEqual(["text: 설명을 적어 주세요", true]);
		expect(alert.getBoundingClientRect().top).toBeGreaterThanOrEqual(field.getBoundingClientRect().bottom);
		await userEvent.type(field, "도움말{Enter}");
		await focusReturns(body);
		await findDrawn(body, "tooltip", "설명할");

		await press("tooltip");
		const again = within(await findWindow("tooltip"));
		expect(again.getByRole("textbox", { name: "text" })).toHaveValue("도움말");
		expect(isInLine(again.getByRole("textbox"), again.getByRole("button", { name: "제거" }))).toBe(true);
		await userEvent.click(again.getByRole("button", { name: "제거" }));
		await focusReturns(body);
		await waitFor(() => expect(body.querySelector("[data-mark]")).toBeNull());

		selectTextInEditor(canvasElement, "색칠할");
		await press("color");
		const fields = await findWindow("color");
		expect([
			fields.querySelector('[data-slot="popover-title"]'),
			within(fields).queryByText("color", { selector: "p, h2" }),
			within(fields)
				.getAllByRole("combobox")
				.map((each) => each.getAttribute("aria-label")),
			within(fields).getByRole("form", { name: "color" }) !== null,
		]).toEqual([null, null, ["color", "background"], true]);
	},
};

/** 사이트의 편집 UI가 마지막으로 받은 것과 `apply`가 돌려준 값. */
let received: EditorMarkEditorProps | null = null;
let accepted: boolean | null = null;

function Swatches({ attrs, active, apply, remove, close }: EditorMarkEditorProps<{ color?: "red" | "yellow" }>) {
	received = { type: "color", attrs, active, apply, remove, close } as EditorMarkEditorProps;
	const swatch = (name: string, color: string) => (
		<button
			type="button"
			aria-pressed={attrs.color === color}
			onClick={() => {
				accepted = apply({ color: color as "red" });
			}}
		>
			{name}
		</button>
	);
	return (
		<div data-swatches="">
			{swatch("빨강", "red")}
			{swatch("노랑", "yellow")}
			{swatch("없는 색", "pink")}
			<button type="button" onClick={remove}>
				색 빼기
			</button>
			<button type="button" onClick={close}>
				닫기
			</button>
		</div>
	);
}

const editorMarks: EditorMarkConfigsFor<typeof marks> = {
	color: { label: "글자색", Editor: Swatches },
	mention: {
		label: "언급",
		Editor: ({ apply, close }) => (
			<button
				type="button"
				onClick={() => {
					apply({ target: { id: "monti" } });
					close();
				}}
			>
				monti 언급
			</button>
		),
	},
};
const KEPT = { ...COLOR, background: "yellow", extra: "keep" };
const custom = bodyScene(
	[{ id: "p-1", type: "paragraph", content: [text("색칠", [KEPT]), text("할 글")] }, line("p-2", "부를 글")],
	[],
	{ site: { marks, components, editorMarks } },
);

export const RegressionCustomEditor: Story = {
	name: "회귀: `editorMarks`의 Editor가 자동 폼 대신 서고, 조각마다 검사해 다른 속성을 남긴 채 거듭 고치며, 맞지 않으면 거절하고 닫힌 뒤에는 고치지 않는다",
	render: custom.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		selectTextInEditor(canvasElement, "부를");
		await press("언급");
		await findWindow("언급");
		await press("monti 언급");
		await focusReturns(body);
		expect(attrsOf(await findDrawn(body, "mention", "부를"))).toEqual({ target: { id: "monti" } });

		selectTextInEditor(canvasElement, "색칠");
		await press("글자색");
		const dialog = await findWindow("글자색");
		expect([dialog.querySelector("form, [data-slot='popover-title']"), received?.active, received?.attrs]).toEqual([
			null,
			true,
			{ color: "red", background: "yellow", extra: "keep" },
		]);
		await press("없는 색");
		expect([accepted, attrsOf(drawn(body, "color", "색칠")).color]).toEqual([false, "red"]);

		await press("노랑");
		await waitFor(() => expect(screen.getByRole("button", { name: "노랑" })).toHaveAttribute("aria-pressed", "true"));
		expect([accepted, dialog.isConnected, dialog.contains(document.activeElement)]).toEqual([true, true, true]);
		await press("빨강");
		await press("노랑");
		await press("닫기");
		await focusReturns(body);
		await noWindow();
		const late = received;
		expect(late?.apply({ color: "red" })).toBe(false);
		late?.remove();
		const [first] = await saveBody(canvasElement, custom);
		expect(first?.content).toEqual([text("색칠", [{ ...KEPT, color: "yellow" }]), text("할 글")]);

		await press("되돌리기");
		await waitFor(() => expect(attrsOf(drawn(body, "color", "색칠")).color).toBe("red"));
		await focusReturns(body);

		selectTextInEditor(canvasElement, "색칠");
		await press("글자색");
		await findWindow("글자색");
		await press("색 빼기");
		await focusReturns(body);
		await noWindow();
		await waitFor(() => expect(body.querySelector('[data-mark="color"]')).toBeNull());
	},
};

const SECRET = "마크 편집 UI의 비밀 스택";
const pending = async () => <em>늦은 편집 UI</em>;
const BROKEN = {
	broken: () => {
		throw new Error(SECRET);
	},
	late: pending,
	memoLate: memo(pending),
	refLate: forwardRef<HTMLElement, EditorMarkEditorProps>(pending as unknown as () => null),
	lazyLate: lazy(async () => ({ default: pending as unknown as () => null })),
	brokenNested: () => {
		throw new Error(SECRET);
	},
	brokenFields: () => {
		throw new Error(SECRET);
	},
};
/** 자동 폼이 한 줄 글 하나인 것. */
const BROKEN_LINES = Object.keys(BROKEN).filter((type) => type !== "brokenNested" && type !== "brokenFields");
const BROKEN_ATTRS: Record<string, z.ZodType> = { brokenNested: marks[3].attrs, brokenFields: marks[2].attrs };
const isolated = bodyScene([line("p-1", "설명할 글")], [], {
	site: {
		marks: Object.keys(BROKEN).map((type) => ({
			type,
			attrs: BROKEN_ATTRS[type] ?? marks[1].attrs,
		})),
		editorMarks: Object.fromEntries(
			Object.entries(BROKEN).map(([type, Editor]) => [type, { Editor }]),
		) as unknown as EditorMarkConfigs,
	},
});

export const RegressionBrokenEditors: Story = {
	name: "회귀: Editor가 오류를 던지거나 감싼 것까지 Promise를 돌려주면 자동 폼이, 자동 폼도 없으면 안내가 대신 선다",
	// React는 오류 경계가 받은 오류도 콘솔에 적으므로 의도한 오류 메시지만 허용한다. 그 밖의 콘솔 오류(Promise)는 실패다.
	parameters: { layoutLint: { allowConsoleError: [SECRET] } },
	render: isolated.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		selectTextInEditor(canvasElement, "설명할");
		for (const type of BROKEN_LINES) {
			await press(type);
			const field = await within(await screen.findByRole("dialog", { name: type })).findByRole("textbox", {
				name: "text",
			});
			await userEvent.type(field, `${type} 설명{Enter}`);
			await focusReturns(body);
			await noWindow();
		}
		await press("brokenNested");
		const dialog = await findWindow("brokenNested");
		expect(dialog.textContent).toBe("편집 창을 열지 못했어요");
		pressEscape();
		await focusReturns(body);
		await press("brokenFields");
		const fields = within(await findWindow("brokenFields"));
		expect(fields.getAllByRole("combobox").map((each) => each.offsetWidth)).toEqual([256, 256]);
		pressEscape();
		await focusReturns(body);
		const [first] = await saveBody(canvasElement, isolated);
		expect(first?.content?.[0]).toEqual(
			text(
				"설명할",
				BROKEN_LINES.map((type) => ({ type, text: `${type} 설명` })),
			),
		);
	},
};

const cards = editorScene(
	(fixtures) => {
		const post = fixtures.entries.find(({ id }) => id === ENTRY_ID);
		const snapshot = fixtures.publishedSnapshots?.[ENTRY_ID];
		if (!post || !snapshot) throw new Error("글이나 발행본이 없다");
		const bold = { type: "bold" };
		post.body = {
			blocks: [
				{
					id: "p-1",
					type: "paragraph",
					content: [text("앞 "), text("설명", [TIP]), text("글", [TIP, bold]), text(" 뒤")],
				},
				{ id: "p-2", type: "paragraph", content: [text("겹친 링크", [TIP, LINK])] },
				{ id: "p-3", type: "paragraph", content: [text("켜기만", [{ type: "highlight" }])] },
				{ id: "p-4", type: "paragraph", content: [text("색칠한 글", [COLOR])] },
			],
		};
		snapshot.body = { blocks: [{ id: "p-1", type: "paragraph", content: [text("발행한 설명", [TIP])] }] };
	},
	{ site: { marks, components, editorMarks: { tooltip: { label: "툴팁" }, color: { label: "글자색" } } } },
);

export const RegressionCursorCard: Story = {
	name: "회귀: 속성 있는 마크에 커서를 두면 이름과 값의 카드가 떠 그 마크 전체를 그 자리에서 고치고 빼며, Escape는 편집, 카드 차례로 닫는다",
	render: cards.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		const tipOf = async (value: string) => (await findDrawn(body, "tooltip", value)) as HTMLElement;
		await putCaret(await tipOf("설명"), "start");
		await userEvent.keyboard("{ArrowRight}");
		const card = await findCard("툴팁");
		expect([
			card.textContent,
			within(card)
				.getAllByRole("button")
				.map((each) => each.getAttribute("aria-label")),
			screen.queryByRole("toolbar", { name: "글자 서식" }),
		]).toEqual(["툴팁도움말", ["수정", "제거"], null]);

		await press("수정");
		const field = await screen.findByRole("textbox", { name: "text" });
		await waitFor(() => expect(field).toHaveFocus());
		pressEscape();
		await focusReturns(body);
		await findCard("툴팁");
		expect(screen.queryByRole("textbox", { name: "text" })).toBeNull();
		pressEscape();
		await noCard("툴팁");
		body.blur();
		body.focus();
		await new Promise((resolve) => setTimeout(resolve, 100));
		expect(screen.queryByRole("toolbar", { name: "툴팁" })).toBeNull();

		await putCaret(await tipOf("설명"));
		await findCard("툴팁");
		await press("수정");
		const input = await screen.findByRole("textbox", { name: "text" });
		await userEvent.clear(input);
		await userEvent.keyboard("{Enter}");
		expect((await screen.findByRole("alert")).textContent).toBe("text: 설명을 적어 주세요");
		await userEvent.type(input, "새 말{Enter}");
		await focusReturns(body);
		expect((await findCard("툴팁")).textContent).toBe("툴팁새 말");
		const next = { ...TIP, text: "새 말" };
		const [edited] = await saveBody(canvasElement, cards);
		expect(edited?.content).toEqual([
			text("앞 "),
			text("설명", [next]),
			text("글", [{ type: "bold" }, next]),
			text(" 뒤"),
		]);

		// 본문 밖(`저장`)을 누르면 카드가 닫히므로 커서를 다시 둔다.
		await putCaret(await tipOf("설명"));
		await press("제거");
		await focusReturns(body);
		await noCard("툴팁");
		expect(body.querySelector("p [data-mark='tooltip']")?.textContent).toBe("겹친 링크");
		await press("되돌리기");
		expect([attrsOf(await tipOf("설명")).text, attrsOf(await tipOf("글")).text]).toEqual(["새 말", "새 말"]);
	},
};

export const RegressionCardPlaces: Story = {
	name: "회귀: 링크와 겹치면 링크 카드가 뜨고, 켜고 끄는 마크와 발행본 보기에서는 마크 카드가 뜨지 않으며, 칸이 여럿이면 칸 목록으로 고친다",
	render: cards.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await putCaret(await findDrawn(body, "tooltip", "겹친 링크"));
		await findCard("링크");
		expect(screen.queryByRole("toolbar", { name: "툴팁" })).toBeNull();

		await putCaret(await findDrawn(body, "highlight", "켜기만"));
		await noCard("링크");
		expect(screen.queryByRole("toolbar", { name: "highlight" })).toBeNull();

		await putCaret(await findDrawn(body, "color", "색칠한 글"));
		expect((await findCard("글자색")).textContent).toBe("글자색color: red");
		await press("수정");
		const form = within(await screen.findByRole("form", { name: "글자색" }));
		await waitFor(() => expect(form.getByRole("combobox", { name: "color" })).toHaveFocus());
		await userEvent.click(form.getByRole("combobox", { name: "background" }));
		await userEvent.click(await screen.findByRole("option", { name: "yellow" }));
		await waitFor(() => {
			if (screen.queryByRole("listbox")) throw new Error("목록이 아직 열려 있다");
		});
		await userEvent.click(form.getByRole("button", { name: "적용" }));
		await focusReturns(body);
		expect((await findCard("글자색")).textContent).toBe("글자색color: red · background: yellow");

		await press("발행 및 글 작업");
		await userEvent.click(await screen.findByRole("menuitem", { name: "발행본 보기" }));
		const published = await findDrawn(canvasElement, "tooltip", "발행한 설명");
		await userEvent.click(published);
		window.getSelection()?.collapse(published.querySelector("[data-mark-view-content]") ?? published, 0);
		document.dispatchEvent(new Event("selectionchange"));
		await new Promise((resolve) => setTimeout(resolve, 100));
		expect(screen.queryByRole("toolbar", { name: "툴팁" })).toBeNull();
	},
};

/** 눌러야 불러오기 시작하는 편집 UI. */
const lazySwatches = lazy(async () => {
	await new Promise((resolve) => setTimeout(resolve, 100));
	return { default: Swatches };
});
const cardEditor = bodyScene([{ id: "p-1", type: "paragraph", content: [text("색칠", [KEPT]), text(" 글")] }], [], {
	site: { marks, components, editorMarks: { color: { label: "글자색", Editor: lazySwatches } } as EditorMarkConfigs },
});

export const RegressionCardEditor: Story = {
	name: "회귀: 커서 카드의 수정에도 Editor가 서서(늦게 불러와도 첫 단추가 초점을 받는다) 그 마크만 고치고, 닫으면 카드로 돌아온다",
	render: cardEditor.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await putCaret(await findDrawn(body, "color", "색칠"));
		await findCard("글자색");
		await press("수정");
		await waitFor(() => expect(screen.getByRole("button", { name: "빨강" })).toHaveFocus());
		await press("노랑");
		await waitFor(() => expect(screen.getByRole("button", { name: "노랑" })).toHaveAttribute("aria-pressed", "true"));
		await press("닫기");
		await focusReturns(body);
		await findCard("글자색");
		expect(screen.queryByRole("button", { name: "노랑" })).toBeNull();
		const [first] = await saveBody(canvasElement, cardEditor);
		expect(first?.content).toEqual([text("색칠", [{ ...KEPT, color: "yellow" }]), text(" 글")]);

		await putCaret(await findDrawn(body, "color", "색칠"));
		await press("수정");
		await press("색 빼기");
		await focusReturns(body);
		await noCard("글자색");
		await waitFor(() => expect(body.querySelector("[data-mark]")).toBeNull());
	},
};

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

/**
 * `leave`로 창을 닫고 그 자리, 다음 마이크로태스크, 다음 프레임에 `Editor`가 늦게 부른 `apply`의 답과 그때의 본문을 모은다. 닫기 전에 받은 것과
 * 닫힌 뒤 다시 그려지며 받은 것을 모두 부른다.
 */
async function lateEdits(body: HTMLElement, leave: (props: EditorMarkEditorProps) => void) {
	const before = received;
	if (!before) throw new Error("편집 UI가 아직 그려지지 않았다");
	const late = () => {
		const answers = [before, received].map((props) => props?.apply({ color: "yellow" }));
		before.remove();
		received?.remove();
		return [...answers, body.querySelector<HTMLElement>('[data-mark="color"]')?.dataset.attrs ?? null];
	};
	leave(before);
	const calls = [late()];
	await Promise.resolve();
	calls.push(late());
	await nextFrame();
	calls.push(late());
	return { before, calls };
}
const refusedWith = (attrs: object | null) => Array(3).fill([false, false, attrs && JSON.stringify(attrs)]);

const closing = bodyScene([{ id: "p-1", type: "paragraph", content: [text("색칠", [KEPT]), text("할 글")] }], [], {
	site: { marks, components, editorMarks },
});
const KEPT_ATTRS = { color: "red", background: "yellow", extra: "keep" };

export const RegressionLateEdits: Story = {
	name: "회귀: 닫거나 뺀 바로 그때부터 `apply`는 `false`이고 `remove`도 듣지 않으며, 다시 연 뒤에도 먼저 연 창의 것은 듣지 않는다",
	render: closing.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		const open = async () => {
			selectTextInEditor(canvasElement, "색칠");
			await press("글자색");
			await findWindow("글자색");
		};
		await open();
		const closed = await lateEdits(body, ({ close }) => close());
		expect(closed.calls).toEqual(refusedWith(KEPT_ATTRS));
		await noWindow();

		await open();
		expect([closed.before.apply({ color: "yellow" }), closed.before.remove()]).toEqual([false, undefined]);
		closed.before.close();
		await nextFrame();
		await findWindow("글자색");
		expect(attrsOf(drawn(body, "color", "색칠"))).toEqual(KEPT_ATTRS);

		const escaped = await lateEdits(body, () => pressEscape());
		expect(escaped.calls).toEqual(refusedWith(KEPT_ATTRS));
		await noWindow();

		await open();
		const removed = await lateEdits(body, ({ remove }) => remove());
		expect(removed.calls.map(([before, after]) => [before, after])).toEqual(Array(3).fill([false, false]));
		await noWindow();
		await waitFor(() => expect(body.querySelector("[data-mark]")).toBeNull());
	},
};

export const RegressionLateCardEdits: Story = {
	name: "회귀: 커서 카드에서 연 편집 UI도 닫은 바로 그때부터, 커서가 마크를 벗어나 카드가 사라져도 `apply`와 `remove`를 듣지 않는다",
	render: closing.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await putCaret(await findDrawn(body, "color", "색칠"));
		for (const leave of [({ close }: EditorMarkEditorProps) => close(), () => pressEscape()]) {
			await findCard("글자색");
			await press("수정");
			await waitFor(() => expect(screen.getByRole("button", { name: "빨강" })).toHaveFocus());
			expect((await lateEdits(body, leave)).calls).toEqual(refusedWith(KEPT_ATTRS));
			await focusReturns(body);
		}

		await findCard("글자색");
		await press("수정");
		await waitFor(() => expect(screen.getByRole("button", { name: "빨강" })).toHaveFocus());
		const left = received;
		await putCaret(body.querySelector("p"));
		await waitFor(() => expect(screen.queryByRole("button", { name: "노랑" })).toBeNull());
		expect(left?.apply({ color: "yellow" })).toBe(false);
		left?.remove();
		expect(attrsOf(drawn(body, "color", "색칠"))).toEqual(KEPT_ATTRS);
	},
};

const FILLERS = Array.from({ length: 12 }, (_, index) => ({ type: `filler-${index + 1}` }));
const crowded = bodyScene([{ id: "p-1", type: "paragraph", content: [text("색칠", [KEPT]), text("할 글")] }], [], {
	site: { marks: [...FILLERS, ...marks], components, editorMarks: editorMarks as EditorMarkConfigs },
});

const inPlace = bodyScene([line("p-1", "색칠할 글")], [], {
	site: {
		marks: [{ ...marks[2], type: "fields" }, ...FILLERS, ...marks],
		components,
		editorMarks: { ...editorMarks, fields: { label: "색 칸" } } as EditorMarkConfigs,
	},
});

export const RegressionLateMoreEdits: Story = {
	name: "회귀: `더 보기`에서 연 편집 UI도 닫은 바로 그때부터 `apply`와 `remove`를 듣지 않는다",
	render: crowded.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		selectTextInEditor(canvasElement, "색칠");
		await press("더 보기");
		await findWindow("더 보기");
		await press("글자색");
		await findWindow("글자색");
		const { calls } = await lateEdits(body, ({ close }) => close());
		expect(calls).toEqual(refusedWith(KEPT_ATTRS));
	},
};

export const RegressionInPlace: Story = {
	name: "회귀: 막대와 `더 보기`에서 속성 있는 마크를 고르면 막대가 그 자리에서 속성 창으로 바뀌고, Escape는 안의 목록, 창, 막대 차례로 닫으며 초점을 본문에 돌려준다",
	render: inPlace.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		const barReturns = async () => {
			await focusReturns(body);
			await noWindow();
			expect(formatBar()).not.toBeNull();
		};
		selectTextInEditor(canvasElement, "색칠");
		await press("색 칸");
		const fields = within(await findWindow("색 칸"));
		expect(formatBar()).toBeNull();
		await userEvent.click(fields.getByRole("combobox", { name: "background" }));
		await screen.findByRole("listbox");
		pressEscape();
		await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
		expect([screen.queryByRole("dialog", { name: "색 칸" }) !== null, formatBar()]).toEqual([true, null]);
		await waitFor(() => expect(fields.getByRole("combobox", { name: "background" })).toHaveFocus());
		pressEscape();
		await barReturns();

		await press("더 보기");
		await findWindow("더 보기");
		await press("글자색");
		await findWindow("글자색");
		expect([formatBar(), screen.queryByRole("dialog", { name: "더 보기" })]).toEqual([null, null]);
		pressEscape();
		await barReturns();
		pressEscape();
		await waitFor(() => expect(formatBar()).toBeNull());
		expect(body).toHaveFocus();
	},
};

export const RegressionSelectionLeaves: Story = {
	name: "회귀: 속성 창이 열린 채 고른 글자가 바뀌면 그 순간 창이 닫혀 막대로 돌아오고, 먼저 연 창의 것은 새로 고른 글자를 고치지 않는다",
	render: closing.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		selectTextInEditor(canvasElement, "색칠");
		await press("글자색");
		await findWindow("글자색");
		const { calls } = await lateEdits(body, () => selectTextInEditor(canvasElement, "할"));
		expect(calls).toEqual(refusedWith(KEPT_ATTRS));
		await noWindow();
		expect([formatBar() !== null, body.querySelectorAll("[data-mark]").length]).toEqual([true, 1]);
	},
};

/** `closing`에서 마크가 걸린 `색칠`과, 그 바깥의 `할`. */
const COLORED = { from: 1, to: 3 };
const ELSEWHERE = { from: 3, to: 4 };

/** 서식 막대와 커서 카드를 띄우는 자리. */
const openings = {
	bar: COLORED,
	card: 2,
};
/** 서식 막대나 커서 카드에서 `글자색` 창을 연다. */
async function openColor(body: HTMLElement, from: keyof typeof openings) {
	editorOf(body).chain().setTextSelection(openings[from]).focus().run();
	await focusReturns(body);
	await press(from === "bar" ? "글자색" : "수정");
	await findWindow("글자색");
	if (!received) throw new Error("편집 UI가 아직 그려지지 않았다");
	return received;
}

/** 창을 떠나는 일. 뒤이어 늦게 부른 것은 모두 거절돼야 한다. */
const leaves = {
	"고른 자리가 바뀜": ({ commands }: Editor) => commands.setTextSelection(ELSEWHERE),
	"본문 밖을 누름": () =>
		document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true })),
	remove: (_editor: Editor, props: EditorMarkEditorProps) => props.remove(),
};

/**
 * 창을 열고 `leave`로 떠나며 늦게 부른 `apply`의 답들과 그때의 본문. `isHeard`면 창을 열기 전에 등록한 `transaction` 처리기가 떠나는
 * 트랜잭션 안에서, 아니면 떠난 바로 그 자리에서 부른다.
 */
async function lateAnswers(
	body: HTMLElement,
	from: keyof typeof openings,
	leave: (typeof leaves)[keyof typeof leaves],
	isHeard: boolean,
) {
	const editor = editorOf(body);
	const before = editor.getJSON();
	const answers = new Set<boolean>();
	let props: EditorMarkEditorProps | null = null;
	let isCalling = false;
	const late = () => {
		if (!props || isCalling) return;
		isCalling = true;
		answers.add(props.apply({ color: "yellow" }));
		props.remove();
		isCalling = false;
	};
	if (isHeard) editor.on("transaction", late);
	props = await openColor(body, from);
	leave(editor, props);
	if (!isHeard) late();
	editor.off("transaction", late);
	const after = JSON.stringify(editor.getJSON());
	editor.commands.setTextSelection(ELSEWHERE);
	await noWindow();
	editor.commands.setContent(before);
	return { answers: [...answers], body: after === JSON.stringify(before) ? "그대로" : after.includes("yellow") };
}

export const RegressionLateInTurn: Story = {
	name: "회귀: 고른 자리가 바뀌거나 본문 밖을 누르거나 `remove`를 부른 바로 그 차례와 먼저 등록된 `transaction` 처리기 안에서도 늦은 `apply`와 `remove`를 듣지 않는다",
	render: closing.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		const kept = { answers: [false], body: "그대로" };
		const [moves, presses, removes] = ["고른 자리가 바뀜", "본문 밖을 누름", "remove"] as const;
		const cases = [
			[moves, false, kept],
			[moves, true, kept],
			[presses, false, kept],
			// 뺀 뒤의 본문에는 색이 하나도 없다. `KEPT`의 배경이 노랑이라 마크가 되살아나면 드러난다.
			[removes, true, { answers: [false], body: false }],
		] as const;
		const [rows, wanted]: unknown[][] = [[], []];
		for (const from of ["bar", "card"] as const) {
			for (const [way, isHeard, answer] of cases) {
				rows?.push([from, way, isHeard, await lateAnswers(body, from, leaves[way], isHeard)]);
				wanted?.push([from, way, isHeard, answer]);
			}
		}
		expect(rows).toEqual(wanted);
	},
};

export const RegressionMoveOnOpen: Story = {
	name: "회귀: 창을 여는 누름과 같은 차례에 고른 자리가 바뀌면, 새로 고른 글자를 고치는 창이 서지 않고 막대가 남는다",
	render: closing.render,
	play: async ({ canvasElement }) => {
		const { commands } = editorOf(await findBody(canvasElement));
		commands.setTextSelection(COLORED);
		(await screen.findByRole("button", { name: "글자색" })).click();
		commands.setTextSelection(ELSEWHERE);
		await nextFrame();
		await nextFrame();
		expect([screen.queryByRole("dialog"), formatBar() !== null]).toEqual([null, true]);
	},
};

/** 자동 폼 둘(`tooltip`은 한 줄, `fields`는 칸 목록)과 사이트의 `Editor`(`color`). */
const TWINS = [TIP, { type: "fields", color: "red" }, COLOR];
const FIRST = { from: 1, to: 3 };
const SECOND = { from: 8, to: 10 };
const twins = bodyScene(
	[{ id: "p-1", type: "paragraph", content: [text("처음", TWINS), text(" 그리고 "), text("다음", TWINS)] }],
	[],
	{
		site: {
			marks: [...marks, { ...marks[2], type: "fields" }],
			components,
			editorMarks: { color: { label: "글자색", Editor: Swatches } } as EditorMarkConfigs,
		},
	},
);
/** `처음`을 고르고 막대에서 `name` 창을 연다. */
async function openFirst(body: HTMLElement, name: string) {
	editorOf(body).chain().setTextSelection(FIRST).focus().run();
	await focusReturns(body);
	await press(name);
	return within(await findWindow(name));
}

export const RegressionRemoveBound: Story = {
	name: "회귀: 속성 창에서 마크를 빼는 동안 `transaction` 처리기가 고른 자리를 옮겨도 연 때 고른 글자의 마크만 빠지고, 그 안에서 부른 `apply`는 듣지 않는다",
	render: twins.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		const editor = editorOf(body);
		const before = editor.getJSON();
		const rows: unknown[] = [];
		for (const [name, button] of [
			["tooltip", "제거"],
			["fields", "제거"],
			["글자색", "색 빼기"],
		] as const) {
			const remove = (await openFirst(body, name)).getByRole("button", { name: button });
			const props = received;
			let answer: boolean | null = null;
			const move = () => {
				editor.off("transaction", move);
				editor.commands.setTextSelection(SECOND);
				if (name === "글자색") answer = props?.apply({ color: "yellow" }) ?? null;
			};
			editor.on("transaction", move);
			remove.click();
			const marksAt = (pos: number) => editor.state.doc.nodeAt(pos)?.marks.length;
			rows.push([name, marksAt(FIRST.from), marksAt(SECOND.from), answer]);
			await noWindow();
			editor.commands.setContent(before);
		}
		expect(rows).toEqual([
			["tooltip", 2, 3, null],
			["fields", 2, 3, null],
			["글자색", 2, 3, false],
		]);
	},
};

export const RegressionStaleSubmit: Story = {
	name: "회귀: 속성 창을 연 채 고른 자리가 바뀐 바로 그 차례에 폼을 내도, 새로 고른 글자와 처음 고른 글자 모두 그대로다",
	render: twins.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		const editor = editorOf(body);
		const before = JSON.stringify(editor.getJSON());
		const rows: unknown[] = [];
		for (const name of ["tooltip", "fields"]) {
			const form = (await openFirst(body, name)).getByRole<HTMLFormElement>("form", { name });
			if (name === "tooltip") await userEvent.type(within(form).getByRole("textbox"), " 더");
			else {
				await userEvent.click(within(form).getByRole("combobox", { name: "color" }));
				await userEvent.click(await screen.findByRole("option", { name: "yellow" }));
				await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
			}
			editor.commands.setTextSelection(SECOND);
			form.requestSubmit();
			rows.push([name, JSON.stringify(editor.getJSON()) === before]);
			await noWindow();
			editor.commands.setContent(JSON.parse(before));
		}
		expect(rows).toEqual([
			["tooltip", true],
			["fields", true],
		]);
	},
};

const disabledOnly = bodyScene([line("p-1", "부를 글")], [], {
	site: {
		marks,
		components,
		editorMarks: {
			mention: {
				label: "언급",
				Editor: () => (
					<button type="button" disabled>
						불러오는 중
					</button>
				),
			},
		} as EditorMarkConfigs,
	},
});

export const RegressionDisabledFocus: Story = {
	name: "회귀: 속성 창에 쓸 수 없는 단추만 있으면 창이 초점을 받고, Escape로 막대로 돌아온다",
	render: disabledOnly.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		selectTextInEditor(canvasElement, "부를");
		await press("언급");
		const dialog = await screen.findByRole("dialog", { name: "언급" });
		await waitFor(() => expect(dialog).toHaveFocus());
		pressEscape();
		await focusReturns(body);
		expect(formatBar()).not.toBeNull();
	},
};

const edge = bodyScene(
	[line("p-0", "앞 문단"), line("p-1", `${"글 칸 끝까지 이어지는 문장이에요. ".repeat(6)}끝말`)],
	[],
	{
		site: { marks: [{ ...marks[2], type: "fields" }, ...FILLERS], components },
	},
);

export const RegressionFirstFrame: Story = {
	name: "회귀: 막대와 속성 창이 서로 바뀐 첫 프레임부터 제 크기로 잰 자리에 서서, 고른 글자를 덮거나 다음 프레임에 옮겨 가지 않는다",
	globals: { viewport: { value: "narrow" } },
	parameters: { viewport: { options: { narrow: { name: "900×800", styles: { width: "900px", height: "800px" } } } } },
	render: edge.render,
	play: async ({ canvasElement }) => {
		await findBody(canvasElement);
		selectTextInEditor(canvasElement, "끝말");
		await screen.findByRole("button", { name: "fields" });
		for (let count = 0; count < 5; count += 1) await nextFrame();
		const word = window.getSelection()?.getRangeAt(0).getBoundingClientRect();
		const placeOf = (element: HTMLElement | null) => {
			if (!element) throw new Error("바뀐 것이 아직 그려지지 않았다");
			const { left, top, bottom } = element.getBoundingClientRect();
			return [left, top, bottom].map(Math.round);
		};
		/** `swap`으로 바꾼 뒤 첫 프레임과, 자리가 다 잡힌 뒤의 자리. */
		const places = async (swap: () => void, find: () => HTMLElement | null) => {
			// 프레임 밖에서 바꾸고 다음 프레임이 시작될 때, 그리기 직전의 크기 알림(`ResizeObserver`)이 자리를 고치기 전에 잰다.
			await new Promise((resolve) => setTimeout(resolve, 0));
			swap();
			const first = await new Promise<number[]>((resolve) => requestAnimationFrame(() => resolve(placeOf(find()))));
			for (let count = 0; count < 5; count += 1) await nextFrame();
			return { first, settled: placeOf(find()) };
		};
		const card = await places(
			() => screen.getByRole("button", { name: "fields" }).click(),
			() => screen.queryByRole("dialog", { name: "fields" }),
		);
		expect(card.first).toEqual(card.settled);
		expect(card.first[2]).toBeLessThanOrEqual(Math.round(word?.top ?? 0));
		const bar = await places(pressEscape, formatBar);
		expect(bar.first).toEqual(bar.settled);
	},
};

const PEOPLE = { type: "people", target: { id: "monti" } };
const plainCards = bodyScene(
	[
		{ id: "p-1", type: "paragraph", content: [text("켜기만", [{ type: "highlight" }]), text(" 하는 글")] },
		{ id: "p-2", type: "paragraph", content: [text("부른 이름", [PEOPLE]), text(" 뒤")] },
	],
	[],
	{
		site: {
			marks: [...marks, { type: "people", attrs: z.object({ target: z.object({ id: z.string() }) }) }],
			components: { ...components, people: drawnAs("people") } as RenderComponents,
			editorMarks: { highlight: { label: "형광펜", Editor: Swatches }, people: { label: "사람" } } as EditorMarkConfigs,
		},
	},
);

export const RegressionCardWithoutEdit: Story = {
	name: "회귀: 속성 정의가 없는 마크는 Editor가 있어도 카드가 뜨지 않고, 속성은 있지만 고칠 칸이 없는 마크의 카드에는 속성과 제거만 있다",
	render: plainCards.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await putCaret(await findDrawn(body, "people", "부른 이름"));
		const card = await findCard("사람");
		expect([
			card.textContent,
			within(card)
				.getAllByRole("button")
				.map((each) => each.getAttribute("aria-label")),
		]).toEqual(['사람target: {"id":"monti"}', ["제거"]]);

		await putCaret(await findDrawn(body, "highlight", "켜기만"));
		await noCard("사람");
		await new Promise((resolve) => setTimeout(resolve, 100));
		expect(screen.queryByRole("toolbar", { name: "형광펜" })).toBeNull();

		await putCaret(await findDrawn(body, "people", "부른 이름"));
		await findCard("사람");
		await press("제거");
		await focusReturns(body);
		await noCard("사람");
		await waitFor(() => expect(body.querySelector('[data-mark="people"]')).toBeNull());
		await press("되돌리기");
		expect(attrsOf(await findDrawn(body, "people", "부른 이름"))).toEqual({ target: { id: "monti" } });
	},
};

const toggles = bodyScene([line("p-1", "켜고 끌 글")], [], {
	site: {
		marks: [{ type: "highlight" }, ...FILLERS, { type: "marker" }],
		components,
		editorMarks: {
			highlight: { label: "형광펜", Editor: Swatches },
			marker: { label: "굵은 펜", Editor: Swatches },
		} as EditorMarkConfigs,
	},
});

export const RegressionToggleWithEditor: Story = {
	name: "회귀: 속성 정의가 없는 마크는 Editor를 등록했어도 서식 막대와 `더 보기`에서 누르는 즉시 켜지고 꺼진다",
	render: toggles.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		const marksNow = async () => (await saveBody(canvasElement, toggles))[0]?.content?.[0];
		received = null;
		selectTextInEditor(canvasElement, "켜고");
		await press("형광펜");
		await findDrawn(body, "highlight", "켜고");
		await press("더 보기");
		await findWindow("더 보기");
		await press("굵은 펜");
		await focusReturns(body);
		await noWindow();
		expect(received).toBeNull();
		expect(await marksNow()).toEqual(text("켜고", [{ type: "highlight" }, { type: "marker" }]));

		selectTextInEditor(canvasElement, "켜고");
		await userEvent.click(await screen.findByRole("button", { name: "형광펜", pressed: true }));
		await waitFor(() => expect(body.querySelector('[data-mark="highlight"]')).toBeNull());
		expect([screen.queryByRole("dialog"), received]).toEqual([null, null]);
	},
};

/** 정의가 바뀌기 전에 저장해 필수 `id`가 빠진 마크. */
const OLD_MENTION = { type: "mention", target: {}, extra: "keep" };
const Mention = ({ attrs, apply }: EditorMarkEditorProps<{ target: { id: string } }>) => (
	<button type="button" onClick={() => apply({ target: { id: "monti" } })}>
		{attrs.target ? `지금 ${attrs.target.id.trim()}` : "아직 없음"}
	</button>
);
const oldMention = bodyScene(
	[{ id: "p-1", type: "paragraph", content: [text("부른", [OLD_MENTION]), text(" 이름")] }],
	[],
	{ site: { marks, components, editorMarks: { mention: { label: "언급", Editor: Mention } } as EditorMarkConfigs } },
);

export const RegressionOldAttrs: Story = {
	name: "회귀: 저장된 속성이 정의에 맞지 않으면 Editor는 그 속성을 없는 것으로 받아 그대로 열리고, 고치면 스키마에 없는 속성은 남는다",
	render: oldMention.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await putCaret(await findDrawn(body, "mention", "부른"));
		await findCard("언급");
		await press("수정");
		await userEvent.click(await screen.findByRole("button", { name: "아직 없음" }));
		await screen.findByRole("button", { name: "지금 monti" });
		expect(attrsOf(drawn(body, "mention", "부른"))).toEqual({ target: { id: "monti" }, extra: "keep" });
		pressEscape();
		await focusReturns(body);

		await press("되돌리기");
		await waitFor(() => expect(attrsOf(drawn(body, "mention", "부른"))).toEqual({ target: {}, extra: "keep" }));
		await focusReturns(body);
		selectTextInEditor(canvasElement, "부른");
		await press("언급");
		expect((await findWindow("언급")).textContent).toBe("아직 없음");
	},
};
