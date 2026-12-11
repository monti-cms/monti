// @vitest-environment happy-dom
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { markup, mount } from "../test/dom.ts";
import { Chip } from "./chip.tsx";
import { Count } from "./count.tsx";
import { Progress } from "./progress.tsx";
import { Separator } from "./separator.tsx";
import { Toaster, toast } from "./toast.tsx";

let cleanup: (() => void) | undefined;
afterEach(() => {
	cleanup?.();
	cleanup = undefined;
	toast.dismiss();
});
const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 20)));

describe("상태 부품", () => {
	it("Chip은 비어 있으면 그리지 않고 제거 이름을 제공하며 비활성일 때 제거 동작을 숨긴다", () => {
		expect(markup(<Chip> </Chip>)).toBe("");
		const view = mount(
			<>
				<Chip onRemove={() => {}}>발행됨</Chip>
				<Chip disabled onRemove={() => {}}>
					초안
				</Chip>
			</>,
		);
		cleanup = view.unmount;
		expect(view.container.querySelector('[aria-label="Remove"]')).not.toBeNull();
		expect(view.container.querySelectorAll(".mt-chip-remove")).toHaveLength(1);
	});

	it("Count, Progress, Separator는 tone과 진행 값을 접근 가능한 형태로 낸다", () => {
		const view = mount(
			<>
				<Count tone="warning" label="실패한 전송">
					3
				</Count>
				<Progress value={42} label="파일 올리기" />
				<Separator orientation="vertical" length="control" />
			</>,
		);
		cleanup = view.unmount;
		expect(view.container.querySelector(".mt-count")?.getAttribute("data-tone")).toBe("warning");
		expect(view.container.querySelector('[role="progressbar"]')?.getAttribute("aria-valuenow")).toBe("42");
		expect(view.container.querySelector('[role="separator"]')?.getAttribute("aria-orientation")).toBe("vertical");
	});

	it("토스트는 같은 id를 교체하고 action을 누르면 닫는다", async () => {
		const onClick = vi.fn();
		const view = mount(<Toaster />);
		cleanup = view.unmount;
		act(() => {
			toast("처리 중", { id: "same", duration: Number.POSITIVE_INFINITY });
			toast("완료", { id: "same", action: { label: "보기", onClick }, duration: Number.POSITIVE_INFINITY });
		});
		await settle();
		expect(document.querySelectorAll(".mt-toast")).toHaveLength(1);
		expect(document.querySelector(".mt-toast-message")?.textContent).toBe("완료");
		await act(async () => (document.querySelector(".mt-toast-action") as HTMLButtonElement).click());
		expect(onClick).toHaveBeenCalledOnce();
		expect(document.querySelector(".mt-toast")).toBeNull();
	});
});
