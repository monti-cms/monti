// @vitest-environment happy-dom
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CutText } from "../primitives/cut-text.tsx";
import { UiLabelsProvider } from "../primitives/labels.tsx";
import { markup, mount } from "../test/dom.ts";
import { FilterButton, FilterChip } from "./filter.tsx";
import { ListSection, ListSectionRow } from "./list-section.tsx";
import {
	ColumnHeader,
	NoMatchRow,
	RowActions,
	RowCheck,
	RowTitle,
	SelectAll,
	TABLE_COLUMN,
	Table,
	TableBody,
	TableCell,
	TableHeader,
	TableRow,
} from "./table.tsx";

let cleanup: (() => void) | undefined;
afterEach(() => {
	cleanup?.();
	cleanup = undefined;
});
const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 20)));

/** 포인터(마우스)가 올라와 머문다. */
async function hover(element: Element) {
	await act(async () => {
		element.dispatchEvent(new PointerEvent("pointerenter", { pointerType: "mouse" }));
		element.dispatchEvent(new MouseEvent("mouseenter"));
		element.dispatchEvent(new MouseEvent("mousemove", { bubbles: true }));
	});
	await act(async () => new Promise((resolve) => setTimeout(resolve, 700)));
}

/** happy-dom은 배치를 하지 않으므로 넘침을 손으로 준다. */
function overflow(element: Element, cut: boolean) {
	Object.defineProperty(element, "scrollWidth", { configurable: true, value: cut ? 300 : 100 });
	Object.defineProperty(element, "clientWidth", { configurable: true, value: 100 });
}

describe("CutText", () => {
	it("잘린 값만 가리키면 툴팁이 온전한 값을 말하고, 잘리지 않은 값은 툴팁이 없다", async () => {
		const view = mount(
			<>
				<CutText whole="온전한 제목 전부">잘린 제목</CutText>
				<CutText>다 보이는 값</CutText>
			</>,
		);
		cleanup = view.unmount;
		const [cut, whole] = [...view.container.querySelectorAll(".mt-cut")];
		if (!cut || !whole) throw new Error("값이 없다");
		overflow(cut, true);
		overflow(whole, false);
		await hover(whole);
		expect(document.querySelector(".mt-cut-tip")).toBeNull();
		await hover(cut);
		expect(document.querySelector(".mt-cut-tip")?.textContent).toBe("온전한 제목 전부");
	});
});

function OneRow({ onOpen, onCheck }: { onOpen: () => void; onCheck: (on: boolean) => void }) {
	return (
		<Table label="글" columns={[TABLE_COLUMN.check, undefined, 120]}>
			<TableHeader>
				<SelectAll state="some" onChange={() => {}} />
				<ColumnHeader label="제목" />
				<ColumnHeader label="수정한 날" align="end" sort="desc" />
			</TableHeader>
			<TableBody>
				<TableRow selected>
					<RowCheck checked onCheckedChange={onCheck} label="첫 글 고르기" />
					<RowTitle title="첫 글" address="/posts/first" onOpen={onOpen} />
					<TableCell align="end" truncate>
						10. 28
					</TableCell>
				</TableRow>
			</TableBody>
		</Table>
	);
}

