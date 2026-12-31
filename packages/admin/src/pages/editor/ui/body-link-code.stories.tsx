import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fireEvent, screen, spyOn, userEvent, waitFor, within } from "storybook/test";
import type { Block } from "../../../data/types.ts";
import { ENTRY_ID, mediaFile } from "./story-fixtures.ts";
import {
	bodyScene,
	EditorHarness,
	editorOf,
	editorScene,
	findBody,
	line,
	press,
	pressEscape,
	putCaret,
	saveBody,
	selectTextInEditor,
	text,
} from "./story-harness.tsx";

// 서식 막대 · 링크 · 코드 블록 · 이어쓰기(docs/acceptance/admin/pages/editor/interaction.md).

const meta: Meta<typeof EditorHarness> = {
	title: "Tests/Editor/Link & Code",
	component: EditorHarness,
	parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj<typeof EditorHarness>;

const link = (href: string) => ({ type: "link" as const, href });
const linked = (): Block => ({
	...line("p-1", ""),
	content: [text("참고", [link("https://old.example")]), text(" 글")],
});

/** 복사한 글을 적어 두는 가짜 클립보드. */
function watchClipboard() {
	const copied: string[] = [];
	spyOn(navigator.clipboard, "writeText").mockImplementation(async (value) => {
		copied.push(value);
	});
	return copied;
}

const findCard = () => screen.findByRole("toolbar", { name: "링크" });
const controlsIn = (card: HTMLElement) =>
	[...card.querySelectorAll("a, button")].map((control) => control.getAttribute("aria-label"));

const linking = bodyScene([line("p-1", "문서 보기 안내")]);

export const ApplyLinks: Story = {
	name: "ADM-INT-10 서식 막대 링크 팝오버와 선택 텍스트 URL 붙여넣기로 링크를 적용한다",
	render: linking.render,
	play: async ({ canvasElement }) => {
		await findBody(canvasElement);
		selectTextInEditor(canvasElement, "문서");
		const bar = within(await screen.findByRole("toolbar", { name: "글자 서식" }));
		// ADM-INT-10.1
		expect([
			bar.getByRole("button", { name: "굵게" }).checkVisibility(),
			bar.queryByRole("combobox", { hidden: true }),
			bar.queryByRole("button", { name: /문단|제목|전환/, hidden: true }),
		]).toEqual([true, null, null]);
		await press("링크");
		const input = await within(await screen.findByRole("dialog", { name: "링크" })).findByRole("textbox", {
			name: "링크",
		});
		// ADM-INT-10.1
		expect([input.checkVisibility(), screen.queryByRole("toolbar", { name: "글자 서식", hidden: true })]).toEqual([
			true,
			null,
		]);
		await userEvent.type(input, "example.dev/guide{Enter}");
		await waitFor(() => {
			if (screen.queryByRole("textbox", { name: "링크" })) throw new Error("링크 입력 창이 아직 열려 있다");
		});

		selectTextInEditor(canvasElement, "안내");
		await waitFor(() => {
			if (screen.getByRole("button", { name: "링크" }).ariaPressed !== "false") throw new Error("아직 앞 선택이다");
		});
		await userEvent.paste("https://monti.dev");
		// ADM-INT-10.2
		expect((await saveBody(canvasElement, linking))[0]?.content).toEqual([
			text("문서", [link("https://example.dev/guide")]),
			text(" 보기 "),
			text("안내", [link("https://monti.dev")]),
		]);
	},
};

const editing = bodyScene([linked()]);

export const EditLinkFromCard: Story = {
	name: "ADM-INT-11 본문 링크에 커서를 두면 링크 카드가 열려 주소를 수정하거나 복사·열기할 수 있다",
	render: editing.render,
	play: async ({ canvasElement }) => {
		const copied = watchClipboard();
		const body = await findBody(canvasElement);
		await putCaret(within(body).getByText("참고"));
		const card = await findCard();
		const opens = within(card).getByRole("link", { name: "새 탭에서 열기" });
		const shown = [within(card).queryByText("https://old.example") !== null, controlsIn(card)];
		await press("주소 복사");
		await screen.findByRole("button", { name: "주소를 복사했어요" });
		// ADM-INT-11.1
		expect([...shown, opens.getAttribute("href"), copied]).toEqual([
			true,
			["새 탭에서 열기", "주소 복사", "링크 수정", "링크 빼기"],
			"https://old.example",
			["https://old.example"],
		]);
		await press("링크 수정");
		const input = await screen.findByRole("textbox", { name: "링크" });
		await userEvent.clear(input);
		await userEvent.type(input, "https://new.example{Enter}");
		// ADM-INT-11.2
		expect((await saveBody(canvasElement, editing))[0]?.content).toEqual([
			text("참고", [link("https://new.example")]),
			text(" 글"),
		]);
	},
};

const unlinking = bodyScene([linked()]);

export const UnlinkFromCard: Story = {
	name: "ADM-INT-12 링크 카드에서 링크 빼기를 누르면 글자는 남기고 링크 마크만 제거한다",
	render: unlinking.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await putCaret(within(body).getByText("참고"));
		await press("링크 빼기");
		// ADM-INT-12.1
		expect((await saveBody(canvasElement, unlinking))[0]?.content).toEqual([text("참고 글")]);
	},
};

