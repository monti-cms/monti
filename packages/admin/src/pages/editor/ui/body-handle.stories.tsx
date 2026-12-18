import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen, userEvent, waitFor, within } from "storybook/test";
import type { Block } from "../../../data/types.ts";
import { mediaFile } from "./story-fixtures.ts";
import {
	bodyScene,
	chooseInMenu,
	EditorHarness,
	EMPTY_PARAGRAPH,
	findBody,
	line,
	menuClosed,
	openBlockMenu,
	press,
	putCaret,
	saveBody,
	text,
} from "./story-harness.tsx";

// 블록 손잡이 · 전환 · 이동 · 되돌리기(docs/acceptance/admin/pages/editor/interaction.md).

const meta: Meta<typeof EditorHarness> = {
	title: "Pages/Editor/Handle",
	component: EditorHarness,
	parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj<typeof EditorHarness>;

/** 블록의 종류와 글. */
const briefly = (blocks: readonly Block[]) =>
	blocks.map(({ type, content }) => [type, content?.map((inline) => ("text" in inline ? inline.text : "")).join("")]);

const linesOf = (body: HTMLElement) => [...body.querySelectorAll("p")].map((each) => each.textContent);

const adding = bodyScene([line("p-1", "기존 글"), { ...EMPTY_PARAGRAPH, id: "p-2" }]);

export const AddFromHandle: Story = {
	name: "ADM-INT-1 블록 왼쪽 여백의 더하기 핸들을 누르면 문단 상태에 맞게 슬래시 메뉴를 연다",
	render: adding.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await userEvent.hover(within(body).getByText("기존 글"));
		await press("아래에 블록 추가");
		const groups = within(await screen.findByRole("listbox", { name: "블록 넣기" }))
			.getAllByRole("group")
			.map((group) => group.firstElementChild?.textContent);
		// ADM-INT-1.1
		expect([linesOf(body), groups]).toEqual([
			["기존 글", "", ""],
			["기본", "미디어", "고급"],
		]);
		await userEvent.keyboard("{Escape}");

		await userEvent.hover(body.querySelectorAll("p")[2] as HTMLElement);
		await press("아래에 블록 추가");
		await screen.findByRole("listbox", { name: "블록 넣기" });
		await userEvent.keyboard("{Escape}");
		await waitFor(() => {
			// ADM-INT-1.2
			expect([screen.queryByRole("listbox"), linesOf(body)]).toEqual([null, ["기존 글", "", ""]]);
		});
	},
};

const turning = bodyScene([line("p-1", "첫째"), line("p-2", "둘째")]);

export const TurnAndMove: Story = {
	name: "ADM-INT-2 블록 핸들 메뉴에서 다른 블록으로 전환하고 위아래로 이동한다",
	render: turning.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		const items = await openBlockMenu(within(body).getByText("첫째"));
		// ADM-INT-2.1
		expect(items).toEqual(["전환", "정렬", "아래로", "복제", "지우기"]);
		await userEvent.click(screen.getByRole("menuitem", { name: "전환" }));
		await userEvent.click(await screen.findByRole("menuitemradio", { name: "제목 2" }));
		await menuClosed();
		await openBlockMenu(await within(body).findByRole("heading", { level: 2, name: "첫째" }));
		await chooseInMenu("아래로");
		// ADM-INT-2.2
		expect(await saveBody(canvasElement, turning)).toEqual([
			line("p-2", "둘째"),
			line("p-1", "첫째", "heading", { level: 2 }),
		]);
	},
};

const copying = bodyScene([line("p-1", "원본")]);

export const DuplicateBlock: Story = {
	name: "ADM-INT-3 블록 핸들 메뉴에서 블록을 복제해 새 id로 저장한다",
	render: copying.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await openBlockMenu(within(body).getByText("원본"));
		await chooseInMenu("복제");
		const blocks = await saveBody(canvasElement, copying);
		// ADM-INT-3.1
		expect([briefly(blocks), new Set(blocks.map((block) => block.id)).size]).toEqual([
			[
				["paragraph", "원본"],
				["paragraph", "원본"],
			],
			2,
		]);
	},
};

const removing = bodyScene([line("p-1", "첫째"), line("p-2", "둘째")]);

