import { useState } from "react";

/** 펼친 조건부 필드들. 패널에 조건부 필드나 그 안의 것이 열리면 저절로 펼치고, 그 뒤에는 사용자가 접을 수 있다. */
export function useExpandedFields(collection: string, openPath: string | undefined) {
	const idOf = (path: string) => `${collection}/${path.split(".")[0]}`;
	const opened = openPath === undefined ? undefined : `${collection}/${openPath}`;
	const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
	const [seen, setSeen] = useState<string | undefined>(undefined);
	if (seen !== opened) {
		setSeen(opened);
		if (openPath !== undefined) setExpanded(new Set([...expanded, idOf(openPath)]));
	}
	return {
		has: (field: string) => expanded.has(idOf(field)),
		expand: (path: string) => setExpanded(new Set([...expanded, idOf(path)])),
		toggle: (field: string) => {
			const next = new Set(expanded);
			if (!next.delete(idOf(field))) next.add(idOf(field));
			setExpanded(next);
		},
	};
}
