import { ArrowRight, FileText } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "../lib/utils.ts";
import { Icon } from "./icon.tsx";
import { SourceDiffBands } from "./source-diff.tsx";

// 글이 아닌 원문 값의 비교와 미리보기. 테두리 · 선 · `+` `−` 표시 없이 면 색만으로 짚는다(`SourceDiff`와 같은 색).
// 지운 값은 옅은 위험 면(`danger-soft`)에 취소선, 더한 값은 고른 면(`fill-hover`)에 굵은 본 글자다. 그대로인 값은 흐리게 물러난다.
// 모서리는 세 겹으로 줄어든다: 카드(`around-2`) → 줄의 면(`control`) → 칩 · 그림(`mark`).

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

type DiffLabels = { before?: string; after?: string };

const CHIP = "inline-flex min-h-6.5 min-w-0 max-w-full items-center rounded-mark px-2 py-0.5 text-type-caption";
const CHIP_LOOK = {
	/** `이전 원문`(채운 면) 위에 남은 값. 바뀐 값이 먼저 보이게 흐리다. */
	keptOnFill: "bg-popover text-ink-soft opacity-60",
	/** 판 위에 남은 값. */
	kept: "bg-fill text-ink-soft opacity-60",
	/** 미리보기의 값. */
	plain: "bg-fill text-ink",
	removed: "bg-danger-soft text-danger line-through",
	added: "bg-fill-hover font-semibold text-ink",
};

function ChipRow({
	items,
	empty,
}: {
	items: readonly { key: string; label: ReactNode; look: keyof typeof CHIP_LOOK }[];
	empty: ReactNode;
}) {
	if (items.length === 0) return <span className="text-ink-soft text-type-caption">{empty}</span>;
	return (
		<span className="flex min-w-0 flex-wrap items-center gap-1">
			{items.map((item) => (
				<span
					key={item.key}
					data-slot="source-chip"
					data-change={changeOf(item.look)}
					className={cn(CHIP, CHIP_LOOK[item.look])}
				>
					<span className="wrap-anywhere min-w-0">{item.label}</span>
				</span>
			))}
		</span>
	);
}

function changeOf(look: keyof typeof CHIP_LOOK) {
	return look === "removed" ? "removed" : look === "added" ? "added" : undefined;
}

export interface SourceDiffTagsProps {
	/** 확인했던 원문의 값들. */
	before: readonly SourceDiffItem[];
	/** 지금 원문의 값들. */
	after: readonly SourceDiffItem[];
	/** 두 줄의 이름. 기본 `이전 원문` · `현재 원문`. */
	labels?: DiffLabels;
	/** 값이 하나도 없는 줄의 글. 기본 `없음`. */
	empty?: ReactNode;
}

/** 태그 · 여러 참조의 비교. 위 줄 `이전 원문`(채운 면)에 지운 값, 아래 줄 `현재 원문`(판 위)에 더한 값을 짚는다. */
export function SourceDiffTags({ before, after, labels, empty = "없음" }: SourceDiffTagsProps) {
	const beforeKeys = new Set(before.map((item) => item.key));
	const afterKeys = new Set(after.map((item) => item.key));
	return (
		<SourceDiffBands
			slot="source-diff-tags"
			labels={labels}
			before={
				<ChipRow
					empty={empty}
					items={before.map((item) => ({ ...item, look: afterKeys.has(item.key) ? "keptOnFill" : "removed" }))}
				/>
			}
			after={
				<ChipRow
					empty={empty}
					items={after.map((item) => ({ ...item, look: beforeKeys.has(item.key) ? "kept" : "added" }))}
				/>
			}
		/>
	);
}

export interface SourceDiffValueProps {
	/** 확인했던 값(참/거짓 · 선택 · 날짜 · 숫자의 보이는 글). */
	before: ReactNode;
	/** 지금 값. */
	after: ReactNode;
	/** 날짜 · 숫자처럼 자릿수를 맞춰 읽는 값. */
	numeric?: boolean;
}

