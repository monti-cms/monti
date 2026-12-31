import type {
	Block,
	Doc,
	Entry,
	In,
	PublicationState,
	Schema,
	TranslationCount,
	TranslationStatus,
} from "../../../data/types.ts";
import { localeName } from "../../../shared/i18n/format.ts";

// 번역 화면의 순수 계산: 원문 블록 찾기, 언어 메뉴 항목, 원문 칸의 저장한 비율, 확인한 항목 반영.

type BlockStatus = TranslationStatus["blocks"][number];
export type RemovedBlockStatus = TranslationStatus["removed_blocks"][number];

/** 상태를 갖는 원문 블록 하나와 지금의 원문 내용. */
export interface SourceUnit extends BlockStatus {
	block: Block;
}

/**
 * 원문 블록 하나만 담은 미리보기 문서(`바뀜` 카드의 이전 · 현재 원문, `원문 삭제` 카드). 본문 밖에 홀로 선 각주는 각주 자리가 없어
 * 그 글만 문단으로 보인다.
 */
export function previewDoc(block: Block): Doc {
	if (block.type !== "footnote") return { blocks: [block] };
	return { blocks: [{ id: block.id, type: "paragraph", content: block.content ?? [] }] };
}

/** 블록 트리의 모든 블록을 `id`로(컨테이너와 그 안의 블록 포함). */
export function blocksById(blocks: readonly Block[], found = new Map<string, Block>()): Map<string, Block> {
	for (const block of blocks) {
		found.set(block.id, block);
		blocksById(block.children ?? [], found);
	}
	return found;
}

/** 원문 블록 `id`마다 이어진 번역 블록 `id`. */
export type BlockLinks = Readonly<Record<string, string>>;

/** 원문 글의 이어진 블록. */
export const NO_LINKS: BlockLinks = {};

export const blockLinksOf = ({ blocks }: Pick<TranslationStatus, "blocks">): BlockLinks =>
	Object.fromEntries(blocks.flatMap(({ id, link }) => (link === undefined ? [] : [[id, link]])));

/** 본문의 모든 블록 `id`(컨테이너 포함). */
export const blockIdSet = (doc: Doc | undefined): ReadonlySet<string> => new Set(blocksById(doc?.blocks ?? []).keys());

/**
 * 서버가 준 상태의 차례대로 원문 블록을 찾는다. 어느 블록이 상태를 갖는지는 서버만 정한다. 원문과 상태를 따로 읽는
 * 사이에 원문에서 지워진 블록은 뺀다.
 */
export function sourceUnits(source: Doc | undefined, statuses: readonly BlockStatus[]): SourceUnit[] {
	const blocks = blocksById(source?.blocks ?? []);
	return statuses.flatMap((status) => {
		const block = blocks.get(status.id);
		return block === undefined ? [] : [{ ...status, block }];
	});
}

interface LocaleItem {
	code: string;
	name: string;
	/** 이 글의 그 언어 발행 상태. 없으면 아직 글에 없는 언어다. */
	status?: PublicationState;
	outdated?: number;
}

/** 사이트 언어 차례로, 글에 있는 언어는 발행 상태와 바뀐 곳의 수를 함께 담은 언어 메뉴 항목. */
export function localeItems(
	siteLocales: Schema["locales"],
	entryLocales: Entry["locales"],
	counts: readonly Pick<TranslationCount, "locale" | "outdated_count">[],
): LocaleItem[] {
	return siteLocales.map((code) => ({
		code,
		name: localeName(code, code),
		status: entryLocales[code],
		outdated: counts.find((count) => count.locale === code)?.outdated_count,
	}));
}

const DEFAULT_SPLIT_RATIO = 0.5;

/** 저장해 둔 원문 칸의 몫. 없거나 유한한 수가 아니면 반이다. */
export function parseSplitRatio(stored: string | null): number {
	if (stored === null || stored.trim() === "") return DEFAULT_SPLIT_RATIO;
	const ratio = Number(stored);
	return Number.isFinite(ratio) ? ratio : DEFAULT_SPLIT_RATIO;
}

/** 한 번에 확인하는 필드나 블록. */
export type StatusChange = Pick<In<"translationStatus", "update">, "fields" | "blocks">;

/** 방금 확인한 항목만 응답의 것으로 바꾼다. 다른 블록의 응답이 늦게 와도 그사이 확인한 것을 되돌리지 않는다. */
export function withConfirmed(
	held: TranslationStatus,
	answer: TranslationStatus,
	{ fields = {}, blocks = {} }: StatusChange,
): TranslationStatus {
	const confirmed = Object.entries(answer.fields).filter(([key]) => Object.hasOwn(fields, key));
	const answered = new Map(answer.blocks.map((block) => [block.id, block]));
	// 원문 삭제 기록은 응답으로 덮지 않는다: 방금 지운 기록과, 방금 다른 원문과 이은 번역 블록의 기록만 뺀다.
	const claimed = new Set(Object.values(blocks).flatMap((change) => (change && "link" in change ? [change.link] : [])));
	const removed_blocks = held.removed_blocks.filter(
		({ id, link }) => !(Object.hasOwn(blocks, id) && blocks[id] === null) && !claimed.has(link),
	);
	return {
		...held,
		fields: { ...held.fields, ...Object.fromEntries(confirmed) },
		blocks: held.blocks.map((block) => (Object.hasOwn(blocks, block.id) ? (answered.get(block.id) ?? block) : block)),
		removed_blocks,
	};
}
