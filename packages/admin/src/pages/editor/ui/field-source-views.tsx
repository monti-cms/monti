import { Icon, SourceDiff } from "@monti-cms/ui";
import { ArrowRight, FileText } from "lucide-react";
import type { ReactNode } from "react";
import type { Field, MediaItem } from "../../../data/types.ts";
import { type SourceValueWords, sourceValueText } from "../model/source-value.ts";
import { diffWords } from "../model/text-diff.ts";

// 필드 타입별 원문 미리보기 · 전문 · 바뀜 비교 조각(태그 칩 · 미디어 썸네일 · 참/거짓 · 날짜/선택 · 텍스트).

// 칩 모양은 `SourceDiff`와 같다: 지운 값은 옅은 위험 면에 취소선, 더한 값은 고른 면에 굵은 본 글자.
const CHIP_BASE =
	"inline-flex min-w-0 max-w-full items-center gap-1 overflow-hidden rounded-mark border px-1.5 py-0.5 text-type-caption";
const CHIP = `${CHIP_BASE} border-line-soft bg-fill text-ink`;
const CHIP_REMOVED = `${CHIP_BASE} border-danger-line bg-danger-soft text-danger line-through`;
const CHIP_ADDED = `${CHIP_BASE} border-line-soft bg-selected font-semibold text-ink`;

function idList(value: unknown): string[] {
	if (typeof value === "string" && value !== "") return [value];
	if (Array.isArray(value)) return value.filter((item): item is string => typeof item === "string" && item !== "");
	return [];
}

function relationLabel(id: string, words: SourceValueWords): string {
	return words.entryTitles.get(id) ?? words.missingEntry;
}

function TagChipList({ ids, words, limit }: { ids: readonly string[]; words: SourceValueWords; limit?: number }) {
	if (ids.length === 0) return <span className="text-ink-soft">{words.empty}</span>;
	const shown = limit ? ids.slice(0, limit) : ids;
	const extra = ids.length - shown.length;
	return (
		<span className="flex min-w-0 max-w-full flex-wrap items-center gap-1">
			{shown.map((id) => (
				<span key={id} className={CHIP}>
					<span className="min-w-0 truncate">{relationLabel(id, words)}</span>
				</span>
			))}
			{extra > 0 ? <span className={CHIP}>+{extra}</span> : null}
		</span>
	);
}

function TagChipDiff({
	before,
	after,
	words,
}: {
	before: readonly string[];
	after: readonly string[];
	words: SourceValueWords;
}) {
	const beforeSet = new Set(before);
	const afterSet = new Set(after);
	const kept = after.filter((id) => beforeSet.has(id));
	const removed = before.filter((id) => !afterSet.has(id));
	const added = after.filter((id) => !beforeSet.has(id));
	return (
		<div className="flex flex-wrap items-center gap-1.5 rounded-control border border-line-soft bg-block p-2.5">
			{kept.map((id) => (
				<span key={`k-${id}`} className={CHIP}>
					{relationLabel(id, words)}
				</span>
			))}
			{removed.map((id) => (
				<span key={`r-${id}`} className={CHIP_REMOVED}>
					− {relationLabel(id, words)}
				</span>
			))}
			{added.map((id) => (
				<span key={`a-${id}`} className={CHIP_ADDED}>
					+ {relationLabel(id, words)}
				</span>
			))}
			{kept.length + removed.length + added.length === 0 ? <span className="text-ink-soft">{words.empty}</span> : null}
		</div>
	);
}

function MediaMiniBadge({
	id,
	mediaItems,
	words,
	tone = "normal",
}: {
	id: string;
	mediaItems: ReadonlyMap<string, MediaItem>;
	words: SourceValueWords;
	tone?: "normal" | "removed" | "added";
}) {
	const item = mediaItems.get(id);
	const name = item?.filename ?? words.mediaNames.get(id) ?? words.missingMedia;
	const isImage = item?.mime_type.startsWith("image/") ?? false;
	const style = tone === "removed" ? CHIP_REMOVED : tone === "added" ? CHIP_ADDED : CHIP;
	return (
		<span className={style}>
			{isImage && item?.url ? (
				<img src={item.url} alt="" className="h-4 w-5 flex-none rounded-mark object-cover" />
			) : (
				<Icon icon={FileText} size="sm" />
			)}
			<span className="min-w-0 truncate">{name}</span>
		</span>
	);
}

