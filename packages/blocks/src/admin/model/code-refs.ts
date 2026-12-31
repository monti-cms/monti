import type {
	AtomicBodyEdit,
	BodyDiagnoseContext,
	BodyDiagnostic,
	BodyRange,
	EditorBodySession,
} from "@monti-cms/admin";
import type { Block, Doc } from "@monti-cms/core";
import { ensureAnchor, removeAnchor } from "../../code/anchors";
import { blocksWithin, codeBlocksByRef, inlineGroups, refTarget, resolveCodeRef } from "../../code/links";
import { codeOf } from "../../code/shape";
import type { CodeRefBlock, CodeRefTarget, Inline, ResolvedCodeRef } from "../../code/types";
import { type CodeDraft, changedBlock, readDraft } from "./code-draft";
import type { CodeLines } from "./code-lines";

// 본문의 코드 연결(`codeRef`)이 어디에 닿는지 읽고, 글과 코드 줄의 이름(`anchor`)을 한 번에 잇고 푸는 계산.

export const CODE_REF = "codeRef";

type BlockLinks = EditorBodySession["blockLinks"];
type Attrs = Readonly<Record<string, unknown>>;
/** 고치는 데 필요한 본문. */
type Body = Pick<EditorBodySession, "doc" | "blockLinks" | "marksOf">;

const known = new WeakMap<Doc, { links: BlockLinks; blocks: ReadonlyMap<string, CodeRefBlock> }>();

/** 연결이 부를 수 있는 코드 블록들. 연결마다 묻지만 문서가 같으면 한 번만 읽는다. */
function refBlocks(doc: Doc, links: BlockLinks): ReadonlyMap<string, CodeRefBlock> {
	const held = known.get(doc);
	if (held && held.links === links) return held.blocks;
	const blocks = codeBlocksByRef(doc, { blockLinks: links });
	known.set(doc, { links, blocks });
	return blocks;
}

/** 연결이 닿는 코드 줄. 끊겼거나 아직 모르면 `null`이다. */
export const reachOf = ({ doc, blockLinks }: Pick<Body, "doc" | "blockLinks">, attrs: Attrs): ResolvedCodeRef | null =>
	resolveCodeRef(refBlocks(doc, blockLinks), refTarget(attrs));

/** 끊긴 연결인지. 번역 글의 이어진 블록을 아직 읽지 못했으면 끊겼다고 하지 않는다. */
export const isBrokenRef = (body: Pick<Body, "doc" | "blockLinks">, attrs: Attrs): boolean =>
	body.blockLinks !== undefined && reachOf(body, attrs) === null;

export const codeBlockIn = (doc: Doc, id: string): Block | undefined =>
	blocksWithin(doc.blocks).find((block) => block.type === "codeBlock" && block.id === id);

const isSameSpot = (a: CodeRefTarget, b: CodeRefTarget) => a.block === b.block && a.anchor === b.anchor;

/** `range`의 연결을 바꾸면 아무 글도 가리키지 않게 되는 코드 줄들. 이어진 블록을 아직 모르면 남길지 알 수 없어 비워 둔다. */
function orphansOf(body: Body, range: BodyRange): CodeRefTarget[] {
	if (body.blockLinks === undefined) return [];
	const reached = body.marksOf(CODE_REF).flatMap(({ from, to, attrs }) => {
		const spot = reachOf(body, attrs);
		return spot ? [{ spot, isGone: range.from <= from && to <= range.to }] : [];
	});
	const kept = reached.filter(({ isGone }) => !isGone);
	return reached
		.filter(({ isGone, spot }) => isGone && !kept.some((each) => isSameSpot(each.spot, spot)))
		.map(({ spot }) => spot);
}

const draftOf = (block: Block): CodeDraft => readDraft(block, codeOf(block.content ?? []));

/** 코드 줄들에서 이름을 뺀 블록들. 표기(`// @line anchor`)로 적은 이름은 사람이 적은 글이라 그대로 둔다. */
function withoutAnchors(doc: Doc, spots: readonly CodeRefTarget[]): NonNullable<AtomicBodyEdit["codeBlocks"]> {
	return [...new Set(spots.map(({ block }) => block))].flatMap((id) => {
		const block = codeBlockIn(doc, id);
		const draft = block && draftOf(block);
		if (!draft || draft.isRaw) return [];
		const own = spots.filter((spot) => spot.block === id);
		return [
			{ id, attrs: { lines: own.reduce((lines, { anchor }) => removeAnchor(lines, anchor), draft.source.lines) } },
		];
	});
}

