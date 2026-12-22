import type { ComponentProps } from "react";

export type PageCanvasProps = Omit<ComponentProps<"div">, "className" | "style">;

/**
 * `PageShell` 본문에서 빈 곳의 우클릭을 받는 면(`ContextMenu`의 `trigger`). 내용의 자리는 그대로 두고 본문 좌우 · 아래 여백(24px)까지
 * 덮어, 내용이 화면을 꽉 채워도 누를 빈 곳이 남는다. 여백은 `PageShell` 본문 칸(`width="full"`)의 `px-6 pb-6`이다.
 */
export function PageCanvas(props: PageCanvasProps) {
	return <div data-slot="page-canvas" {...props} className="-mx-6 -mb-6 flex min-h-60 flex-1 flex-col px-6 pb-6" />;
}
