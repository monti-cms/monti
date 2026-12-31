import { vi } from "vitest";
import { page } from "vitest/browser";
import { button, inBody } from "./admin";

// 본문의 코드 블록 편집기를 찾고 누르는 도구.

/** 블록 `id`의 코드 상자. */
export const frameOf = (id: string) => inBody(`[data-block-id="${id}"] [data-slot="code-editor-frame"]`);
export const allIn = (id: string, selector: string) => [...frameOf(id).querySelectorAll<HTMLElement>(selector)];
export const oneIn = (id: string, selector: string) => page.elementLocator(allIn(id, selector)[0] as HTMLElement);

/** 상자의 머리 줄에 있는 글. */
export const headOf = (id: string) => allIn(id, '[data-slot="code-block-header"]')[0]?.innerText;
/** 화면에 보이는 코드. */
export const shownCode = (id: string) => allIn(id, "pre code, pre [data-node-view-content]").at(0)?.innerText;
/** 두 테마의 문법 색이 담긴 조각의 글. */
export const colored = (id: string) =>
	allIn(id, '[data-token][style*="--shiki-light"][style*="--shiki-dark"]').map((each) => each.textContent);
/** 색을 화면에 찍히는 sRGB로. */
function rgbOf(color: string): number[] {
	const canvas = new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true });
	if (!canvas) throw new Error("캔버스를 열지 못했다");
	canvas.fillStyle = color;
	canvas.fillRect(0, 0, 1, 1);
	return [...canvas.getImageData(0, 0, 1, 1).data].slice(0, 3);
}

function luminance(color: string): number {
	const [r = 0, g = 0, b = 0] = rgbOf(color).map((each) => {
		const part = each / 255;
		return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** 문법 색이 붙은 글자마다, 그 줄의 바탕과 이루는 명암비 가운데 가장 낮은 것을 줄의 결마다. */
export function lowestContrasts(id: string): Record<string, number> {
	const grounds = allIn(id, '[data-slot="code-ground"]');
	const block = getComputedStyle(frameOf(id)).backgroundColor;
	const lowest: Record<string, number> = {};
	for (const token of allIn(id, "[data-token]")) {
		const { top, bottom } = token.getBoundingClientRect();
		const ground = grounds.find((each) => {
			const box = each.getBoundingClientRect();
			return box.top <= (top + bottom) / 2 && (top + bottom) / 2 < box.bottom;
		});
		if (!ground || !token.textContent?.trim()) continue;
		const own = getComputedStyle(ground).backgroundColor;
		const [a, b] = [getComputedStyle(token).color, own === "rgba(0, 0, 0, 0)" ? block : own].map(luminance);
		const ratio = (Math.max(a ?? 0, b ?? 0) + 0.05) / (Math.min(a ?? 0, b ?? 0) + 0.05);
		const tone = ground.dataset.tone ?? "default";
		lowest[tone] = Math.min(lowest[tone] ?? 21, ratio);
	}
	return lowest;
}

/** 보이는 줄마다의 번호와 결. */
export const numbersOf = (id: string) =>
	allIn(id, '[data-slot="code-number"]').map(({ dataset }) => [Number(dataset.line), dataset.tone]);
/** `line`번째 줄의 번호. 접기 버튼은 이 칸의 왼쪽에 따로 선다. */
export const numberAt = (id: string, line: number) =>
	oneIn(id, `[data-line="${line}"] [data-slot="code-number-digits"]`);

const barsNow = () => [...document.querySelectorAll<HTMLElement>('[role="toolbar"][aria-label="코드 블록"]')];

/** 블록 `id` 위에 뜬 도구 행. 커서가 다른 코드에 있으면 그 위에도 하나가 뜬다. */
function barOf(id: string): HTMLElement | undefined {
	const { top } = frameOf(id).getBoundingClientRect();
	return barsNow().find((bar) => Math.abs(top - bar.getBoundingClientRect().bottom) < 24);
}

/** 포인터가 떠난 블록의 도구 행은 조금 뒤에 사라진다. 로케이터는 도구 행을 차례로 찾으므로 그때까지 기다린다. */
async function settledBar(id: string): Promise<HTMLElement> {
	let before: HTMLElement[] = [];
	return vi.waitUntil(
		() => {
			const bars = barsNow();
			const isSettled = bars.length === before.length && bars.every((bar, index) => bar === before[index]);
			before = bars;
			return isSettled && barOf(id);
		},
		{ interval: 250, timeout: 5000 },
	);
}

/** 도구 행의 버튼. 포인터를 올려 도구 행을 띄운다. */
export async function tool(id: string, name: string) {
	await page.elementLocator(allIn(id, '[data-slot="code-block-header"]')[0] as HTMLElement).hover();
	const bar = await settledBar(id);
	return page.elementLocator(bar).getByRole("button", { name, exact: true });
}
export const useTool = async (id: string, name: string) => (await tool(id, name)).click();
/** 도구 행에 있는 버튼들의 이름. */
export const toolNames = (id: string) =>
	[...(barOf(id)?.querySelectorAll("button") ?? [])].map((each) => each.ariaLabel);

export const field = (name: string) => page.getByRole("textbox", { name, exact: true });
export const checkbox = (name: string) => page.getByRole("checkbox", { name, exact: true });
export const undo = () => button("되돌리기").click();
export const redo = () => button("다시 실행").click();