/** 값 하나의 비교. 면 없이 판 위에 `이전 → 지금`으로, 카드 머리 제목과 같은 18px 줄에 선다. */
export function SourceDiffValue({ before, after, numeric = false }: SourceDiffValueProps) {
	return (
		<div
			data-slot="source-diff-value"
			className={cn(
				"flex flex-wrap items-center gap-1.5 px-2.5 py-1 font-sans text-ink text-type-body",
				numeric && "tabular-nums",
			)}
		>
			<del
				data-slot="source-diff-removed"
				className="rounded-mark bg-danger-soft px-1.5 py-0.5 text-danger line-through"
			>
				{before}
			</del>
			<Icon icon={ArrowRight} size="sm" soft />
			<ins
				data-slot="source-diff-added"
				className="rounded-mark bg-fill-hover px-1.5 py-0.5 font-semibold text-ink no-underline"
			>
				{after}
			</ins>
		</div>
	);
}

/** 미디어 한 줄: 36px 그림(없으면 파일 아이콘)과 말줄임한 이름. */
function MediaLine({ item, tone }: { item: SourceMediaItem; tone: "plain" | "kept" | "removed" | "added" }) {
	return (
		<span
			data-slot="source-media"
			data-change={tone === "removed" || tone === "added" ? tone : undefined}
			className="flex min-w-0 items-center gap-2.5"
		>
			<span
				className={cn(
					"flex size-9 flex-none items-center justify-center overflow-hidden rounded-mark bg-current/10",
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

export interface SourceDiffMediaProps {
	before: readonly SourceMediaItem[];
	after: readonly SourceMediaItem[];
	/** 두 줄의 이름. 기본 `이전 원문` · `현재 원문`. */
	labels?: DiffLabels;
	/** 미디어가 하나도 없는 쪽의 글. 기본 `없음`. */
	empty?: ReactNode;
}

/** 미디어의 비교. 위 줄 `이전 원문`(채운 면)에 흐린 그림과 취소선 이름, 아래 줄 `현재 원문`(판 위)에 굵은 이름으로 선다. */
export function SourceDiffMedia({ before, after, labels, empty = "없음" }: SourceDiffMediaProps) {
	const beforeKeys = new Set(before.map((item) => item.key));
	const afterKeys = new Set(after.map((item) => item.key));
	return (
		<SourceDiffBands
			slot="source-diff-media"
			labels={labels}
			before={
				<MediaRows
					empty={empty}
					items={before.map((item) => ({ item, tone: afterKeys.has(item.key) ? "kept" : "removed" }))}
				/>
			}
			after={
				<MediaRows
					empty={empty}
					items={after.map((item) => ({ item, tone: beforeKeys.has(item.key) ? "kept" : "added" }))}
				/>
			}
		/>
	);
}

/** 미디어 줄들. 없으면 `없음` 글이 선다. */
function MediaRows({
	items,
	empty,
}: {
	items: readonly { item: SourceMediaItem; tone: "plain" | "kept" | "removed" | "added" }[];
	empty: ReactNode;
}) {
	if (items.length === 0) return <span className="text-ink-soft text-type-caption">{empty}</span>;
	return (
		<span className="flex min-w-0 flex-col gap-2">
			{items.map(({ item, tone }) => (
				<MediaLine key={item.key} item={item} tone={tone} />
			))}
		</span>
	);
}

export interface SourceTagsProps {
	items: readonly SourceDiffItem[];
	/** 값이 없을 때의 글. 기본 `없음`. */
	empty?: ReactNode;
}

/** 확인하지 않은 칸의 원문 태그 · 참조 미리보기. 카드 판 위에 채운 면(`fill`) 칩으로, 머리 제목과 같은 18px 줄에 선다. */
export function SourceTags({ items, empty = "없음" }: SourceTagsProps) {
	return (
		<div data-slot="source-tags" className="px-2.5 py-1 font-sans">
			<ChipRow empty={empty} items={items.map((item) => ({ ...item, look: "plain" }))} />
		</div>
	);
}

export interface SourceMediaProps {
	items: readonly SourceMediaItem[];
	/** 미디어가 없을 때의 글. 기본 `없음`. */
	empty?: ReactNode;
}

/** 확인하지 않은 칸의 원문 미디어 미리보기. 카드 판 위에 그림과 이름 줄로, 머리 제목과 같은 18px 줄에 선다. */
export function SourceMedia({ items, empty = "없음" }: SourceMediaProps) {
	return (
		<div data-slot="source-media-list" className="flex flex-col px-2.5 py-1 font-sans">
			<MediaRows empty={empty} items={items.map((item) => ({ item, tone: "plain" }))} />
		</div>
	);
}
