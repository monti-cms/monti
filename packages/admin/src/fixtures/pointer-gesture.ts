import { waitFor } from "storybook/test";
import { pointerAt, renderedInput, sendGesture } from "../../../ui/.storybook/gesture-client.ts";

export {
	controlShown,
	overlayTextLayout,
	pointerAt,
	renderedInput,
	tap,
	touch,
	withTouch,
	withTouchOnly,
} from "../../../ui/.storybook/gesture-client.ts";

export const sliderValue = (grip: HTMLElement) => Number(grip.getAttribute("aria-valuenow"));

/** 실제 마우스로 폭을 바꿔 보다가 키보드 취소 또는 포인터 캡처 상실을 일으킨다. */
export async function cancelResize(
	grip: HTMLElement,
	delta: number,
	method: "escape" | "capture" | (() => Promise<void>),
) {
	const before = sliderValue(grip);
	grip.focus();
	const { x, y } = pointerAt(grip);
	let pointerId: number | undefined;
	const recordPointer = (event: PointerEvent) => {
		pointerId = event.pointerId;
	};
	grip.addEventListener("pointerdown", recordPointer, { once: true });
	const move = async (nextX: number) => sendGesture({ kind: "mouseMove", x: nextX, y });
	await move(x);
	await sendGesture({ kind: "mouseDown" });
	try {
		await move(x + delta);
		await waitFor(() => {
			if (pointerId === undefined || !grip.hasPointerCapture(pointerId) || sliderValue(grip) === before) {
				throw new Error("실제 포인터가 너비를 조절할 때까지 기다린다");
			}
		});
		if (typeof method === "function") {
			await method();
			await waitFor(() => {
				if (grip.isConnected) throw new Error("조절 손잡이가 아직 사라지지 않았다");
			});
		} else if (method === "capture") {
			if (pointerId === undefined) throw new Error("포인터 캡처를 찾지 못했다");
			grip.releasePointerCapture(pointerId);
		} else {
			await sendGesture({ kind: "escape" });
		}
	} finally {
		await sendGesture({ kind: "mouseUp" });
		grip.removeEventListener("pointerdown", recordPointer);
	}
	await renderedInput();
	return waitFor(() => {
		if (grip.isConnected && grip.hasAttribute("data-dragging")) throw new Error("너비 조절이 아직 끝나지 않았다");
	}).then(
		() => true,
		() => false,
	);
}