export const RemoveAndUndo: Story = {
	name: "ADM-INT-4 블록 핸들 메뉴에서 블록을 지우고 상단바 되돌리기와 다시 실행 버튼으로 복구한다",
	render: removing.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		const locked = (name: string) => screen.getByRole("button", { name }).matches(":disabled");
		await openBlockMenu(within(body).getByText("둘째"));
		await chooseInMenu("지우기");
		await waitFor(() => {
			// ADM-INT-4.1
			expect([linesOf(body), locked("되돌리기")]).toEqual([["첫째"], false]);
		});
		await press("되돌리기");
		await waitFor(() => {
			// ADM-INT-4.2
			expect([linesOf(body), locked("다시 실행")]).toEqual([["첫째", "둘째"], false]);
		});
		await press("다시 실행");
		// ADM-INT-4.3
		expect(await saveBody(canvasElement, removing)).toEqual([line("p-1", "첫째")]);
	},
};

const item = (value: string): Block => ({ id: `li-${value}`, type: "listItem", children: [line(`p-${value}`, value)] });
const listing = bodyScene([{ id: "l-1", type: "bulletList", children: ["하나", "둘", "셋"].map(item) }]);

export const MoveListItem: Story = {
	name: "ADM-INT-5 목록 항목마다 개별 핸들이 붙어 선택한 항목만 이동한다",
	render: listing.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await openBlockMenu(within(body).getByText("셋"));
		await chooseInMenu("위로");
		// ADM-INT-5.1
		expect(await saveBody(canvasElement, listing)).toEqual([
			{ id: "l-1", type: "bulletList", children: ["하나", "셋", "둘"].map(item) },
		]);
	},
};

const aligning = bodyScene([
	line("p-1", "본문"),
	line("h-1", "소제목", "heading", { level: 2 }),
	{ id: "q-1", type: "quote", children: [line("p-2", "인용한 말")] },
]);

export const AlignText: Story = {
	name: "ADM-INT-24 문단·제목·인용 블록의 핸들 메뉴에서 왼쪽·가운데·오른쪽 정렬을 적용해 저장한다",
	render: aligning.render,
	play: async ({ canvasElement }) => {
		const body = within(await findBody(canvasElement));
		const shown: unknown[] = [];
		for (const [value, name] of [
			["본문", "가운데"],
			["소제목", "오른쪽"],
			["인용한 말", "가운데"],
		] as const) {
			await openBlockMenu(body.getByText(value));
			await userEvent.click(screen.getByRole("menuitem", { name: "정렬" }));
			const items = within((await screen.findByRole("menuitem", { name })).closest('[role="menu"]') as HTMLElement);
			shown.push(items.getAllByRole("menuitem").map((each) => [each.textContent, each.ariaCurrent]));
			await userEvent.click(items.getByRole("menuitem", { name }));
			await menuClosed();
			shown.push(getComputedStyle(body.getByText(value)).textAlign);
		}
		const choices = [
			["왼쪽", "true"],
			["가운데", null],
			["오른쪽", null],
		];
		// ADM-INT-24.1
		expect(shown).toEqual([choices, "center", choices, "right", choices, "center"]);
		// ADM-INT-24.2
		expect(await saveBody(canvasElement, aligning)).toEqual([
			line("p-1", "본문", "paragraph", { align: "center" }),
			line("h-1", "소제목", "heading", { level: 2, align: "right" }),
			{ id: "q-1", type: "quote", attrs: { align: "center" }, children: [line("p-2", "인용한 말")] },
		]);
	},
};

const centered = bodyScene([line("p-1", "본문", "paragraph", { align: "center" })]);

export const KeepAlignTurned: Story = {
	name: "회귀: 정렬한 블록을 제목이나 인용으로 전환해도 정렬이 남고 안쪽 문단에 겹쳐 남지 않는다",
	render: centered.render,
	play: async ({ canvasElement }) => {
		const body = within(await findBody(canvasElement));
		const turn = async (name: string) => {
			await openBlockMenu(body.getByText("본문"));
			await userEvent.click(screen.getByRole("menuitem", { name: "전환" }));
			await userEvent.click(await screen.findByRole("menuitemradio", { name }));
			await menuClosed();
			return (await saveBody(canvasElement, centered))[0];
		};
		expect(await turn("제목 2")).toEqual(line("p-1", "본문", "heading", { level: 2, align: "center" }));
		const quote = await turn("인용");
		expect([quote?.attrs, quote?.children?.[0]?.attrs]).toEqual([{ align: "center" }, undefined]);
		expect((await turn("문단"))?.attrs).toEqual({ align: "center" });
	},
};

