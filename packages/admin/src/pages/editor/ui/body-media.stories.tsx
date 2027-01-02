import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fireEvent, screen, userEvent, waitFor, within } from "storybook/test";
import type { Block } from "../../../data/types.ts";
import { pointerAt, sliderValue, touch, withTouch } from "../../../fixtures/pointer-gesture.ts";
import { DRAFT_ID, mediaFile } from "./story-fixtures.ts";
import {
	bodyScene,
	caretIn,
	EditorHarness,
	EMPTY_PARAGRAPH,
	editorOf,
	editorScene,
	findBody,
	focusReturns,
	isSaved,
	line,
	pick,
	press,
	putCaret,
	saveBody,
	slash,
} from "./story-harness.tsx";
import { resizeCancellationWitness } from "./story-resize.ts";

// 본문 이미지 · 파일(docs/acceptance/admin/pages/editor/blocks.md).

const meta: Meta<typeof EditorHarness> = {
	title: "Tests/Editor/Media",
	component: EditorHarness,
	parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj<typeof EditorHarness>;

const SHOTS = [mediaFile("shot-1", "shot-1.png", "image/png"), mediaFile("shot-2", "shot-2.png", "image/png")];
const PDFS = [mediaFile("guide", "guide.pdf", "application/pdf"), mediaFile("manual", "manual.pdf", "application/pdf")];

const image = (attrs: Record<string, unknown>): Block => ({ id: "i-1", type: "image", attrs });
const file = (attrs: Record<string, unknown>): Block => ({ id: "f-1", type: "file", attrs });
const blockOf = (blocks: readonly Block[], type: string) => blocks.find((block) => block.type === type);

/** 본문에 놓인 이미지 · 파일 블록. */
const placed = (body: HTMLElement, type: "image" | "file") =>
	waitFor(() => {
		const block = body.querySelector<HTMLElement>(`[data-monti-${type}] [data-slot="block-box"]`);
		if (!block) throw new Error(`${type} 블록이 없다`);
		return block;
	});

const inserting = bodyScene([EMPTY_PARAGRAPH], SHOTS);

export const InsertImage: Story = {
	name: "ADM-BLK-5 슬래시 메뉴로 이미지를 넣고 정렬, 설정 팝오버, 캡션, 이미지 바꾸기를 적용한다",
	render: inserting.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await userEvent.click(body);
		await slash("이미지");
		await pick("shot-1.png");
		const block = await placed(body, "image");
		await waitFor(() => {
			// ADM-BLK-5.1
			expect([
				inserting.calls<{ kind?: string }>("media.list").some((input) => input.kind === "image"),
				caretIn("p")?.previousElementSibling?.contains(block),
			]).toEqual([true, true]);
		});
		await userEvent.click(block);
		await press("오른쪽 정렬");
		await press("이미지 설정");
		await userEvent.type(await screen.findByRole("textbox", { name: "대체 텍스트" }), "표지 사진");
		const decorative = screen.getByRole("switch", { name: "장식 이미지" });
		await userEvent.click(decorative);
		const hidden = screen.queryByRole("textbox", { name: "대체 텍스트" });
		await userEvent.click(decorative);
		// ADM-BLK-5.2
		expect([hidden, (await screen.findByRole<HTMLInputElement>("textbox", { name: "대체 텍스트" })).value]).toEqual([
			null,
			"표지 사진",
		]);
		await userEvent.keyboard("{Escape}");
		await press("이미지 바꾸기");
		await pick("shot-2.png");
		await userEvent.type(within(body).getByRole("textbox", { name: "이미지 설명" }), "첫 화면");
		// ADM-BLK-5.3
		expect(blockOf(await saveBody(canvasElement, inserting), "image")?.attrs).toEqual({
			mediaId: "shot-2",
			alt: "표지 사진",
			caption: "첫 화면",
			align: "right",
		});
	},
};

const resizing = bodyScene([image({ mediaId: "shot-1", alt: "강가" }), EMPTY_PARAGRAPH], SHOTS);

