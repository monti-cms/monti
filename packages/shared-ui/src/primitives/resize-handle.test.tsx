// @vitest-environment happy-dom
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mount } from "../test/dom.ts";
import { Banner } from "./banner.tsx";
import { ResizeHandle } from "./resize-handle.tsx";

let cleanup: (() => void) | undefined;
afterEach(() => {
	cleanup?.();
	cleanup = undefined;
});
const key = (target: Element, name: string, shiftKey = false) =>
	act(async () => target.dispatchEvent(new KeyboardEvent("keydown", { key: name, shiftKey, bubbles: true })));

describe("ResizeHandle", () => {
	it("이름 붙은 separator이고, ←→는 16px · Shift 64px, Home · End는 끝까지, 두 번 누르면 시작 너비로 돌아간다", async () => {
		const onChange = vi.fn();
		const onReset = vi.fn();
		const view = mount(
			<ResizeHandle value={232} min={200} max={400} onChange={onChange} onReset={onReset} label="사이드바 너비" />,
		);
		cleanup = view.unmount;
		const handle = view.container.querySelector("[role=separator]") as HTMLElement;
		expect(handle.getAttribute("aria-label")).toBe("사이드바 너비");
		expect(handle.getAttribute("aria-valuenow")).toBe("232");
		await key(handle, "ArrowRight");
		await key(handle, "ArrowLeft", true);
		await key(handle, "End");
		await key(handle, "Home");
		expect(onChange.mock.calls.map(([value, commit]) => [value, commit])).toEqual([
			[248, true],
			[200, true],
			[400, true],
			[200, true],
		]);
		await act(async () => handle.dispatchEvent(new MouseEvent("dblclick", { bubbles: true })));
		expect(onReset).toHaveBeenCalledOnce();
	});

	it("왼쪽 가장자리의 손잡이(옆 패널)는 ←가 넓힌다", async () => {
		const onChange = vi.fn();
		const view = mount(
			<ResizeHandle edge="start" value={360} min={360} max={720} onChange={onChange} onReset={() => {}} />,
		);
		cleanup = view.unmount;
		await key(view.container.querySelector("[role=separator]") as HTMLElement, "ArrowLeft");
		expect(onChange).toHaveBeenCalledWith(376, true);
	});
});

describe("Banner", () => {
	it("문장과 세부 정보는 잘리는 값(CutText)이고, 브라우저의 title 속성 툴팁을 쓰지 않는다", () => {
		const view = mount(<Banner title="저장하지 못했습니다" meta="서버가 거절했습니다" />);
		cleanup = view.unmount;
		expect(view.container.querySelectorAll(".mt-banner .mt-cut")).toHaveLength(2);
		expect(view.container.querySelector("[title]")).toBeNull();
	});
});
