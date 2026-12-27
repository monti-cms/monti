import type { ReactNode } from "react";
import { expect, waitFor } from "storybook/test";
import { SurfaceProvider } from "../lib/surface.tsx";

/** 흰 판(에이전트 페이지의 본문) 위. 바탕을 읽는 부품이 앱에서와 같은 색으로 선다. */
export function BlockGround({ children }: { children: ReactNode }) {
	return (
		<SurfaceProvider value="block">
			<div data-monti-surface="block" className="rounded-block bg-block p-5">
				{children}
			</div>
		</SurfaceProvider>
	);
}

const fillOf = (element: Element) => getComputedStyle(element).backgroundColor;

function find(root: Element, selector: string): Element {
	const element = root.querySelector(selector);
	if (!element) throw new Error(`${selector}가 없다`);
	return element;
}

/** 판이 흰 판 위에서 테두리 없이 한 단계 다른 면으로 서고, 안의 칸과 줄이 그 면에 묻히지 않는지 본다. */
export async function expectRaisedOnBlock(root: Element, face: string, parts: { fills: string[]; lines?: string[] }) {
	const card = find(root, face);
	const ground = find(root, '[data-monti-surface="block"]');
	await waitFor(() => expect(fillOf(card)).not.toBe(fillOf(ground)));
	const { borderTopWidth, borderTopColor, backgroundColor } = getComputedStyle(card);
	await expect(borderTopWidth === "0px" || borderTopColor === "rgba(0, 0, 0, 0)").toBe(true);
	for (const selector of parts.fills) await expect(fillOf(find(card, selector))).not.toBe(backgroundColor);
	for (const selector of parts.lines ?? []) {
		await expect(getComputedStyle(find(card, selector)).borderTopColor).not.toBe(backgroundColor);
	}
}