const titled = (href: string) => ({ ...link(href), title: "안내", target: "_blank" });
const highlight = { type: "highlight", color: "yellow" };
const extra = bodyScene([
	{ ...line("p-1", ""), content: [text("참고", [titled("https://old.example")]), text(" 글")] },
	{ ...line("p-2", ""), content: [text("출처", [highlight, titled("https://gone.example")])] },
	{ ...line("p-3", ""), content: [text("자료", [titled("https://bar.example")])] },
]);

export const LinksWithExtras: Story = {
	name: "회귀: 추가 속성이 있는 링크도 카드와 서식 막대에서 고치고 뺀다",
	render: extra.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await putCaret(within(body).getByText("참고"));
		await press("링크 수정");
		const input = await screen.findByRole("textbox", { name: "링크" });
		expect((input as HTMLInputElement).value).toBe("https://old.example");
		await userEvent.clear(input);
		await userEvent.type(input, "https://new.example{Enter}");
		await putCaret(within(body).getByText("출처"));
		await waitFor(() => expect(screen.getByText("https://gone.example")).toBeTruthy());
		await press("링크 빼기");
		selectTextInEditor(canvasElement, "자료");
		const pressed = (await screen.findByRole("button", { name: "링크" })).ariaPressed;
		await press("링크 빼기");
		const blocks = await saveBody(canvasElement, extra);
		expect([pressed, ...blocks.map((block) => block.content)]).toEqual([
			"true",
			[text("참고", [titled("https://new.example")]), text(" 글")],
			[text("출처", [highlight])],
			[text("자료")],
		]);
	},
};

const beside = bodyScene([
	{
		...line("p-1", ""),
		content: [
			text("글 칸의 오른쪽 끝에 링크가 오도록 길게 쓴 문장이에요. "),
			text("참고", [link("https://old.example")]),
		],
	},
]);

export const CardUnderSettings: Story = {
	name: "회귀: 좁은 창에서 글 설정이 링크 카드를 덮는다",
	globals: { viewport: { value: "narrow" } },
	parameters: { viewport: { options: { narrow: { name: "900×800", styles: { width: "900px", height: "800px" } } } } },
	render: beside.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await putCaret(within(body).getByText("참고"));
		const card = await findCard();
		// 누름은 카드를 닫으므로, 카드를 띄운 채 설정을 연다.
		screen.getByRole("button", { name: "글 설정" }).click();
		const panel = await screen.findByRole("region", { name: "글 설정" });
		const { right, top, height } = card.getBoundingClientRect();
		const { left } = panel.getBoundingClientRect();
		const onTop = document.elementFromPoint(right - 4, top + height / 2);
		expect([window.innerWidth, left < right - 4, panel.contains(onTop)]).toEqual([900, true, true]);
	},
};

const stressed = bodyScene([
	{ ...line("p-1", ""), content: [text("강조", [{ type: "bold" }, link("https://old.example")]), text(" 글")] },
]);

