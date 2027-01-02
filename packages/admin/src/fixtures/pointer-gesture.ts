import { waitFor } from "storybook/test";
import type { BrowserCommands } from "vitest/browser";

// 테스트 입력을 시작할 때만 Vitest 브라우저 모듈을 읽는다. 일반 Storybook 화면에서도 이 도우미를 불러올 수 있다.
const sendGesture = async (input: Parameters<BrowserCommands["gestureInput"]>[0]) =>
	(await import("vitest/browser")).commands.gestureInput(input);

/** Storybook의 안쪽 프레임 좌표를 실제 브라우저 입력 좌표로 옮긴다. */
function viewportPoint(x: number, y: number) {
	for (let frame = window.frameElement; frame; frame = frame.ownerDocument.defaultView?.frameElement ?? null) {
		const rect = frame.getBoundingClientRect();
		x += rect.left + frame.clientLeft;
		y += rect.top + frame.clientTop;
	}
	return { x, y };
}

export function pointerAt(element: Element, id = 0, yRatio = 0.5) {
	const rect = element.getBoundingClientRect();
	return { id, ...viewportPoint(rect.left + rect.width / 2, rect.top + rect.height * yRatio) };
}

type TouchPoint = ReturnType<typeof pointerAt>;

/** Chrome 입력 장치 자체를 통해 여러 손가락을 움직인다. touchEnd에는 놓을 손가락만 넣는다. */
export async function touch(type: "touchStart" | "touchMove" | "touchEnd" | "touchCancel", touchPoints: TouchPoint[]) {
	await sendGesture({ kind: "touch", type, points: touchPoints });
	await renderedInput();
}

/** 입력을 받은 뒤 화면 갱신을 한 프레임 더 기다린다. */
export const renderedInput = () =>
	new Promise<void>((resolve) => window.requestAnimationFrame(() => window.requestAnimationFrame(() => resolve())));

export async function withTouch(run: () => Promise<void>) {
	await sendGesture({ kind: "touchMode", enabled: true });
	try {
		await run();
	} catch (error) {
		await touch("touchCancel", []).catch(() => undefined);
		throw error;
	} finally {
		await sendGesture({ kind: "touchMode", enabled: false });
	}
}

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
