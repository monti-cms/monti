/// <reference types="vite/client" />
import "@monti-cms/blocks/styles.css";
import { components } from "@monti-cms/blocks/react";
import type { Block } from "@monti-cms/core";
import { MontiDoc, type RenderComponents } from "@monti-cms/render";
import { createRoot } from "react-dom/client";
import { onTestFinished, vi } from "vitest";
import { page } from "vitest/browser";

// 블로그처럼 `<MontiDoc />`에 `components`와 `styles.css`를 연결해 그리는 도구.

/** 블로그에 띄운 글 하나. 사이트가 덮어쓴 컴포넌트는 `overrides`다. */
export async function mountDoc(blocks: Block[], overrides?: RenderComponents) {
	const container = document.body.appendChild(document.createElement("div"));
	const root = createRoot(container);
	const show = (next: Block[]) =>
		root.render(<MontiDoc doc={{ blocks: next }} components={{ ...components, ...overrides }} />);
	onTestFinished(() => {
		root.unmount();
		container.remove();
	});
	show(blocks);
	await vi.waitUntil(() => container.firstElementChild);
	return {
		find: (selector: string) => [...container.querySelectorAll<HTMLElement>(selector)],
		/** 글을 바꿔 다시 그린다. */
		show,
		unmount: () => root.unmount(),
	};
}

/** `blocks`를 넓은 화면에 그리고, 그 안에서 요소를 찾는 함수를 돌려준다. */
export async function openDoc(...blocks: Block[]) {
	await page.viewport(1280, 900);
	return (await mountDoc(blocks)).find;
}

export const styleOf = (element: Element | undefined, ...names: string[]) => {
	const style = getComputedStyle(element ?? document.body);
	return names.map((name) => style.getPropertyValue(name));
};