export const ClearFormatting: Story = {
	name: "ADM-INT-13 서식 막대의 서식 지우기로 글자 서식을 한 번에 제거하되 링크는 유지한다",
	render: stressed.render,
	play: async ({ canvasElement }) => {
		await findBody(canvasElement);
		selectTextInEditor(canvasElement, "강조");
		await press("서식 지우기");
		// ADM-INT-13.1
		expect((await saveBody(canvasElement, stressed))[0]?.content).toEqual([
			text("강조", [link("https://old.example")]),
			text(" 글"),
		]);
	},
};

const code: Block = { id: "c-1", type: "codeBlock", content: [text("const a = 1;")] };
const coding = bodyScene([code]);

export const CodeToolbar: Story = {
	name: "ADM-INT-14 코드 블록 도구 막대에서 언어를 바꾸고 코드를 복사한다",
	render: coding.render,
	play: async ({ canvasElement }) => {
		const copied = watchClipboard();
		const body = await findBody(canvasElement);
		await putCaret(body.querySelector("pre code"));
		await press("복사");
		await screen.findByRole("button", { name: "복사했어요" });
		// ADM-INT-14.1
		expect(copied).toEqual(["const a = 1;"]);
		await userEvent.type(screen.getByRole("textbox", { name: "언어" }), "ts");
		// ADM-INT-14.2
		expect(await saveBody(canvasElement, coding)).toEqual([{ ...code, attrs: { language: "ts" } }]);
	},
};

const lettered = bodyScene([{ ...code, attrs: { language: "ts" } }]);

/** 글자가 시작하는 가로 자리. */
function textLeft(element: Element): number {
	if (element instanceof HTMLInputElement) {
		const style = getComputedStyle(element);
		const inset = Number.parseFloat(style.borderLeftWidth) + Number.parseFloat(style.paddingLeft);
		return element.getBoundingClientRect().left + inset;
	}
	const range = document.createRange();
	range.selectNodeContents(element);
	return range.getBoundingClientRect().left;
}

export const LanguageOverCode: Story = {
	name: "회귀: 코드 블록의 언어 글자가 코드와 같은 왼쪽 줄에서 시작한다",
	render: lettered.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		const language = await screen.findByRole("textbox", { name: "언어" });
		expect(textLeft(language)).toBe(textLeft(body.querySelector("pre code") as Element));
		await userEvent.type(language, "x");
		await press("되돌리기");
		await waitFor(() => {
			expect((language as HTMLInputElement).value).toBe("ts");
		});
	},
};

const ending = bodyScene(
	[
		{ ...line("p-1", ""), content: [text("본문"), { type: "footnoteRef", id: "fn-1" }] },
		{ id: "i-1", type: "image", attrs: { mediaId: "shot-1", alt: "강가" } },
		line("fn-1", "출처", "footnote"),
	],
	[mediaFile("shot-1", "shot-1.png", "image/png")],
);

export const WriteBelowLast: Story = {
	name: "ADM-INT-15 문서 끝 비텍스트 블록 아래 빈 공간을 누르면 각주 앞에 새 문단이 생겨 이어 쓸 수 있다",
	render: ending.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		// 그림이 다 실려 제 높이를 가진 뒤에 자리를 잰다.
		await (await within(body).findByAltText<HTMLImageElement>("강가")).decode();
		const { left, bottom } = (body.querySelector("[data-monti-image]") as HTMLElement).getBoundingClientRect();
		await userEvent.pointer({
			target: body,
			coords: { clientX: left + 40, clientY: bottom + 8 },
			keys: "[MouseLeft]",
		});
		await userEvent.keyboard("이어 쓰는 문장");
		const blocks = await saveBody(canvasElement, ending);
		// ADM-INT-15.1
		expect(blocks.map(({ type, content }) => [type, type === "paragraph" ? content?.[0] : null])).toEqual([
			["paragraph", text("본문")],
			["image", null],
			["paragraph", text("이어 쓰는 문장")],
			["footnote", null],
		]);
	},
};

