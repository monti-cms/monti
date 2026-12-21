import {
	SourceDiff,
	type SourceDiffItem,
	SourceDiffMedia,
	SourceDiffTags,
	SourceDiffValue,
	SourceMedia,
	type SourceMediaItem,
	SourceTags,
} from "@monti-cms/ui";
import type { ReactNode } from "react";
import type { Field, MediaItem } from "../../../data/types.ts";
import { type SourceValueWords, sourceValueText } from "../model/source-value.ts";
import { diffWords } from "../model/text-diff.ts";

// 필드 타입별 원문 카드의 몸(전문) · 바뀜 비교를 `@monti-cms/ui`의 원문 비교 부품에 잇는다(태그 · 미디어 · 값 하나 · 텍스트).

function idList(value: unknown): string[] {
	if (typeof value === "string" && value !== "") return [value];
	if (Array.isArray(value)) return value.filter((item): item is string => typeof item === "string" && item !== "");
	return [];
}

function relationItems(ids: readonly string[], words: SourceValueWords): SourceDiffItem[] {
	return ids.map((id) => ({ key: id, label: words.entryTitles.get(id) ?? words.missingEntry }));
}

function mediaItemsOf(
	ids: readonly string[],
	mediaItems: ReadonlyMap<string, MediaItem>,
	words: SourceValueWords,
): SourceMediaItem[] {
	return ids.map((id) => {
		const item = mediaItems.get(id);
		const name = item?.filename ?? words.mediaNames.get(id) ?? words.missingMedia;
		const image = item?.mime_type.startsWith("image/") && item.url ? item.url : undefined;
		return image ? { key: id, name, image } : { key: id, name };
	});
}

export interface RichFieldSource {
	/** `미확인` 카드의 몸: 지금 원문의 전문. */
	detail: ReactNode;
	/** `바뀜` 카드의 비교. 원문이 바뀐 칸에만 있다. */
	diff?: ReactNode;
}

/** 필드 종류에 맞는 카드 전문 · 바뀜 비교를 만든다. */
export function buildRichFieldSource(input: {
	field: Field;
	state: "unseen" | "outdated";
	before: unknown;
	value: unknown;
	words: SourceValueWords;
	mediaItems: ReadonlyMap<string, MediaItem>;
	diffLabels: { before: string; after: string };
}): RichFieldSource {
	const { field, state, before, value, words, mediaItems, diffLabels } = input;
	const outdated = state === "outdated";
	const nowText = sourceValueText(field, value, words);
	const prevText = outdated ? sourceValueText(field, before, words) : "";

	if (field.type === "relation") {
		const now = relationItems(idList(value), words);
		return {
			detail: <SourceTags items={now} empty={words.empty} />,
			diff: outdated ? (
				<SourceDiffTags
					before={relationItems(idList(before), words)}
					after={now}
					labels={diffLabels}
					empty={words.empty}
				/>
			) : undefined,
		};
	}

	if (field.type === "media") {
		const now = mediaItemsOf(idList(value), mediaItems, words);
		return {
			detail: <SourceMedia items={now} empty={words.empty} />,
			diff: outdated ? (
				<SourceDiffMedia
					before={mediaItemsOf(idList(before), mediaItems, words)}
					after={now}
					labels={diffLabels}
					empty={words.empty}
				/>
			) : undefined,
		};
	}

	if (field.type === "boolean" || field.type === "select" || field.type === "date" || field.type === "number") {
		return {
			detail: nowText,
			diff: outdated ? (
				<SourceDiffValue before={prevText} after={nowText} numeric={field.type === "date" || field.type === "number"} />
			) : undefined,
		};
	}

	const diffParts =
		field.type === "text"
			? diffWords(prevText, nowText)
			: prevText === nowText
				? [{ text: nowText }]
				: [{ text: prevText, change: "removed" as const }, { text: " " }, { text: nowText, change: "added" as const }];
	return {
		detail: nowText,
		diff: outdated ? <SourceDiff parts={diffParts} labels={diffLabels} /> : undefined,
	};
}