export const ResizeImage: Story = {
	name: "ADM-BLK-6 선택한 이미지의 모서리 크기 조절로 이미지 너비를 바꿔 저장한다",
	render: resizing.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		const picture = await within(body).findByAltText("강가");
		const before = picture.getBoundingClientRect().width;
		await userEvent.click(picture);
		const corner = await screen.findByRole("slider", { name: "오른쪽에서 크기 조절" });
		corner.focus();
		await userEvent.keyboard("{ArrowLeft}{ArrowLeft}{ArrowLeft}{ArrowLeft}{ArrowLeft}");
		await waitFor(() => {
			// ADM-BLK-6.1
			expect(picture.getBoundingClientRect().width).toBeLessThan(before);
		});
		const shown = Math.round((picture.getBoundingClientRect().width / before) * 100);
		// ADM-BLK-6.2
		expect(blockOf(await saveBody(canvasElement, resizing), "image")?.attrs?.widthPercent).toBe(shown);
	},
};

const filing = bodyScene([EMPTY_PARAGRAPH], PDFS);

export const InsertFile: Story = {
	name: "ADM-BLK-7 슬래시 메뉴로 파일 블록을 넣고 파일 설정에서 표시 이름을 고치거나 파일을 바꾼다",
	render: filing.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await userEvent.click(body);
		await slash("파일");
		await pick("guide.pdf");
		const block = await placed(body, "file");
		// ADM-BLK-7.1
		expect([block.textContent?.includes("guide.pdf"), block.textContent?.includes("2.3 MB")]).toEqual([true, true]);
		await userEvent.click(block);
		await press("파일 설정");
		await userEvent.type(await screen.findByRole("textbox", { name: "표시 이름" }), "안내서 내려받기");
		await userEvent.keyboard("{Escape}");
		await press("파일 바꾸기");
		await pick("manual.pdf");
		// ADM-BLK-7.2
		expect(blockOf(await saveBody(canvasElement, filing), "file")?.attrs).toEqual({
			mediaId: "manual",
			label: "안내서 내려받기",
		});
	},
};

const full = bodyScene(
	[
		{ id: "p-1", type: "paragraph", content: [{ type: "text", text: "남는 문단" }] },
		image({ mediaId: "shot-1", alt: "강가" }),
		file({ mediaId: "guide" }),
		{ id: "t-1", type: "table", attrs: { rows: [[[{ type: "text", text: "칸" }]]] } },
	],
	[...SHOTS, ...PDFS],
);

export const RemoveBlocks: Story = {
	name: "ADM-BLK-13 본문의 이미지·파일·표 블록을 지우기 액션으로 제거해 저장한다",
	render: full.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await userEvent.click(await within(body).findByAltText("강가"));
		await press("이미지 지우기");
		await userEvent.click(await placed(body, "file"));
		await press("파일 지우기");
		await putCaret(body.querySelector("td"));
		await press("표 메뉴");
		await userEvent.click(await screen.findByRole("menuitem", { name: "지우기" }));
		await waitFor(() => {
			// ADM-BLK-13.1
			expect(body.querySelector("[data-monti-image], [data-monti-file], table")).toBeNull();
		});
		const types = (await saveBody(canvasElement, full)).map((block) => block.type);
		// ADM-BLK-13.2
		expect(types.filter((type) => ["image", "file", "table"].includes(type))).toEqual([]);
	},
};

const captioned = bodyScene([image({ mediaId: "shot-1", alt: "강가", caption: "옛 설명" })], SHOTS);

