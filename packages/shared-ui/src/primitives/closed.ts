/**
 * 부품은 모양을 의미 prop으로만 받는다. 타입이 `className` · `style` · `render`를 막지만, 타입을 건너뛴 호출에서도
 * 바탕 요소에 닿지 않게 실행 중에도 걸러 낸다.
 */
export function withoutEscapes<T extends object>(props: T): Omit<T, "className" | "style" | "render"> {
	const {
		className: _className,
		style: _style,
		render: _render,
		...rest
	} = props as T & {
		className?: unknown;
		style?: unknown;
		render?: unknown;
	};
	return rest;
}
