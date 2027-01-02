import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen, userEvent, waitFor, within } from "storybook/test";
import type { Block } from "../../../data/types.ts";
import { pointerAt, renderedInput, touch, withTouch } from "../../../fixtures/pointer-gesture.ts";
import { mediaFile } from "./story-fixtures.ts";
import {
	bodyScene,
	chooseInMenu,
	EditorHarness,
	EMPTY_PARAGRAPH,
	findBody,
	focusReturns,
	line,
	menuClosed,
	openBlockMenu,
	press,
	pressEscape,
	putCaret,
	saveBody,
	text,
} from "./story-harness.tsx";

// 블록 손잡이 · 전환 · 이동 · 되돌리기(docs/acceptance/admin/pages/editor/interaction.md).

const meta: Meta<typeof EditorHarness> = {
	title: "Tests/Editor/Handle",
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
		await focusReturns(body);
		pressEscape();

		await userEvent.hover(body.querySelectorAll("p")[2] as HTMLElement);
		await press("아래에 블록 추가");
		await screen.findByRole("listbox", { name: "블록 넣기" });
		await focusReturns(body);
		pressEscape();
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
			const items = within(
				(await screen.findByRole("menuitemradio", { name })).closest('[role="menu"]') as HTMLElement,
			);
			shown.push(
				items.getAllByRole("menuitemradio").map((each) => [each.textContent, each.getAttribute("aria-checked")]),
			);
			await userEvent.click(items.getByRole("menuitemradio", { name }));
			await menuClosed();
			shown.push(getComputedStyle(body.getByText(value)).textAlign);
		}
		const choices = [
			["왼쪽", "true"],
			["가운데", "false"],
			["오른쪽", "false"],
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

const LONG = "여러 줄로 접히는 긴 문단입니다. ".repeat(9);
const lining = bodyScene(
	[
		line("p-1", "한 줄 문단"),
		line("p-3", LONG),
		line("h-1", "제목 줄", "heading", { level: 2 }),
		{ id: "l-1", type: "bulletList", children: [item("목록 항목")] },
		{ id: "q-1", type: "quote", children: [line("p-q", "인용한 말")] },
		line("c-1", "첫 줄\n둘째 줄\n셋째 줄", "codeBlock"),
		{ id: "i-1", type: "image", attrs: { mediaId: "shot-1", alt: "강가" } },
		{ id: "d-1", type: "divider" },
		{ id: "t-1", type: "table", attrs: { rows: [cells("한 줄 칸", "옆 칸"), cells("아래", "칸")] } },
		{ id: "t-2", type: "table", attrs: { rows: [cells(LONG, "옆 칸"), cells("아래", "칸")] } },
		line("p-9", "끝 문단"),
	],
	[mediaFile("shot-1", "shot-1.png", "image/png")],
);

/** 다음 두 프레임 동안 바뀌지 않는 값. */
async function settled(read: () => number): Promise<number> {
	const frame = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
	let was = Number.NaN;
	for (let tries = 0; tries < 20; tries += 1) {
		await frame();
		const now = read();
		if (now === was) return now;
		was = now;
	}
	return was;
}

export const HandleLinePerBlock: Story = {
	name: "회귀: 손잡이는 블록 종류마다 같은 줄에 선다",
	render: lining.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		const blocks = within(body);
		await blocks.findByAltText("강가");
		const tables = body.querySelectorAll("table");
		const targets: [string, HTMLElement, Element][] = [
			["한 줄 문단", blocks.getByText("한 줄 문단"), blocks.getByText("한 줄 문단")],
			["여러 줄 문단", body.querySelectorAll("p")[1] as HTMLElement, body.querySelectorAll("p")[1] as Element],
			["제목", blocks.getByRole("heading", { name: "제목 줄" }), blocks.getByRole("heading", { name: "제목 줄" })],
			["목록 항목", blocks.getByText("목록 항목"), blocks.getByText("목록 항목").closest("li") as Element],
			["인용", blocks.getByText("인용한 말"), blocks.getByText("인용한 말").closest("blockquote") as Element],
			["코드", body.querySelector("pre") as HTMLElement, body.querySelector("[data-monti-code]") as Element],
			[
				"이미지",
				blocks.getByAltText("강가"),
				blocks.getByAltText("강가").closest("[data-node-view-wrapper]") as Element,
			],
			["구분선", body.querySelector("hr") as HTMLElement, body.querySelector("hr") as Element],
			["표", blocks.getByText("한 줄 칸"), tables[0]?.closest(".ma-table-wrap") ?? (tables[0] as Element)],
			[
				"첫 행이 두 줄인 표",
				tables[1]?.querySelector("td, th") as HTMLElement,
				tables[1]?.closest(".ma-table-wrap") ?? (tables[1] as Element),
			],
		];
		// 여러 줄 문단과 둘째 표의 첫 행은 정말 두 줄을 넘는다.
		const lineOf = (element: Element) => Number.parseFloat(getComputedStyle(element).lineHeight);
		const tall = body.querySelectorAll("p")[1] as HTMLElement;
		const twoLineRow = tables[1]?.rows[0] as HTMLTableRowElement;
		expect([
			tall.getBoundingClientRect().height >= lineOf(tall) * 3,
			twoLineRow.getBoundingClientRect().height >= lineOf(body) * 2,
		]).toEqual([true, true]);
		const offsets: Record<string, number> = {};
		for (const [name, hovered, block] of targets) {
			await userEvent.hover(hovered);
			await screen.findByRole("button", { name: "아래에 블록 추가" });
			const handle = () =>
				document.querySelector('[data-slot="anchored"][data-place="block-left"]')?.getBoundingClientRect();
			offsets[name] = await settled(() => {
				const box = handle();
				return box ? Math.round(box.top + box.height / 2 - block.getBoundingClientRect().top) : Number.NaN;
			});
		}
		// 블록 위끝에서 손잡이 가운데까지(px). 낮은 블록은 블록 가운데, 높은 블록과 두 줄 넘는 첫 행은 첫 줄 가운데다.
		expect(offsets).toEqual({
			"한 줄 문단": 14,
			"여러 줄 문단": 14,
			제목: 14,
			"목록 항목": 14,
			인용: 14,
			코드: 14,
			이미지: 14,
			구분선: 1,
			표: 23,
			"첫 행이 두 줄인 표": 14,
		});
	},
};