export const UndoTypedCaption: Story = {
	name: "회귀: 이미지 설명에 이어 친 글자는 되돌리기 한 번에 함께 되돌아온다",
	render: captioned.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await placed(body, "image");
		const caption = within(body).getByRole("textbox", { name: "이미지 설명" }) as HTMLTextAreaElement;
		const becomes = (value: string) =>
			waitFor(() => {
				expect(caption.value).toBe(value);
			});
		await userEvent.type(caption, " 뒤에 덧붙임");
		await becomes("옛 설명 뒤에 덧붙임");
		await press("되돌리기");
		await becomes("옛 설명");
		expect(screen.getByRole("button", { name: "되돌리기" }).matches(":disabled")).toBe(true);
		await press("다시 실행");
		await becomes("옛 설명 뒤에 덧붙임");
		// 되돌린 뒤 다시 친 글자와, 사이에 다른 것을 고친 뒤 친 글자는 새 묶음이다.
		await focusReturns(body);
		await userEvent.type(caption, "!");
		await userEvent.click(await placed(body, "image"));
		await press("가운데 정렬");
		await focusReturns(body);
		await userEvent.type(caption, "?");
		await becomes("옛 설명 뒤에 덧붙임!?");
		await press("되돌리기");
		await becomes("옛 설명 뒤에 덧붙임!");
		await press("되돌리기");
		await press("되돌리기");
		await becomes("옛 설명 뒤에 덧붙임");
	},
};

const composed = bodyScene([image({ mediaId: "shot-1", alt: "강가" })], SHOTS);

export const ComposeCaption: Story = {
	name: "회귀: 한글을 조합하는 동안에는 이미지 설명을 본문에 넣지 않고 조합이 끝나면 한 번에 넣는다",
	render: composed.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await placed(body, "image");
		const caption = within(body).getByRole("textbox", { name: "이미지 설명" }) as HTMLTextAreaElement;
		const unchanged = () => screen.getByRole("button", { name: "되돌리기" }).matches(":disabled");
		const seen: unknown[] = [];
		await userEvent.click(caption);
		fireEvent.compositionStart(caption);
		for (const value of ["ㅎ", "하", "한"]) {
			fireEvent.input(caption, { target: { value }, isComposing: true });
			await new Promise((resolve) => setTimeout(resolve, 30));
			seen.push([caption.value, unchanged()]);
		}
		expect(seen).toEqual([
			["ㅎ", true],
			["하", true],
			["한", true],
		]);
		fireEvent.compositionEnd(caption);
		expect(blockOf(await saveBody(canvasElement, composed), "image")?.attrs?.caption).toBe("한");
	},
};

const leaving = bodyScene([image({ mediaId: "shot-1", alt: "강가" }), line("p-1", "아래 글")], SHOTS);

export const LeaveCaption: Story = {
	name: "ADM-BLK-33 이미지 캡션에서 Enter를 누르면 이미지 아래 빈 문단으로 이동한다",
	render: leaving.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await placed(body, "image");
		const caption = within(body).getByRole("textbox", { name: "이미지 설명" });
		const lines = () => [...body.querySelectorAll("p")].map((each) => each.textContent);
		/** 캡션에서 `Enter`로 나간 뒤의 문단들과, 커서가 이미지 바로 아래 문단에 있는지. */
		const leave = async () => {
			await userEvent.click(caption);
			// 한글 조합을 확정하는 Enter로는 나가지 않는다.
			fireEvent.keyDown(caption, { key: "Enter", keyCode: 229 });
			const held = document.activeElement === caption;
			await userEvent.keyboard("{Enter}");
			await waitFor(() => {
				if (document.activeElement !== body) throw new Error("초점이 본문으로 가지 않았다");
			});
			const at = caretIn("p");
			return [held, lines(), at !== null && at === body.querySelector("p")];
		};
		// ADM-BLK-33.1
		expect(await leave()).toEqual([true, ["", "아래 글"], true]);
		// ADM-BLK-33.2
		expect(await leave()).toEqual([true, ["", "아래 글"], true]);
	},
};

const many = bodyScene([EMPTY_PARAGRAPH], [...SHOTS, ...PDFS]);

