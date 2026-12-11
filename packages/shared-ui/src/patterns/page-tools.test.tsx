// @vitest-environment happy-dom
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mount } from "../test/dom.ts";
import { BulkBar } from "./bulk-bar.tsx";
import { ListFooter, Pagination, pageItems } from "./pagination.tsx";
import { TABLE_COLUMN, Table, TableHeader } from "./table.tsx";
import { Toolbar } from "./toolbar.tsx";

let cleanup: (() => void) | undefined;
afterEach(() => {
	cleanup?.();
	cleanup = undefined;
});
const pressEscape = (target: EventTarget) =>
	act(async () => target.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));

describe("pageItems", () => {
	it("7쪽까지는 모두, 더 많으면 처음 · 가운데 · 끝 어디서나 늘 7칸이다", () => {
		expect(pageItems(3, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
		expect(pageItems(1, 12)).toEqual([1, 2, 3, 4, 5, "gap", 12]);
		expect(pageItems(6, 12)).toEqual([1, "gap", 5, 6, 7, "gap", 12]);
		expect(pageItems(12, 12)).toEqual([1, "gap", 8, 9, 10, 11, 12]);
		for (let page = 1; page <= 40; page++) expect(pageItems(page, 40)).toHaveLength(7);
	});
});

describe("Pagination", () => {
	it("지금 쪽은 aria-current, 첫 쪽의 이전은 눌리지 않고, 다른 쪽을 누르면 그 쪽을 넘긴다", async () => {
		const onPageChange = vi.fn();
		const view = mount(<Pagination page={1} count={12} onPageChange={onPageChange} />);
		cleanup = view.unmount;
		const buttons = [...view.container.querySelectorAll<HTMLButtonElement>(".mt-page")];
		expect(buttons[0]?.disabled).toBe(true);
		expect(view.container.querySelector("[aria-current=page]")?.textContent).toBe("1");
		expect(view.container.querySelector("nav")?.getAttribute("aria-label")).toBe("Pages");
		await act(async () => buttons.find((button) => button.textContent === "12")?.click());
		expect(onPageChange).toHaveBeenCalledWith(12);
	});

	it("한 쪽뿐이면 그리지 않는다", () => {
		const view = mount(
			<ListFooter end={<Pagination page={1} count={1} onPageChange={() => {}} />}>1–8 / 8</ListFooter>,
		);
		cleanup = view.unmount;
		expect(view.container.querySelector("nav")).toBeNull();
	});

	it("ListFooter는 기본이 안쪽 줄이고 `bar`를 data 속성으로 낸다", () => {
		const view = mount(
			<>
				<ListFooter>1–8 / 8</ListFooter>
				<ListFooter layout="bar">1–8 / 8</ListFooter>
			</>,
		);
		cleanup = view.unmount;
		const [inset, bar] = view.container.querySelectorAll(".mt-list-footer");
		expect([inset.getAttribute("data-layout"), bar.getAttribute("data-layout")]).toEqual(["inset", "bar"]);
	});
});

describe("BulkBar", () => {
	it("머리 자리의 막대는 체크 열 다음 칸들을 차지하고, Esc는 고른 것을 푼다(입력란 안의 Esc는 그것의 것이다)", async () => {
		const onClear = vi.fn();
		const view = mount(
			<>
				<input aria-label="검색" />
				<Table label="글" columns={[TABLE_COLUMN.check, undefined, 96, TABLE_COLUMN.actions]}>
					<TableHeader>
						<BulkBar label="3개 선택" span={4} selectAll={{ state: "some", onChange: () => {} }} onClear={onClear} />
					</TableHeader>
				</Table>
			</>,
		);
		cleanup = view.unmount;
		expect(view.container.querySelector(".mt-bulk-cell")?.getAttribute("colspan")).toBe("3");
		expect(view.container.querySelector("[role=toolbar]")?.getAttribute("aria-label")).toBe("3개 선택");
		await pressEscape(view.container.querySelector("input") as HTMLInputElement);
		expect(onClear).not.toHaveBeenCalled();
		await pressEscape(document.body);
		expect(onClear).toHaveBeenCalledOnce();
	});

	it("끝의 글자 버튼과 떠 있는 막대의 ×가 고른 것을 푼다", async () => {
		const onClear = vi.fn();
		const view = mount(<BulkBar place="float" label="2개 선택" clearLabel="선택 해제" onClear={onClear} />);
		cleanup = view.unmount;
		const clear = view.container.querySelector("button[aria-label='선택 해제']") as HTMLButtonElement;
		await act(async () => clear.click());
		expect(onClear).toHaveBeenCalledOnce();
	});
});

describe("Toolbar", () => {
	it("이름 붙은 toolbar이고, 끝 묶음이 있으면 페이지 툴바는 두 묶음 사이에 세로선을 둔다", () => {
		const view = mount(
			<Toolbar label="거르기" end={<span>보기</span>}>
				<span>조건</span>
			</Toolbar>,
		);
		cleanup = view.unmount;
		expect(view.container.querySelector("[role=toolbar]")?.getAttribute("aria-label")).toBe("거르기");
		expect(view.container.querySelector(".mt-toolbar-end .mt-separator")).not.toBeNull();
	});
});