describe("Table", () => {
	it("행의 값 칸을 눌러도 행이 열리고, 체크를 누르면 행은 열리지 않고 고르기만 바뀐다", async () => {
		const onOpen = vi.fn();
		const onCheck = vi.fn();
		const view = mount(<OneRow onOpen={onOpen} onCheck={onCheck} />);
		cleanup = view.unmount;
		const value = view.container.querySelector("td[data-align=end] .mt-cut") as HTMLElement;
		await act(async () => value.click());
		expect(onOpen).toHaveBeenCalledOnce();
		const check = view.container.querySelector("tbody [role=checkbox]") as HTMLElement;
		await act(async () => check.click());
		expect(onCheck).toHaveBeenCalledWith(false);
		expect(onOpen).toHaveBeenCalledOnce();
	});

	it("고른 행은 aria-selected, 일부만 고른 전체 고르기는 mixed, 정렬한 열은 aria-sort다", () => {
		const view = mount(<OneRow onOpen={() => {}} onCheck={() => {}} />);
		cleanup = view.unmount;
		expect(view.container.querySelector("tbody tr")?.getAttribute("aria-selected")).toBe("true");
		expect(view.container.querySelector("thead [role=checkbox]")?.getAttribute("aria-checked")).toBe("mixed");
		expect(view.container.querySelector("th[aria-sort]")?.getAttribute("aria-sort")).toBe("descending");
	});

	it("열 이름과 행 이름(라벨)은 잘리는 상자에 담지 않는다: 줄을 바꾼다", () => {
		const html = markup(
			<>
				<Table label="표" columns={[undefined]}>
					<TableHeader>
						<ColumnHeader label="아주 긴 열 이름" menu={<span />} />
					</TableHeader>
				</Table>
				<ListSection title="묶음">
					<ListSectionRow title="행 이름" meta="값" />
				</ListSection>
			</>,
		);
		const doc = new DOMParser().parseFromString(html, "text/html");
		expect(doc.querySelector(".mt-cut .mt-filter-name, .mt-filter-name .mt-cut")).toBeNull();
		expect(doc.querySelector(".mt-list-section-name .mt-cut")).toBeNull();
		expect(doc.querySelector(".mt-list-section-meta .mt-cut")).not.toBeNull();
	});

	it("행이 없는 표의 전체 고르기는 꺼진 빈 상자다(일부 고름 표시가 없다)", () => {
		const view = mount(
			<Table label="빈 표" columns={[TABLE_COLUMN.check, undefined]}>
				<TableHeader>
					<SelectAll state="some" disabled onChange={() => {}} />
					<ColumnHeader label="제목" />
				</TableHeader>
			</Table>,
		);
		cleanup = view.unmount;
		const box = view.container.querySelector("[role=checkbox]");
		expect(box?.getAttribute("aria-checked")).toBe("false");
		expect(box?.hasAttribute("data-disabled")).toBe(true);
	});

	it("맞는 것이 없으면 한 행이 모든 열을 덮고, 끝 칸은 버튼을 24px로 맞춘다", () => {
		const doc = new DOMParser().parseFromString(
			markup(
				<table>
					<tbody>
						<NoMatchRow span={6} message="맞는 것이 없습니다." />
						<tr>
							<RowActions>{null}</RowActions>
						</tr>
					</tbody>
				</table>,
			),
			"text/html",
		);
		expect(doc.querySelector(".mt-table-nomatch td")?.getAttribute("colspan")).toBe("6");
		expect(doc.querySelector(".mt-table-actions")).not.toBeNull();
	});
});

describe("FilterButton · FilterChip", () => {
	it("켜진 칩의 ×는 onClear를 부르고, 이름이 없으면 사전의 말로 이름 붙는다", async () => {
		const onClear = vi.fn();
		const view = mount(
			<UiLabelsProvider labels={{ clearFilter: "필터 지우기" }}>
				<FilterChip label="상태" value="초안" named onClear={onClear} />
			</UiLabelsProvider>,
		);
		cleanup = view.unmount;
		const clear = view.container.querySelector(".mt-filter-chip-clear") as HTMLButtonElement;
		expect(clear.getAttribute("aria-label")).toBe("필터 지우기: 상태");
		await act(async () => clear.click());
		expect(onClear).toHaveBeenCalledOnce();
		expect(view.container.querySelector(".mt-filter-chip-name")?.textContent).toBe("상태 ·");
	});

	it("메뉴가 있는 조건은 누르면 메뉴를 열고, 정렬한 조건은 캐럿 대신 화살표다", async () => {
		const view = mount(
			<>
				<FilterButton label="종류" menu={<span className="probe">메뉴</span>} />
				<FilterButton label="이름" sort="asc" onClick={() => {}} />
			</>,
		);
		cleanup = view.unmount;
		const [menuButton, sortButton] = [...view.container.querySelectorAll<HTMLButtonElement>(".mt-filter-btn")];
		expect(sortButton?.querySelector(".mt-filter-sort")).not.toBeNull();
		expect(sortButton?.querySelector(".mt-caret")).toBeNull();
		await act(async () => menuButton?.click());
		await settle();
		expect(menuButton?.getAttribute("aria-expanded")).toBe("true");
		expect(document.querySelector(".probe")).not.toBeNull();
	});
});