const published = editorScene((fixtures) => {
	const snapshot = fixtures.publishedSnapshots[ENTRY_ID];
	if (snapshot) snapshot.body = { blocks: [linked(), { ...code, attrs: { language: "ts" } }] };
});

export const ReadOnlyTools: Story = {
	name: "ADM-INT-19 발행본 읽기 전용 보기에서는 쓰기 컨트롤을 숨기되 링크 열기·복사와 코드 복사는 유지한다",
	render: published.render,
	play: async ({ canvasElement }) => {
		const copied = watchClipboard();
		await press("발행 및 글 작업");
		await userEvent.click(await screen.findByRole("menuitem", { name: "발행본 보기" }));
		const anchor = await within(canvasElement).findByText("참고");
		await userEvent.hover(anchor);
		await userEvent.click(anchor);
		const card = await findCard();
		// ADM-INT-19.1
		expect([
			screen.queryByRole("button", { name: /^되돌리기$|다시 실행|블록 추가|메뉴$|링크 수정|링크 빼기/ }),
			screen.queryByRole("textbox", { name: "언어" }),
			screen.queryByRole("combobox", { name: "언어" }),
		]).toEqual([null, null, null]);
		const opens = within(card).getByRole("link", { name: "새 탭에서 열기" }).getAttribute("href");
		await press("주소 복사");
		await press("복사");
		await screen.findByRole("button", { name: "복사했어요" });
		// ADM-INT-19.2
		expect([opens, copied]).toEqual(["https://old.example", ["https://old.example", "const a = 1;"]]);
	},
};

const twoFrames = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
const formatBar = () => screen.queryByRole("toolbar", { name: "글자 서식" });
const linkInput = () => screen.queryByRole("textbox", { name: "링크" });
const linkCard = () => screen.queryByRole("toolbar", { name: "링크" });

const escaping = bodyScene([line("p-1", "문서 보기 안내")]);

export const EscapeClosesLinkEditOnly: Story = {
	name: "회귀: 막대가 바뀐 링크 입력 창에서 Escape를 누르면 입력 창만 닫혀 막대로 돌아오고 초점은 본문에 있으며, 다시 누르면 막대가 닫힌다",
	render: escaping.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		selectTextInEditor(canvasElement, "문서");
		await press("링크");
		await waitFor(() => expect(linkInput()).toHaveFocus());
		const replaced = formatBar() === null;
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(linkInput()).toBeNull());
		await twoFrames();
		const closed = [replaced, formatBar() !== null, document.activeElement === body];

		await press("링크");
		await userEvent.type(await screen.findByRole("textbox", { name: "링크" }), "example.dev{Enter}");
		await waitFor(() => expect(linkInput()).toBeNull());
		await twoFrames();
		expect([...closed, formatBar() !== null, document.activeElement === body]).toEqual(Array(5).fill(true));
		pressEscape();
		await waitFor(() => expect(formatBar()).toBeNull());
	},
};

export const EscapeClosesBarForGood: Story = {
	name: "회귀: 막대가 뜬 본문에서 Escape를 누르면 막대가 닫히고, 같은 선택으로 초점이 돌아와도 다시 뜨지 않는다",
	render: escaping.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		selectTextInEditor(canvasElement, "문서");
		await screen.findByRole("toolbar", { name: "글자 서식" });
		pressEscape();
		await waitFor(() => expect(formatBar()).toBeNull());
		const focused = document.activeElement === body;
		body.blur();
		body.focus();
		document.dispatchEvent(new Event("selectionchange"));
		await twoFrames();
		expect([focused, window.getSelection()?.toString(), formatBar()]).toEqual([true, "문서", null]);
	},
};

const dragging = bodyScene([line("p-1", "문서 보기 안내"), line("p-2", "둘째")]);

