// 본문 변환기(`doc-adapter` · `inline-adapter` · `table-adapter` · `media-adapter` · `footnotes`)가 함께 쓰는 TipTap JSON 모양과 속성 도구.

/** TipTap 마크 JSON. */
export interface TiptapMark {
	type: string;
	attrs?: Record<string, unknown>;
}

/** TipTap 노드 JSON. */
export interface TiptapNode {
	type: string;
	attrs?: Record<string, unknown>;
	text?: string;
	marks?: TiptapMark[];
	content?: TiptapNode[];
}

/** TipTap 문서 루트 JSON. */
export interface TiptapDoc {
	type: "doc";
	content: TiptapNode[];
}

/** 지정 키를 제외한 나머지 `attrs`를 뽑는다. */
export function extraAttrsOf(
	attrs: Record<string, unknown> | undefined,
	omit: readonly string[],
): Record<string, unknown> | null {
	if (!attrs) return null;
	const rest: Record<string, unknown> = {};
	for (const [k, v] of Object.entries(attrs)) {
		if (!omit.includes(k) && v !== undefined) rest[k] = structuredClone(v);
	}
	return Object.keys(rest).length > 0 ? rest : null;
}

/** TipTap `extraAttrs`와 기본 속성을 합쳐 Monti `Block.attrs`로 만든다. */
export function mergeExtraAttrs(base: Record<string, unknown>, extra: unknown): Record<string, unknown> | undefined {
	const merged: Record<string, unknown> =
		extra && typeof extra === "object"
			? { ...structuredClone(extra as Record<string, unknown>), ...base }
			: { ...base };
	return Object.keys(merged).length > 0 ? merged : undefined;
}
