// @vitest-environment happy-dom
import { act, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mount } from "../test/dom.ts";
import { Button } from "./button.tsx";
import { DropdownMenu, MenuCheckboxItem, MenuItem, MenuRadioGroup, MenuRadioItem } from "./menu.tsx";
import { SplitButton } from "./split-button.tsx";

let cleanup: (() => void) | undefined;
afterEach(() => {
	cleanup?.();
	cleanup = undefined;
});

const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 20)));
const rows = () => [...document.querySelectorAll<HTMLElement>(".mt-menu-row")];

describe("DropdownMenu", () => {
	it("여는 것(Button)을 누르면 Base UI 메뉴 카드가 열리고, 행을 고르면 onSelect가 불리고 닫힌다", async () => {
		const onSelect = vi.fn();
		const view = mount(
			<DropdownMenu trigger={<Button variant="secondary">더 보기</Button>}>
				<MenuItem onSelect={onSelect}>복제</MenuItem>
			</DropdownMenu>,
		);
		cleanup = view.unmount;
		const trigger = view.container.querySelector("button") as HTMLButtonElement;
		await act(async () => trigger.click());
		await settle();
		expect(trigger.getAttribute("aria-expanded")).toBe("true");
		expect(document.querySelector(".mt-menu")?.getAttribute("data-shape")).toBe("square");
		await act(async () => rows()[0]?.click());
		await settle();
		expect(onSelect).toHaveBeenCalledOnce();
		expect(trigger.getAttribute("aria-expanded")).toBe("false");
	});

	it("값 하나를 고르는 행은 고른 값을 넘기고, 일부 체크 행은 aria-checked=mixed다", async () => {
		function Picker() {
			const [order, setOrder] = useState("updated");
			return (
				<DropdownMenu open trigger={<Button>정렬 {order}</Button>}>
					<MenuRadioGroup value={order} onValueChange={setOrder}>
						<MenuRadioItem value="updated">최근 수정</MenuRadioItem>
						<MenuRadioItem value="title">제목</MenuRadioItem>
					</MenuRadioGroup>
					<MenuCheckboxItem checked={false} mixed onCheckedChange={() => {}}>
						일부
					</MenuCheckboxItem>
				</DropdownMenu>
			);
		}
		const view = mount(<Picker />);
		cleanup = view.unmount;
		await settle();
		expect(rows()[2]?.getAttribute("aria-checked")).toBe("mixed");
		await act(async () => rows()[1]?.click());
		await settle();
		expect(view.container.textContent).toContain("정렬 title");
	});
});

describe("SplitButton", () => {
	it("일하는 동안 왼쪽 반은 aria-disabled로 포커스를 지키고 누름이 닿지 않는다", () => {
		const onClick = vi.fn();
		const view = mount(
			<SplitButton loading menuLabel="발행 방법" menu={<MenuItem>오늘 날짜로</MenuItem>} onClick={onClick}>
				발행 중
			</SplitButton>,
		);
		cleanup = view.unmount;
		const [main, caret] = [...view.container.querySelectorAll("button")];
		expect(main?.getAttribute("aria-disabled")).toBe("true");
		expect(caret?.getAttribute("aria-label")).toBe("발행 방법");
		act(() => main?.click());
		expect(onClick).not.toHaveBeenCalled();
	});
});
