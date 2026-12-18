import { type Dispatch, type SetStateAction, useMemo, useState } from "react";

export interface ScopedSelection {
	/** 고른 것 가운데 지금 보이는 것. 조회를 바꾸는 동안은 비어 있다. */
	selectedIds: ReadonlySet<string>;
	setSelectedIds: Dispatch<SetStateAction<ReadonlySet<string>>>;
}

/** 범위(`scopeKey`)가 바뀌면 그리는 도중에 비우는 선택. 첫 그림에도 옛 선택이 보이지 않는다. */
export function useScopedSelection(
	scopeKey: string,
	visibleIds: readonly string[],
	transitioning: boolean,
): ScopedSelection {
	const [ids, setIds] = useState<ReadonlySet<string>>(() => new Set());
	const [prevKey, setPrevKey] = useState(scopeKey);
	if (prevKey !== scopeKey) {
		setPrevKey(scopeKey);
		setIds(new Set());
	}
	const selectedIds = useMemo(() => {
		if (transitioning || ids.size === 0) return new Set<string>();
		const shown = new Set(visibleIds);
		return new Set([...ids].filter((id) => shown.has(id)));
	}, [ids, visibleIds, transitioning]);
	return { selectedIds, setSelectedIds: setIds };
}