function MediaPreview({
	ids,
	mediaItems,
	words,
	limit,
}: {
	ids: readonly string[];
	mediaItems: ReadonlyMap<string, MediaItem>;
	words: SourceValueWords;
	limit?: number;
}) {
	if (ids.length === 0) return <span className="text-ink-soft">{words.empty}</span>;
	const shown = limit ? ids.slice(0, limit) : ids;
	const extra = ids.length - shown.length;
	return (
		<span className="flex min-w-0 max-w-full flex-wrap items-center gap-1">
			{shown.map((id) => (
				<MediaMiniBadge key={id} id={id} mediaItems={mediaItems} words={words} />
			))}
			{extra > 0 ? <span className={CHIP}>+{extra}</span> : null}
		</span>
	);
}

function ChipTransition({ before, after }: { before: string; after: string }) {
	return (
		<div className="flex flex-wrap items-center gap-1.5 rounded-control border border-line-soft bg-block p-2.5">
			<span className={CHIP_REMOVED}>{before}</span>
			<Icon icon={ArrowRight} size="sm" />
			<span className={CHIP_ADDED}>{after}</span>
		</div>
	);
}

export interface RichFieldSource {
	preview: ReactNode;
	detail?: ReactNode;
	diff?: ReactNode;
}

/** 필드 종류에 맞는 1줄 미리보기 · 카드 전문 · 바뀜 비교를 만든다. */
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
	const nowText = sourceValueText(field, value, words);
	const prevText = state === "outdated" ? sourceValueText(field, before, words) : "";

	if (field.type === "relation") {
		const nowIds = idList(value);
		const prevIds = idList(before);
		return {
			preview: <TagChipList ids={nowIds} words={words} limit={3} />,
			detail: <TagChipList ids={nowIds} words={words} />,
			diff: state === "outdated" ? <TagChipDiff before={prevIds} after={nowIds} words={words} /> : undefined,
		};
	}

	if (field.type === "media") {
		const nowIds = idList(value);
		const prevIds = idList(before);
		return {
			preview: <MediaPreview ids={nowIds} mediaItems={mediaItems} words={words} limit={2} />,
			detail: <MediaPreview ids={nowIds} mediaItems={mediaItems} words={words} />,
			diff:
				state === "outdated" ? (
					<div className="flex flex-wrap items-center gap-1.5 rounded-control border border-line-soft bg-block p-2.5">
						{prevIds.length > 0 ? (
							prevIds.map((id) => (
								<MediaMiniBadge key={`p-${id}`} id={id} mediaItems={mediaItems} words={words} tone="removed" />
							))
						) : (
							<span className={CHIP_REMOVED}>{words.empty}</span>
						)}
						<Icon icon={ArrowRight} size="sm" />
						{nowIds.length > 0 ? (
							nowIds.map((id) => (
								<MediaMiniBadge key={`n-${id}`} id={id} mediaItems={mediaItems} words={words} tone="added" />
							))
						) : (
							<span className={CHIP_ADDED}>{words.empty}</span>
						)}
					</div>
				) : undefined,
		};
	}

	if (field.type === "boolean" || field.type === "select" || field.type === "date") {
		const chip = (
			<span className={field.type === "date" ? `${CHIP} tabular-nums` : CHIP}>
				<span className="min-w-0 truncate">{nowText}</span>
			</span>
		);
		return {
			preview: chip,
			detail: chip,
			diff: state === "outdated" ? <ChipTransition before={prevText} after={nowText} /> : undefined,
		};
	}

	const diffParts =
		field.type === "text"
			? diffWords(prevText, nowText)
			: prevText === nowText
				? [{ text: nowText }]
				: [{ text: prevText, change: "removed" as const }, { text: " " }, { text: nowText, change: "added" as const }];
	return {
		preview: nowText,
		diff: state === "outdated" ? <SourceDiff parts={diffParts} labels={diffLabels} /> : undefined,
	};
}
