import type { GestureInput } from "./gesture-input.ts";

// 테스트 입력을 시작할 때만 Vitest 브라우저 모듈을 읽는다. 일반 Storybook 화면에서도 이 도우미를 불러올 수 있다.
export const sendGesture = async (input: GestureInput) => (await import("vitest/browser")).commands.gestureInput(input);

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

/** 처음부터 손가락 입력만 가능한 환경인지 확인하고 실제 터치를 보낸다. */
export async function withTouchOnly(run: () => Promise<void>) {
	await withTouch(async () => {
		await renderedInput();
		if (!matchMedia("(hover: none)").matches || !matchMedia("(pointer: coarse)").matches) {
			throw new Error("터치 입력 CSS 환경이 아니다");
		}
		await run();
	});
}

export async function tap(element: Element) {
	element.scrollIntoView({ block: "nearest", inline: "nearest" });
	await touch("touchStart", [pointerAt(element)]);
	await touch("touchEnd", []);
}

/** 가리키기 전 실제로 드러나 있는지. 투명한 부모의 자식도 보이지 않는다. */
export function controlShown(element: Element) {
	if (!element.isConnected || element.getClientRects().length === 0) return false;
	for (let current: Element | null = element; current; current = current.parentElement) {
		const style = getComputedStyle(current);
		if (Number(style.opacity) === 0 || style.visibility === "hidden" || style.display === "none") return false;
	}
	return true;
}

/** 실제 글자 줄과 떠 있는 조작부의 사각형을 비교하고 카드 안 글자 위치를 읽는다. */
export function overlayTextLayout(text: Element, card: Element, overlays: readonly Element[]) {
	const walker = document.createTreeWalker(text, NodeFilter.SHOW_TEXT);
	const rects: DOMRect[] = [];
	for (let node = walker.nextNode(); node; node = walker.nextNode()) {
		const range = document.createRange();
		range.selectNodeContents(node);
		rects.push(...Array.from(range.getClientRects()).filter((rect) => rect.width > 0 && rect.height > 0));
	}
	const obstacles = overlays.filter(controlShown).map((element) => element.getBoundingClientRect());
	const origin = card.getBoundingClientRect();
	return {
		clear:
			rects.length > 0 &&
			rects.every((a) =>
				obstacles.every((b) => a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom),
			),
		positions: rects.map(({ x, y }) => [Math.round(x - origin.x), Math.round(y - origin.y)]),
	};
}