export const InsertMany: Story = {
	name: "ADM-BLK-34 슬래시 /이미지와 /파일에서 미디어를 여러 개 고르면 한 번에 차례로 삽입된다",
	render: many.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		const inserted = async () =>
			(await saveBody(canvasElement, many)).map(({ type, attrs }) => [type, attrs?.mediaId ?? null]);
		await userEvent.click(body);
		await slash("이미지");
		await pick("shot-2.png", "shot-1.png");
		await placed(body, "image");
		const images = [
			["image", "shot-2"],
			["image", "shot-1"],
		];
		// ADM-BLK-34.1
		expect(await inserted()).toEqual([...images, ["paragraph", null]]);
		await userEvent.click(body.querySelector("p") as HTMLElement);
		await slash("파일");
		await pick("guide.pdf", "manual.pdf");
		await placed(body, "file");
		const withFiles = await inserted();
		await press("되돌리기");
		// ADM-BLK-34.2
		expect([withFiles, await inserted()]).toEqual([
			[...images, ["file", "guide"], ["file", "manual"], ["paragraph", null]],
			[...images, ["paragraph", null]],
		]);
	},
};

const stacked = bodyScene(
	[image({ mediaId: "shot-1", alt: "강가" }), file({ mediaId: "guide" }), EMPTY_PARAGRAPH],
	[...SHOTS, ...PDFS],
);

export const CaptionCaret: Story = {
	name: "회귀: 다른 블록을 고른 뒤 이미지 설명을 눌러도 커서와 선택이 보이고 그 이미지만 고른 모습이 된다",
	render: stacked.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await userEvent.click(await placed(body, "image"));
		await userEvent.click(await placed(body, "file"));
		await screen.findByRole("button", { name: "파일 설정" });
		const caption = within(body).getByRole("textbox", { name: "이미지 설명" });
		await userEvent.click(caption);
		await screen.findByRole("button", { name: "이미지 설정" });
		expect([
			screen.queryByRole("button", { name: "파일 설정" }),
			document.activeElement === caption,
			getComputedStyle(caption).caretColor,
			getComputedStyle(caption, "::selection").backgroundColor === "rgba(0, 0, 0, 0)",
		]).toEqual([null, true, getComputedStyle(caption).color, false]);
	},
};

const cancelled = bodyScene([EMPTY_PARAGRAPH], SHOTS);

export const CancelPicker: Story = {
	name: "ADM-BLK-17 본문 이미지 피커를 취소로 닫으면 빈 이미지 블록과 미저장 상태를 남기지 않는다",
	render: cancelled.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await userEvent.click(body);
		await slash("이미지");
		await press("취소");
		await waitFor(() => {
			if (screen.queryByRole("dialog")) throw new Error("피커가 아직 열려 있다");
		});
		// ADM-BLK-17.1
		expect([body.querySelector("[data-monti-image]"), body.textContent]).toEqual([null, ""]);
		await waitFor(() => {
			// ADM-BLK-17.2
			expect(isSaved(canvasElement)).toBe(true);
		});
	},
};

const GONE = "0000000d-0000-4000-8000-00000000dead";

const recovering = editorScene(
	(fixtures) => {
		const draft = fixtures.entries.find((entry) => entry.id === DRAFT_ID);
		if (draft) {
			draft.body = { blocks: [image({ mediaId: GONE }), file({ mediaId: GONE }), EMPTY_PARAGRAPH] };
			draft.fields = { ...draft.fields, cover: GONE };
		}
		fixtures.media = [mediaFile("recovery", "recovery.png", "image/png")];
	},
	{ id: DRAFT_ID },
);

export const RecoverMissing: Story = {
	name: "ADM-BLK-24 휴지통에 있거나 사라진 미디어를 가리키는 블록과 필드를 열면 깨지지 않고 교체할 수 있다",
	render: recovering.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await press("글 설정");
		const missing = await within(body).findByText("이미지를 찾을 수 없어요");
		await within(body).findByText("파일을 찾을 수 없어요");
		await within(canvasElement).findByText("미디어를 찾을 수 없어요");
		// ADM-BLK-24.1
		expect([body.querySelector("img"), canvasElement.textContent?.includes(GONE)]).toEqual([null, false]);
		await userEvent.click(missing);
		await press("이미지 바꾸기");
		await pick("recovery.png");
		// ADM-BLK-24.2
		expect(blockOf(await saveBody(canvasElement, recovering), "image")?.attrs?.mediaId).toBe("recovery");
	},
};