export const EscapeCancelsDragOnly: Story = {
	name: "회귀: 막대가 뜬 채 블록을 끌다가 Escape를 누르면 끌기만 취소되고, 다시 누르면 막대가 닫힌다",
	render: dragging.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		selectTextInEditor(canvasElement, "문서");
		await userEvent.hover(within(body).getByText("문서 보기 안내"));
		const grip = await screen.findByRole("button", { name: "옮기기 · 메뉴" });
		await screen.findByRole("toolbar", { name: "글자 서식" });
		const { left, top } = grip.getBoundingClientRect();
		const { bottom } = within(body).getByText("둘째").getBoundingClientRect();
		const at = { bubbles: true, button: 0, pointerId: 1, isPrimary: true, clientX: left + 4 };
		const held = () => canvasElement.querySelector('[data-slot="drop-line"]') !== null;
		fireEvent.pointerDown(grip, { ...at, clientY: top + 4 });
		fireEvent.pointerMove(window, { ...at, clientY: bottom - 2 });
		await waitFor(() => expect(held()).toBe(true));
		body.focus();
		pressEscape();
		await waitFor(() => expect(held()).toBe(false));
		fireEvent.pointerUp(window, { ...at, clientY: bottom - 2 });
		const kept = [formatBar() !== null, [...body.querySelectorAll("p")].map((each) => each.textContent)];
		pressEscape();
		await waitFor(() => expect(formatBar()).toBeNull());
		expect(kept).toEqual([true, ["문서 보기 안내", "둘째"]]);
	},
};

const carding = bodyScene([linked()]);

export const EscapeStepsOutOfCardEdit: Story = {
	name: "회귀: 링크 카드의 링크 수정에서 Escape를 누르면 카드로 돌아가고, 다시 누르면 카드가 닫힌다",
	render: carding.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await putCaret(within(body).getByText("참고"));
		await press("링크 수정");
		await screen.findByRole("textbox", { name: "링크" });
		pressEscape();
		await waitFor(() => expect(linkCard()).not.toBeNull());
		await waitFor(() => expect([linkInput(), document.activeElement === body]).toEqual([null, true]));
		pressEscape();
		await waitFor(() => expect(linkCard()).toBeNull());
		expect(document.activeElement === body).toBe(true);
	},
};

const moving = bodyScene([
	{ ...line("p-1", ""), content: [text("처음"), text(" 링크", [link("https://old.example")]), text(" 다음")] },
]);

export const StaleLinkSubmit: Story = {
	name: "회귀: 링크 입력 창을 연 채 고른 자리가 바뀐 바로 그 차례에 폼을 내도, 새로 고른 글자와 처음 고른 글자 모두 그대로다",
	render: moving.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		const editor = editorOf(body);
		const before = JSON.stringify(editor.getJSON());
		const rows: unknown[] = [];
		// 막대는 `처음`을 골라, 카드는 ` 링크` 안에 커서를 두고 연다.
		for (const [button, place] of [
			["링크", { from: 1, to: 3 }],
			["링크 수정", 5],
		] as const) {
			editor.chain().setTextSelection(place).focus().run();
			await waitFor(() => expect(body).toHaveFocus());
			await press(button);
			const input = await screen.findByRole<HTMLInputElement>("textbox", { name: "링크" });
			await userEvent.clear(input);
			await userEvent.type(input, "https://new.example");
			editor.commands.setTextSelection({ from: 7, to: 9 });
			input.form?.requestSubmit();
			rows.push([button, JSON.stringify(editor.getJSON()) === before]);
			await waitFor(() => expect(linkInput()).toBeNull());
			editor.commands.setContent(JSON.parse(before));
		}
		expect(rows).toEqual([
			["링크", true],
			["링크 수정", true],
		]);
	},
};

const publishedLink = editorScene((fixtures) => {
	const snapshot = fixtures.publishedSnapshots[ENTRY_ID];
	if (snapshot) snapshot.body = { blocks: [linked()] };
});

export const EscapeClosesReadOnlyCard: Story = {
	name: "회귀: 발행본 보기에서 링크를 눌러 연 카드가 Escape로 닫힌다",
	render: publishedLink.render,
	play: async ({ canvasElement }) => {
		await press("발행 및 글 작업");
		await userEvent.click(await screen.findByRole("menuitem", { name: "발행본 보기" }));
		const anchor = await within(canvasElement).findByText("참고");
		await userEvent.hover(anchor);
		await userEvent.click(anchor);
		await findCard();
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(linkCard()).toBeNull());
	},
};
