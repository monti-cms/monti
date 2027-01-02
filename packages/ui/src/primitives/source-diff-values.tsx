import { FileText } from "lucide-react";
import type { ReactNode } from "react";
import { useUiMessages } from "../lib/i18n.tsx";
import { cn } from "../lib/utils.ts";
import { Icon } from "./icon.tsx";

// 글이 아닌 원문 값의 비교와 미리보기. 줄 이름 · 테두리 · 선 · 화살표 없이 원문 카드의 `fill` 우물 안에 선다(`SourceDiff`와 같은 색).
// 지운 값은 옅은 위험 면(`danger-soft`)에 취소선, 더한 값은 `fill-hover` 면에 굵은 본 글자다. 그대로인 값은 흐리게 물러난다.
// 이전과 지금을 두 줄로 나누지 않고 한 묶음에 섞는다(Monti 제안의 `MultiSelect` · `FileRow`와 같은 문법).

/** 태그 · 여러 참조의 값 하나. `key`로 이전과 지금을 맞춘다. */
export interface SourceDiffItem {
	key: string;
	label: ReactNode;
}

/** 미디어 하나. `key`로 이전과 지금을 맞춘다. */
export interface SourceMediaItem {
	key: string;
	name: string;
	/** 이미지면 그림 주소. 없으면 파일 아이콘이 선다. */
	image?: string;
}

type Tone = "plain" | "kept" | "removed" | "added";

/**
 * 이전과 지금을 한 묶음으로 합친다. 지금 차례를 따르고, 지운 값은 이전에 놓였던 자리에 끼운다.
 * 같은 자리에서 바뀌면 지운 값이 더한 값 앞에 선다. 값마다 한 번만 선다.
 */
function mergeChanges<T extends { key: string }>(before: readonly T[], after: readonly T[]) {
	const afterKeys = new Set(after.map((item) => item.key));
	const beforeKeys = new Set(before.map((item) => item.key));
	const merged: { item: T; tone: Tone }[] = [];
	let cursor = 0;
	/** 이전 값을 `until`까지(없으면 남은 지운 값이 끝날 때까지) 넘기며 지운 값을 내놓는다. */
	const flush = (until?: string) => {
		while (cursor < before.length) {
			const item = before[cursor] as T;
			if (until === undefined && afterKeys.has(item.key)) return;
			cursor += 1;
			if (item.key === until) return;
			if (!afterKeys.has(item.key)) merged.push({ item, tone: "removed" });
		}
	};
	for (const item of after) {
		const kept = beforeKeys.has(item.key);
		flush(kept ? item.key : undefined);
		merged.push({ item, tone: kept ? "kept" : "added" });
	}
	for (const item of before.slice(cursor)) if (!afterKeys.has(item.key)) merged.push({ item, tone: "removed" });
	return merged;
}

const CHIP = "inline-flex min-h-6.5 min-w-0 max-w-full items-center rounded-mark px-2 py-0.5 text-type-caption";
const CHIP_LOOK: Record<Tone, string> = {
	/** 미리보기의 값. */
	plain: "bg-popover text-ink",
	/** 남은 값. 바뀐 값이 먼저 보이게 흐리다. */
	kept: "bg-popover text-ink-soft opacity-60",
	removed: "bg-danger-soft text-danger line-through",
	added: "bg-fill-hover font-semibold text-ink",
};

function changeOf(tone: Tone) {
	return tone === "removed" || tone === "added" ? tone : undefined;
}

/** 칩 묶음. 6px 사이로 줄을 바꿔 쌓인다. 없으면 `없음` 글이 선다. */
function ChipCloud({
	slot,
	items,
	empty,
}: {
	slot: string;
	items: readonly { item: SourceDiffItem; tone: Tone }[];
	empty: ReactNode;
}) {
	return (
		<div data-slot={slot} className="flex min-w-0 flex-wrap items-center gap-1.5 font-sans">
			{items.length === 0 ? <span className="text-ink-soft text-type-caption">{empty}</span> : null}
			{items.map(({ item, tone }) => (
				<span key={item.key} data-slot="source-chip" data-change={changeOf(tone)} className={cn(CHIP, CHIP_LOOK[tone])}>
					<span className="wrap-anywhere min-w-0">{item.label}</span>
				</span>
			))}
		</div>
	);
}

export interface SourceDiffTagsProps {
	/** 확인했던 원문의 값들. */
	before: readonly SourceDiffItem[];
	/** 지금 원문의 값들. */
	after: readonly SourceDiffItem[];
	/** 값이 하나도 없을 때의 글. 기본 `없음`. */
	empty?: ReactNode;
}

/** 태그 · 여러 참조의 비교. 한 칩 묶음에 남은 값(흐림), 지운 값(취소선), 더한 값(굵게)을 섞는다. */
export function SourceDiffTags(inputProps: SourceDiffTagsProps) {
	const uiText = useUiMessages();
	const { before, after, empty = uiText.none } = inputProps;

	return <ChipCloud slot="source-diff-tags" empty={empty} items={mergeChanges(before, after)} />;
}

