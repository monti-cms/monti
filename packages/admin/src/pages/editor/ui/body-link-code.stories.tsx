import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen, spyOn, userEvent, waitFor, within } from "storybook/test";
import type { Block } from "../../../data/types.ts";
import { ENTRY_ID, mediaFile } from "./story-fixtures.ts";
import {
	bodyScene,
	EditorHarness,
	editorScene,
	findBody,
	line,
	press,
	putCaret,
	saveBody,
	selectTextInEditor,
	text,
} from "./story-harness.tsx";

// 서식 막대 · 링크 · 코드 블록 · 이어쓰기(docs/acceptance/admin/pages/editor/interaction.md).

const meta: Meta<typeof EditorHarness> = {
	title: "Pages/Editor/LinkCode",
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
		await press("링크");
		const input = await screen.findByRole("textbox", { name: "링크" });
		const bar = within(screen.getByRole("toolbar", { name: "글자 서식", hidden: true }));
		// ADM-INT-10.1
		expect([
			bar.getByRole("button", { name: "굵게", hidden: true }).checkVisibility(),
			bar.queryByRole("combobox", { hidden: true }),
			bar.queryByRole("button", { name: /문단|제목|전환/, hidden: true }),
		]).toEqual([true, null, null]);
		await userEvent.type(input, "example.dev/guide{Enter}");
		await waitFor(() => {
			if (screen.queryByRole("textbox", { name: "링크" })) throw new Error("팝오버가 아직 열려 있다");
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
		await within(body).findByAltText("강가");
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
