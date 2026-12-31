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
