// @vitest-environment happy-dom
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { mount } from "../test/dom.ts";
import { Button } from "./button.tsx";
import {
	Popover,
	PopoverContent,
	PopoverDescription,
	PopoverHeader,
	PopoverTitle,
	PopoverTrigger,
} from "./popover.tsx";

let cleanup: (() => void) | undefined;
afterEach(() => {
	cleanup?.();
	cleanup = undefined;
});
const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 20)));

describe("Popover", () => {
	it("Base UI trigger opens the anchored card and exposes its title", async () => {
		const view = mount(
			<Popover>
				<PopoverTrigger render={<Button>예약 발행</Button>} />
				<PopoverContent>
					<PopoverHeader>
						<PopoverTitle>예약 발행</PopoverTitle>
						<PopoverDescription>시간을 고릅니다.</PopoverDescription>
					</PopoverHeader>
				</PopoverContent>
			</Popover>,
		);
		cleanup = view.unmount;
		const trigger = view.container.querySelector("button") as HTMLButtonElement;
		await act(async () => trigger.click());
		await settle();
		expect(trigger.getAttribute("aria-expanded")).toBe("true");
		expect(document.querySelector(".mt-popover")?.getAttribute("data-shape")).toBe("square");
		expect(document.querySelector(".mt-popover-title")?.textContent).toBe("예약 발행");
	});

	it("content options are semantic and className/style cannot escape", async () => {
		const bypass = { className: "outside", style: { color: "red" } } as object;
		const view = mount(
			<Popover>
				<PopoverTrigger render={<Button>열기</Button>} />
				<PopoverContent width="sm" padding="menu" {...bypass}>
					메뉴
				</PopoverContent>
			</Popover>,
		);
		cleanup = view.unmount;
		await act(async () => view.container.querySelector("button")?.click());
		await settle();
		const html = document.querySelector(".mt-popover")?.outerHTML ?? "";
		expect(html).toContain('data-width="sm"');
		expect(html).toContain('data-padding="menu"');
		expect(html).not.toMatch(/outside|style=/);
	});
});
