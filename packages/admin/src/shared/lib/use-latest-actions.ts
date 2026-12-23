import { useRef, useState } from "react";

/**
 * 함수 묶음의 정체를 처음 만든 그대로 지킨다. 부르면 늘 마지막으로 그린 때의 함수가 불린다. 긴 목록의 줄에 넘겨도 줄이 다시 그려지지 않는다.
 * 묶음에 든 이름은 처음부터 끝까지 같아야 한다.
 */
export function useLatestActions<T extends { [K in keyof T]: (...args: never[]) => unknown }>(actions: T): T {
	const latest = useRef(actions);
	latest.current = actions;
	const [stable] = useState(() => {
		const names = Object.keys(actions) as (keyof T)[];
		const forward = (name: keyof T) => [name, (...args: never[]) => latest.current[name](...args)] as const;
		return Object.fromEntries(names.map(forward)) as T;
	});
	return stable;
}
