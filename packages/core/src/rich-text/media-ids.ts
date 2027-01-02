import { mediaReferenceIds } from "../rules";

function recordOf(value: unknown): Record<string, unknown> | undefined {
	return typeof value === "object" && value !== null && !Array.isArray(value)
		? (value as Record<string, unknown>)
		: undefined;
}

/** 실제 블록의 attrs와 children만 순회한다. 올바르지 않은 기존 배열·객체를 무시하고 문자열 ID를 한 번씩 모은다. */
export function mediaIdsOf(doc: unknown): Set<string> {
	const ids = new Set<string>();
	const pending = [recordOf(doc)?.blocks];
	while (pending.length > 0) {
		const list = pending.pop();
		if (!Array.isArray(list)) continue;
		for (const value of list) {
			const block = recordOf(value);
			if (block === undefined) continue;
			for (const id of mediaReferenceIds(block.attrs)) ids.add(id);
			if (Array.isArray(block.children)) pending.push(block.children);
		}
	}
	return ids;
}
