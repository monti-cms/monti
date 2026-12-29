import type { Block } from "@monti-cms/core";

/** 각주 이름으로 그대로 적어도 다시 같은 이름으로 읽히는 `id`. */
const PLAIN_LABEL = /^[\p{L}\p{N}_-]{1,100}$/u;

/** Markdown은 각주 이름의 대소문자를 구분하지 않는다. */
const normalize = (label: string): string => label.toLowerCase().toUpperCase();

function footnoteIds(blocks: readonly Block[]): string[] {
	return blocks.flatMap(({ type, id, children = [] }) => [
		...(type === "footnote" ? [id] : []),
		...footnoteIds(children),
	]);
}

/** 각주의 `id`마다 문서에 적을 이름. 그대로 적을 수 없거나 이름이 겹치는 것에는 `fn-1`, `fn-2`, …를 준다. */
export function footnoteLabels(blocks: readonly Block[]): Map<string, string> {
	const ids = footnoteIds(blocks);
	const labels = new Map<string, string>();
	const taken = new Set<string>();
	for (const id of ids) {
		if (!PLAIN_LABEL.test(id) || taken.has(normalize(id))) continue;
		labels.set(id, id);
		taken.add(normalize(id));
	}
	let count = 0;
	for (const id of ids) {
		if (labels.has(id)) continue;
		do count += 1;
		while (taken.has(normalize(`fn-${count}`)));
		labels.set(id, `fn-${count}`);
	}
	return labels;
}
