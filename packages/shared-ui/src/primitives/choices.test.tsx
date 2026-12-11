// @vitest-environment happy-dom
import { act, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mount } from "../test/dom.ts";
import { Checkbox, RadioGroup, Switch } from "./choice.tsx";
import { Segmented } from "./segmented.tsx";

let cleanup: (() => void) | undefined;
afterEach(() => {
	cleanup?.();
	cleanup = undefined;
});

describe("Checkbox", () => {
	it("말을 누르면 Base UI 체크박스가 켜지고, 일부 상태는 aria-checked=mixed다", async () => {
		const onCheckedChange = vi.fn();
		const view = mount(
			<>
				<Checkbox label="보이기" onCheckedChange={onCheckedChange} />
				<Checkbox label="일부" indeterminate />
			</>,
		);
		cleanup = view.unmount;
		const [first, second] = [...view.container.querySelectorAll<HTMLElement>("[role=checkbox]")];
		await act(async () => view.container.querySelector<HTMLElement>(".mt-option-label")?.click());
		expect(onCheckedChange).toHaveBeenCalledWith(true);
		expect(first?.getAttribute("aria-checked")).toBe("true");
		expect(second?.getAttribute("aria-checked")).toBe("mixed");
	});

	it("읽기 전용이면 눌러도 바뀌지 않는다", async () => {
		const view = mount(<Checkbox label="적용함" readOnly defaultChecked />);
		cleanup = view.unmount;
		const box = view.container.querySelector<HTMLElement>("[role=checkbox]");
		await act(async () => box?.click());
		expect(box?.getAttribute("aria-checked")).toBe("true");
	});
});

describe("Switch", () => {
	it("말을 누르면 켜지고, role=switch다", async () => {
		const view = mount(<Switch label="폴더 사용" />);
		cleanup = view.unmount;
		const control = view.container.querySelector<HTMLElement>("[role=switch]");
		await act(async () => view.container.querySelector<HTMLElement>(".mt-option-label")?.click());
		expect(control?.getAttribute("aria-checked")).toBe("true");
	});
});

describe("RadioGroup", () => {
	it("고른 값을 넘긴다", async () => {
		const onValueChange = vi.fn();
		const view = mount(
			<RadioGroup
				aria-label="처리 방법"
				items={[
					{ value: "move", label: "옮기기" },
					{ value: "empty", label: "비우기" },
				]}
				defaultValue="move"
				onValueChange={onValueChange}
			/>,
		);
		cleanup = view.unmount;
		const radios = [...view.container.querySelectorAll<HTMLElement>("[role=radio]")];
		await act(async () => radios[1]?.click());
		expect(onValueChange).toHaveBeenCalledWith("empty");
	});
});

describe("Segmented", () => {
	it("고른 칸을 다시 눌러도 비워지지 않는다", async () => {
		function Pick() {
			const [value, setValue] = useState<string | null>("a");
			return (
				<>
					<Segmented
						label="보기"
						value={value}
						onValueChange={setValue}
						items={[
							{ value: "a", label: "가" },
							{ value: "b", label: "나" },
						]}
					/>
					<output>{String(value)}</output>
				</>
			);
		}
		const view = mount(<Pick />);
		cleanup = view.unmount;
		const [first, second] = [...view.container.querySelectorAll<HTMLButtonElement>(".mt-segment")];
		await act(async () => first?.click());
		expect(view.container.querySelector("output")?.textContent).toBe("a");
		await act(async () => second?.click());
		expect(view.container.querySelector("output")?.textContent).toBe("b");
	});
});