/** `block`의 새 줄에 쓰면 끊긴 연결이 엉뚱하게 이어지는 이름들. */
function reservedIn(body: Body, block: string): string[] {
	const blocks = refBlocks(body.doc, body.blockLinks);
	return body
		.marksOf(CODE_REF)
		.map(({ attrs }) => refTarget(attrs))
		.filter((ref) => (blocks.get(ref.block)?.id ?? (body.blockLinks ? null : block)) === block)
		.map(({ anchor }) => anchor);
}

/** 연결할 코드 줄들. 줄은 표기를 푼 코드에서 센다. */
export interface LinkTarget {
	block: string;
	draft: CodeDraft;
	lines: CodeLines;
	allowedCodeMarks: readonly string[];
}

/** 글 `range`를 코드 줄에 잇는 한 번의 변경. 그 글이 전에 가리키던 줄은 다른 글이 가리키지 않으면 이름을 뺀다. */
export function linkEdit(body: Body, range: BodyRange, target: LinkTarget): AtomicBodyEdit {
	const { block, draft, allowedCodeMarks } = target;
	const before = draft.source.lines;
	const { id: anchor, lines } = ensureAnchor(before, target.lines, reservedIn(body, block));
	const orphans = orphansOf(body, range).filter((spot) => !isSameSpot(spot, { block, anchor }));
	const own = orphans.filter((spot) => spot.block === block);
	const next = own.reduce((kept, spot) => removeAnchor(kept, spot.anchor), lines);
	const isChanged = own.length > 0 || lines.length > before.length;
	return {
		codeBlocks: [
			...(isChanged ? [{ id: block, ...changedBlock(draft, allowedCodeMarks, { lines: next }) }] : []),
			...withoutAnchors(
				body.doc,
				orphans.filter((spot) => spot.block !== block),
			),
		],
		mark: { type: CODE_REF, ...range, attrs: { block, anchor } },
	};
}

/** 글 `range`의 연결을 푸는 한 번의 변경. 가리키던 줄은 다른 글이 가리키지 않으면 이름을 뺀다. */
export const unlinkEdit = (body: Body, range: BodyRange): AtomicBodyEdit => ({
	codeBlocks: withoutAnchors(body.doc, orphansOf(body, range)),
	mark: { type: CODE_REF, ...range, attrs: null },
});

/** 글 한 줄기에서 끊긴 연결마다의 글자. 굵게 같은 서식으로 조각이 나뉘어도 같은 곳을 가리키며 이어져 있으면 하나로 합친다. */
function brokenRuns(group: readonly Inline[], blocks: ReadonlyMap<string, CodeRefBlock>): string[] {
	const runs: { ref: CodeRefTarget | null; text: string }[] = [];
	for (const part of group) {
		const mark = part.type === "text" ? part.marks?.find(({ type }) => type === CODE_REF) : undefined;
		const ref = mark ? refTarget(mark) : null;
		const text = part.type === "text" ? part.text : "";
		const last = runs.at(-1);
		if (ref && last?.ref && isSameSpot(last.ref, ref)) last.text += text;
		else runs.push({ ref, text });
	}
	return runs.filter(({ ref }) => ref !== null && resolveCodeRef(blocks, ref) === null).map(({ text }) => text.trim());
}

/** 본문의 끊긴 코드 연결들. 번역 글의 이어진 블록을 다 읽기 전에는 묻지 않는다. */
export function brokenRefIssues({ doc, blockLinks, blockLinksLoaded }: BodyDiagnoseContext): BodyDiagnostic[] {
	if (!blockLinksLoaded) return [];
	const blocks = refBlocks(doc, blockLinks);
	return blocksWithin(doc.blocks).flatMap((block) =>
		inlineGroups(block)
			.flatMap((group) => brokenRuns(group, blocks))
			.map((phrase, index) => ({
				id: `${block.id}:${index}`,
				label: phrase || "끊긴 코드 연결",
				...(phrase ? { tag: "끊긴 코드 연결" } : {}),
				tone: "warning" as const,
				blockId: block.id,
				warnOnPublish: true,
			})),
	);
}