/** 요소 가운데의 화면 좌표. */
const centerOf = (element: Element) => {
	const { left, top, width, height } = element.getBoundingClientRect();
	return { clientX: left + width / 2, clientY: top + height / 2 };
};

const cells = (...values: string[]) => values.map((value) => [text(value)]);
const mixed = bodyScene(
	[
		{ ...line("p-1", "첫 문단"), content: [text("첫 문단"), { type: "footnoteRef", id: "fn-1" }] },
		{ id: "i-1", type: "image", attrs: { mediaId: "shot-1", alt: "강가" } },
		{ id: "t-1", type: "table", attrs: { rows: [cells("왼쪽", "오른쪽")] } },
		line("p-2", "끝 문단"),
		line("fn-1", "출처", "footnote"),
	],
	[mediaFile("shot-1", "shot-1.png", "image/png")],
);

export const LimitedHandle: Story = {
	name: "ADM-INT-16 블록 위치와 종류에 따라 핸들 메뉴 항목과 핸들 표시를 제한한다",
	render: mixed.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		const blocks = within(body);
		const menus: string[][] = [];
		for (const [element, grip] of [
			[blocks.getByText("첫 문단")],
			[blocks.getByText("끝 문단")],
			[await blocks.findByAltText("강가")],
			[blocks.getByText("왼쪽"), "표 메뉴"],
		] as [Element, string?][]) {
			menus.push(await openBlockMenu(element, grip));
			await userEvent.keyboard("{Escape}");
			await menuClosed();
		}
		// ADM-INT-16.1
		expect(menus).toEqual([
			["전환", "정렬", "아래로", "복제", "지우기"],
			["전환", "정렬", "위로", "복제", "지우기"],
			["위로", "아래로", "복제", "지우기"],
			["머리글 행", "위로", "아래로", "복제", "지우기"],
		]);

		const handle = () => screen.queryByRole("button", { name: "아래에 블록 추가" });
		const shown: boolean[] = [];
		const [left, right] = [blocks.getByText("왼쪽"), blocks.getByText("오른쪽")];
		await userEvent.hover(left);
		shown.push((await screen.findByRole("button", { name: "아래에 블록 추가" })) !== null);
		await userEvent.pointer([
			{ target: left, coords: centerOf(left), keys: "[MouseLeft>]" },
			{ target: right, coords: centerOf(right) },
			{ target: right, keys: "[/MouseLeft]" },
		]);
		await waitFor(() => {
			if (body.querySelectorAll(".selectedCell").length !== 2) throw new Error("두 칸이 골라지지 않았다");
		});
		shown.push(handle() !== null);
		await putCaret(blocks.getByText("출처"));
		await userEvent.hover(blocks.getByText("출처"));
		await waitFor(() => {
			// ADM-INT-16.2
			expect([...shown, handle()]).toEqual([true, false, null]);
		});
	},
};

/** 블록 안쪽 자식 블록들의 id(바깥 id는 빼고). */
const innerIds = (block: Block | undefined): string[] =>
	(block?.children ?? []).flatMap((child) => [child.id, ...innerIds(child)]);

const preserved: Block = {
	id: "l-1",
	type: "bulletList",
	children: [
		{ id: "li-1", type: "listItem", children: [line("p-1", "앞")] },
		{ id: "li-2", type: "listItem", children: [{ id: "c-1", type: "codeBlock", content: [text("코드")] }] },
	],
};
const duplicatingRaw = bodyScene([preserved]);

export const DuplicateRawKeepsInnerIds: Story = {
	name: "회귀: 원형 보존 블록을 복제해 위로 옮기고 저장해도 원본 안쪽 블록 id가 그대로다",
	render: duplicatingRaw.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		const raws = () => body.querySelectorAll("[data-monti-raw-block]");
		await waitFor(() => {
			expect(raws().length).toBe(1);
		});
		await openBlockMenu(raws()[0]);
		await chooseInMenu("복제");
		await waitFor(() => {
			expect(raws().length).toBe(2);
		});
		await openBlockMenu(raws()[1]);
		await chooseInMenu("위로");
		const blocks = await saveBody(canvasElement, duplicatingRaw);
		const original = blocks.find((block) => block.id === "l-1");
		const copy = blocks.find((block) => block.id !== "l-1");
		const copied = innerIds(copy);
		expect([
			blocks.indexOf(original as Block),
			innerIds(original),
			copied.length,
			copied.filter((id) => innerIds(preserved).includes(id)),
		]).toEqual([1, innerIds(preserved), innerIds(preserved).length, []]);
	},
};
