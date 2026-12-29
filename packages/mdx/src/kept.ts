import { KEPT, KEPT_HTML, MAX_BLOCK_DEPTH } from "./constants.ts";
import type { KeptBlock } from "./types.ts";
import { isRecord, type Value } from "./values.ts";

/** 원문 맨 앞의 컴포넌트(`<Tweet`, `<UI.Box`)나 지시자(`:::chart`) 이름. */
const NAME = /^\s*(?:<([\p{Lu}$_][\p{ID_Continue}$.:-]*)|:+([\p{ID_Start}][\p{ID_Continue}-]*))/u;

const KINDS = new Map<unknown, KeptBlock["kind"]>([
	[KEPT, "mdx"],
	[KEPT_HTML, "html"],
]);

/** `content`의 글자만 이은 것. 줄바꿈 인라인은 `\n`이다. */
export function textOf(content: unknown): string {
	if (!Array.isArray(content)) return "";
	return content
		.map((node) => (node?.type === "hardBreak" ? "\n" : typeof node?.text === "string" ? node.text : ""))
		.join("");
}

/** 원문을 보존한 `codeBlock`이면 그 원문의 종류. 언어 이름만 같은 일반 코드 블록은 `undefined`다. */
export function keptKindOf(block: Value): KeptBlock["kind"] | undefined {
	if (block.type !== "codeBlock" || !isRecord(block.attrs) || block.attrs.kept !== true) return undefined;
	return KINDS.get(block.attrs.language);
}

function collect(blocks: unknown, depth: number, found: KeptBlock[]): void {
	if (!Array.isArray(blocks) || depth > MAX_BLOCK_DEPTH) return;
	for (const block of blocks) {
		if (!isRecord(block)) continue;
		const kind = keptKindOf(block);
		if (kind !== undefined && typeof block.id === "string") {
			const raw = textOf(block.content);
			const name = kind === "mdx" ? NAME.exec(raw) : null;
			found.push({ blockId: block.id, kind, name: name?.[1] ?? name?.[2] ?? null, raw });
		}
		collect(block.children, depth + 1, found);
	}
}

/** 본문에 원문 그대로 보존된 블록을 문서 순서대로 모은다. 비정상 구조와 32단계보다 깊은 곳은 건너뛴다. */
export function findKeptBlocks(doc: unknown): KeptBlock[] {
	const found: KeptBlock[] = [];
	if (isRecord(doc)) collect(doc.blocks, 1, found);
	return found;
}