const moveTouch = bodyScene([line("p-1", "첫째"), line("p-2", "둘째"), line("p-3", "셋째")]);

export const MoveBlockWithSecondPointer: Story = {
	name: "ADM-INT-27 블록 끌어 옮기기 중 다른 포인터가 끼어도 처음 포인터만 이동을 결정한다",
	render: moveTouch.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		const before = linesOf(body);
		await userEvent.hover(within(body).getByText("첫째"));
		const grip = await screen.findByRole("button", { name: "옮기기 · 메뉴" });
		const targetLine = () => canvasElement.querySelector('[data-slot="drop-line"]')?.getBoundingClientRect().top;
		await withTouch(async () => {
			const first = pointerAt(grip, 1);
			await touch("touchStart", [first]);
			const moved = pointerAt(within(body).getByText("둘째"), 1, 0.8);
			await touch("touchMove", [moved]);
			await waitFor(() => {
				if (targetLine() === undefined) throw new Error("놓일 위치가 나타나지 않았다");
			});
			const drop = targetLine();
			const second = pointerAt(grip, 2);
			let otherId: number | undefined;
			const recordOther = (event: PointerEvent) => {
				if (!event.isPrimary) otherId = event.pointerId;
			};
			grip.addEventListener("pointerdown", recordOther, { once: true });
			await touch("touchStart", [moved, second]);
			if (otherId === undefined) throw new Error("두 번째 포인터 입력을 받지 못했다");
			const other = pointerAt(within(body).getByText("셋째"), 2, 0.8);
			await touch("touchMove", [moved, other]);
			const afterMove = [targetLine(), linesOf(body)];
			// Chrome의 터치 취소 입력은 모든 손가락을 취소하므로, 두 번째 포인터만의 취소 이벤트를 보낸다.
			grip.dispatchEvent(
				new PointerEvent("pointercancel", { pointerId: otherId, pointerType: "touch", bubbles: true }),
			);
			await renderedInput();
			const afterCancel = [targetLine(), linesOf(body)];
			await touch("touchEnd", [other]);
			// ADM-INT-27.1
			expect([afterMove, afterCancel, [targetLine(), linesOf(body)]]).toEqual([
				[drop, before],
				[drop, before],
				[drop, before],
			]);

			const last = pointerAt(within(body).getByText("셋째"), 1, 0.8);
			await touch("touchMove", [last]);
			await waitFor(() => {
				if (targetLine() === drop || targetLine() === undefined) throw new Error("처음 손가락이 이동을 계속한다");
			});
			await touch("touchEnd", [last]);
			await waitFor(() => {
				if (targetLine() !== undefined) throw new Error("블록 이동이 끝나지 않았다");
			});
			const movedLines = linesOf(body);
			await press("되돌리기");
			// ADM-INT-27.2
			expect([movedLines, linesOf(body)]).toEqual([["둘째", "셋째", "첫째"], before]);
		});
	},
};
