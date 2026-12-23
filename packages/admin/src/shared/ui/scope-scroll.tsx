import { useScrollViewport } from "@monti-cms/ui";
import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useLayoutEffect, useRef } from "react";

// 앱 한 벌(쿼리 캐시 하나)이 떠 있는 동안, 떠난 목록이 어디까지 내려가 있었는지. 주소에도 브라우저에도 적지 않는다.
const memories = new WeakMap<QueryClient, Map<string, number>>();

function memoryOf(queryClient: QueryClient): Map<string, number> {
	const memory = memories.get(queryClient) ?? new Map<string, number>();
	memories.set(queryClient, memory);
	return memory;
}

/**
 * 목록의 스크롤 자리를 맡는다(그리는 것은 없다). 같은 조건(`scope`)의 목록으로 돌아오면 떠난 자리를 되살리고, 보는 동안 조건이 바뀌면
 * 맨 위로 올린다. 항목이 그려진 뒤에, 떠날 때 항목보다 먼저 치워지도록 항목 앞에 둔다.
 */
export function ScopeScroll({ scope }: { scope: string }) {
	const viewport = useScrollViewport();
	const memory = memoryOf(useQueryClient());
	const shown = useRef<string | null>(null);

	useLayoutEffect(() => {
		if (!viewport) return;
		if (shown.current !== scope) viewport.scrollTop = shown.current === null ? (memory.get(scope) ?? 0) : 0;
		shown.current = scope;
		return () => {
			memory.set(scope, viewport.scrollTop);
		};
	}, [memory, scope, viewport]);
	return null;
}