const resizeCancel = bodyScene([image({ mediaId: "shot-1", alt: "강가" }), line("p-1", "아래 글")], SHOTS);

export const CancelResizeImage: Story = {
	name: "ADM-BLK-36 이미지 크기 조절을 취소하면 원래 크기와 글이 그대로 남는다",
	render: resizeCancel.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		const picture = await within(body).findByAltText("강가");
		await userEvent.click(picture);
		const grip = await screen.findByRole("slider", { name: "오른쪽에서 크기 조절" });
		const size = () => Math.round(picture.getBoundingClientRect().width);
		const { sizes, edits } = await resizeCancellationWitness(
			canvasElement,
			body,
			grip,
			-50,
			size,
			resizeCancel,
			() => putCaret(within(body).getByText("아래 글")),
			async () => {
				await userEvent.click(picture);
				await screen.findByRole("slider", { name: "오른쪽에서 크기 조절" });
			},
		);
		// ADM-BLK-36.1
		expect(sizes.observed).toEqual(sizes.expected);
		// ADM-BLK-36.2
		expect(edits.observed).toEqual(edits.expected);
	},
};

const resizeTouch = bodyScene([image({ mediaId: "shot-1", alt: "강가" }), EMPTY_PARAGRAPH], SHOTS);

export const ResizeImageWithSecondPointer: Story = {
	name: "ADM-BLK-38 이미지 크기 조절 중 다른 포인터가 끼어도 처음 포인터만 크기를 결정한다",
	render: resizeTouch.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		const picture = await within(body).findByAltText("강가");
		await userEvent.click(picture);
		const grip = await screen.findByRole("slider", { name: "오른쪽에서 크기 조절" });
		const doc = editorOf(body).getJSON();
		const original = sliderValue(grip);
		await withTouch(async () => {
			const first = pointerAt(grip, 1);
			await touch("touchStart", [first]);
			const moved = { ...first, x: first.x - 45 };
			await touch("touchMove", [moved]);
			await waitFor(() => {
				if (sliderValue(grip) >= original) throw new Error("처음 손가락으로 너비를 줄인다");
			});
			const preview = sliderValue(grip);
			const second = pointerAt(grip, 2);
			await touch("touchStart", [moved, second]);
			const other = { ...second, x: second.x + 25 };
			await touch("touchMove", [moved, other]);
			const afterMove = [sliderValue(grip), editorOf(body).getJSON()];
			await touch("touchEnd", [other]);
			// ADM-BLK-38.1
			expect([afterMove, [sliderValue(grip), editorOf(body).getJSON()]]).toEqual([
				[preview, doc],
				[preview, doc],
			]);

			const last = { ...moved, x: moved.x - 30 };
			await touch("touchMove", [last]);
			await waitFor(() => {
				if (sliderValue(grip) >= preview) throw new Error("처음 손가락이 조절을 계속한다");
			});
			const finalWidth = sliderValue(grip);
			await touch("touchEnd", [last]);
			await waitFor(() => {
				if (grip.hasAttribute("data-dragging")) throw new Error("크기 조절이 끝날 때까지 기다린다");
			});
			const shown = sliderValue(grip);
			const saved = blockOf(await saveBody(canvasElement, resizeTouch), "image")?.attrs?.widthPercent;
			await press("되돌리기");
			// ADM-BLK-38.2
			expect([shown, saved, editorOf(body).getJSON()]).toEqual([
				finalWidth,
				Math.round((finalWidth / original) * 100),
				doc,
			]);
		});
	},
};