export interface SourceDiffValueProps {
	/** 확인했던 값(참/거짓 · 선택 · 날짜 · 숫자의 보이는 글). */
	before: ReactNode;
	/** 지금 값. */
	after: ReactNode;
	/** 날짜 · 숫자처럼 자릿수를 맞춰 읽는 값. */
	numeric?: boolean;
}

/** 값 하나의 비교. 한 줄에 지운 값과 더한 값을 나란히 둔다. */
export function SourceDiffValue({ before, after, numeric = false }: SourceDiffValueProps) {
	return (
		<div
			data-slot="source-diff-value"
			className={cn("flex flex-wrap items-center gap-1.5 font-sans text-ink text-type-body", numeric && "tabular-nums")}
		>
			<del
				data-slot="source-diff-removed"
				className="rounded-mark bg-danger-soft px-1.5 py-0.5 text-danger line-through"
			>
				{before}
			</del>
			<ins
				data-slot="source-diff-added"
				className="rounded-mark bg-fill-hover px-1.5 py-0.5 font-semibold text-ink no-underline"
			>
				{after}
			</ins>
		</div>
	);
}

/** 미디어 한 줄: 32px 그림(없으면 파일 아이콘)과 말줄임한 이름. */
function MediaLine({ item, tone }: { item: SourceMediaItem; tone: Tone }) {
	return (
		<span data-slot="source-media" data-change={changeOf(tone)} className="flex min-w-0 items-center gap-2.5">
			<span
				className={cn(
					"flex size-8 flex-none items-center justify-center overflow-hidden rounded-mark bg-current/10",
					tone === "removed" && "opacity-40",
				)}
			>
				{item.image ? (
					<img src={item.image} alt="" className="size-full object-cover" />
				) : (
					<Icon icon={FileText} size="sm" />
				)}
			</span>
			<span
				className={cn(
					"min-w-0 truncate text-type-label",
					tone === "removed" && "text-danger line-through",
					tone === "added" && "font-semibold text-ink",
					tone === "kept" && "text-ink-soft",
					tone === "plain" && "text-ink",
				)}
			>
				{item.name}
			</span>
		</span>
	);
}

/** 미디어 줄들. 8px 사이로 쌓인다. 없으면 `없음` 글이 선다. */
function MediaStack({
	slot,
	items,
	empty,
}: {
	slot: string;
	items: readonly { item: SourceMediaItem; tone: Tone }[];
	empty: ReactNode;
}) {
	return (
		<div data-slot={slot} className="flex min-w-0 flex-col gap-2 font-sans">
			{items.length === 0 ? <span className="text-ink-soft text-type-caption">{empty}</span> : null}
			{items.map(({ item, tone }) => (
				<MediaLine key={item.key} item={item} tone={tone} />
			))}
		</div>
	);
}

export interface SourceDiffMediaProps {
	before: readonly SourceMediaItem[];
	after: readonly SourceMediaItem[];
	/** 미디어가 하나도 없을 때의 글. 기본 `없음`. */
	empty?: ReactNode;
}

/** 미디어의 비교. 한 줄 묶음에 지운 것(흐린 그림 · 취소선 이름), 더한 것(굵은 이름), 남은 것(흐린 이름)을 섞는다. */
export function SourceDiffMedia(inputProps: SourceDiffMediaProps) {
	const uiText = useUiMessages();
	const { before, after, empty = uiText.none } = inputProps;

	return <MediaStack slot="source-diff-media" empty={empty} items={mergeChanges(before, after)} />;
}

export interface SourceTagsProps {
	items: readonly SourceDiffItem[];
	/** 값이 없을 때의 글. 기본 `없음`. */
	empty?: ReactNode;
}

/** 확인하지 않은 칸의 원문 태그 · 참조 미리보기. 우물 위에 판과 같은 바탕(`popover`)의 칩으로 선다. */
export function SourceTags(inputProps: SourceTagsProps) {
	const uiText = useUiMessages();
	const { items, empty = uiText.none } = inputProps;

	return <ChipCloud slot="source-tags" empty={empty} items={items.map((item) => ({ item, tone: "plain" }))} />;
}

export interface SourceMediaProps {
	items: readonly SourceMediaItem[];
	/** 미디어가 없을 때의 글. 기본 `없음`. */
	empty?: ReactNode;
}

/** 확인하지 않은 칸의 원문 미디어 미리보기. 그림과 이름 줄로 선다. */
export function SourceMedia(inputProps: SourceMediaProps) {
	const uiText = useUiMessages();
	const { items, empty = uiText.none } = inputProps;

	return <MediaStack slot="source-media-list" empty={empty} items={items.map((item) => ({ item, tone: "plain" }))} />;
}
