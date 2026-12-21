import { useEffect, useMemo, useRef, useState } from "react";
import type { Doc, Entry, TranslationStatus } from "../../../data/types.ts";
import { blocksById } from "../model/translation-model.ts";
import { type BlockPlaceholder, hasBlockContent, type PendingLinks } from "../model/translation-skeleton.ts";
import { removePendingTargets, restorePendingLinks, takePendingTarget, usePendingLinks } from "./pending-links.ts";
import type { useTranslationStatus } from "./use-translation-status.ts";

interface UsePendingPairsInput {
	/** 지금 연 번역 작업본. 원문 글이면 없다. */
	translation: Entry | null;
	status: TranslationStatus | undefined;
	/** 편집 중인 번역 본문의 블록 `id`. */
	draftBlockIds: ReadonlySet<string>;
	/** 마지막으로 저장한 번역 본문. */
	savedBody: Doc | undefined;
	confirmBlocks: ReturnType<typeof useTranslationStatus>["confirmBlocks"];
}

const unseenOf = (status: TranslationStatus | undefined) =>
	new Set((status?.blocks ?? []).filter((block) => block.status === "unseen").map((block) => block.id));

/**
 * 번역을 시작할 때 비워 둔 번역 블록과 원문 블록의 쌍. 원문이 아직 미확인이고 번역 블록이 본문에 있는 동안만 살아 있다.
 * 비어 있는 동안 원문을 자리 표시로 보이고, 글을 써서 저장하면 `연결`을 누르지 않아도 그 원문과 잇는다.
 */
export function usePendingPairs({
	translation,
	status,
	draftBlockIds,
	savedBody,
	confirmBlocks,
}: UsePendingPairsInput) {
	const { id = "", locale = "" } = translation ?? {};
	const links = usePendingLinks(id, locale);
	const unseen = useMemo(() => unseenOf(status), [status]);

	/** 살아 있는 쌍: 원문 블록 `id` → 번역 블록 `id`. */
	const pairs = useMemo(() => {
		const found = new Map<string, string>();
		for (const [target, { sourceId }] of Object.entries(links)) {
			if (draftBlockIds.has(target) && unseen.has(sourceId)) found.set(sourceId, target);
		}
		return found;
	}, [links, draftBlockIds, unseen]);

	const placeholders = useMemo(() => {
		const found = new Map<string, BlockPlaceholder>();
		for (const target of pairs.values()) {
			const placeholder = links[target];
			if (placeholder) found.set(target, placeholder);
		}
		return found;
	}, [pairs, links]);

	// 저장한 본문을 기준으로, 원문을 이미 확인했거나 번역 블록이 지워진 쌍은 버리고 글을 쓴 쌍은 한 번에 잇는다.
	const sent = useRef(new Set<string>());
	const confirmRef = useRef(confirmBlocks);
	confirmRef.current = confirmBlocks;
	useEffect(() => {
		if (!status || !savedBody || id === "") return;
		const saved = blocksById(savedBody.blocks);
		const gone: string[] = [];
		const filled: Record<string, { link: string }> = {};
		for (const [target, { sourceId }] of Object.entries(links)) {
			const block = saved.get(target);
			if (!unseen.has(sourceId) || !block) gone.push(target);
			else if (hasBlockContent(block) && !sent.current.has(`${sourceId}:${target}`))
				filled[sourceId] = { link: target };
		}
		const linked = Object.entries(filled);
		removePendingTargets(id, locale, [...gone, ...linked.map(([, { link }]) => link)]);
		if (linked.length === 0) return;
		for (const [sourceId, { link }] of linked) sent.current.add(`${sourceId}:${link}`);
		confirmRef.current(filled);
	}, [status, savedBody, links, unseen, id, locale]);

	// 덮어쓴 것을 되돌린 쌍은, 되돌린 빈 블록이 저장되고 원문이 미확인으로 돌아온 것이 보인 뒤에 되살린다. 먼저 되살리면 위에서 버려진다.
	const [undone, setUndone] = useState<PendingLinks>({});
	useEffect(() => {
		if (!savedBody) return;
		const saved = blocksById(savedBody.blocks);
		const back = Object.entries(undone).filter(([target, { sourceId }]) => {
			const block = saved.get(target);
			return unseen.has(sourceId) && block !== undefined && !hasBlockContent(block);
		});
		if (back.length === 0) return;
		restorePendingLinks(id, locale, Object.fromEntries(back));
		const done = new Set(back.map(([target]) => target));
		setUndone((held) => Object.fromEntries(Object.entries(held).filter(([target]) => !done.has(target))));
	}, [undone, savedBody, unseen, id, locale]);

	return {
		/** 원문 블록 `id` → 아직 잇지 않은 번역 블록 `id`. */
		pendingPairs: pairs,
		placeholders,
		pendingTargetOf: (sourceId: string) => pairs.get(sourceId),
		/** 번역 블록의 쌍을 버리고, 되돌릴 때 되살릴 값을 돌려준다. */
		takePending: (targetId: string) => takePendingTarget(id, locale, targetId),
		/** 덮어쓰기를 되돌려 다시 빈 번역 블록의 쌍을 되살린다. */
		restorePending: (targetId: string, link: BlockPlaceholder) => setUndone((held) => ({ ...held, [targetId]: link })),
	};
}
