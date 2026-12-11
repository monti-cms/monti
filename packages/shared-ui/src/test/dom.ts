import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";

// 부품 테스트 도구: 서버 그림(마크업 확인)과 happy-dom 위의 실제 그림(누름, 포커스, Base UI 연결 확인).
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

export const markup = (node: ReactNode): string => renderToStaticMarkup(node);

/** 문서에 그린다. `unmount`로 치운다. */
export function mount(node: ReactNode): { container: HTMLElement; root: Root; unmount: () => void } {
	const container = document.createElement("div");
	container.className = "monti-admin";
	document.body.append(container);
	const root = createRoot(container);
	act(() => root.render(node));
	return {
		container,
		root,
		unmount: () => {
			act(() => root.unmount());
			container.remove();
		},
	};
}
