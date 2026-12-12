import type { Block, Doc } from "@monti-cms/core";
import type { RenderMedia } from "@monti-cms/render";
import { AiMark, Banner, Button, Icon, Menu, MenuItem, MenuSeparator, Popover, SegmentedControl } from "@monti-cms/ui";
import { Check, Ellipsis, Link2, PenLine, Trash2, X } from "lucide-react";
import type { RefObject } from "react";
import type { Entry } from "../data/types.ts";
import { blockText } from "../entities/entry/model/blocks.ts";
import { titleOf } from "../entities/entry/model/entry.ts";
import { localeName } from "../shared/i18n/format.ts";
import { useMessages } from "../shared/i18n/i18n.tsx";
import { ReadingDoc } from "../shared/ui/reading-doc.tsx";
import { domToInlines } from "./editor-toolbar.tsx";

type Inline = NonNullable<Block["content"]>[number];

export type SourceViewMode = "off" | "side" | "paired";

type TranslationBlockState = "translated" | "untranslated" | "follow" | "changed" | "added" | "removed" | "excluded";

export interface TranslationBlockMeta {
	state: TranslationBlockState;
	/** 원문 변경 전 글(`변경 카드`의 전/후 비교). */
	beforeText?: string;
	/** AI가 이 블록에 채워 둔 번역 제안(받기 전에는 본문에 확정되지 않는다). */
	proposal?: string;
}

/** 번역 언어 한 편의 전체 편집 상태(제목 · 본문 · 블록별 번역/변경 상태). */
export interface LocaleTranslation {
	title: string;
	titleUntranslated: boolean;
	body: Doc;
	blocks: Record<string, TranslationBlockMeta>;
}

const EN_DEMO_TITLES: Record<string, string> = {
	"API 키 넣기": "Adding API keys",
	"휴지통에서 되살리기": "Restoring from the trash",
	"코드 블록 쓰기": "Writing code blocks",
	"표 넣기": "Inserting tables",
	"각주 달기": "Adding footnotes",
	"초안과 발행본": "Drafts and published copies",
	"빠른 길잡이": "Quick start guide",
};

/** 데모용 AI 번역 문장 생성(실제 서버 연결 전 미리보기). */
export function demoTranslateText(sourceText: string, locale: string): string {
	const trimmed = sourceText.trim();
	if (trimmed === "") return "";
	if (locale === "en") {
		if (EN_DEMO_TITLES[trimmed]) return EN_DEMO_TITLES[trimmed];
		const topicMatch = trimmed.match(/^(.+?)에 대해 적은 글입니다\.$/);
		if (topicMatch?.[1]) {
			const topic = EN_DEMO_TITLES[topicMatch[1]] ?? topicMatch[1];
			return `This article explains ${topic.toLowerCase()} in Monti CMS.`;
		}
		if (trimmed === "두 번째 문단은 굵게 쓴 말을 담습니다.") {
			return "The second paragraph highlights key terms in bold for quick scanning.";
		}
		return `Translated draft: ${trimmed}`;
	}
	if (locale === "ja") return `${trimmed}（日本語ドラフト）`;
	return `[${locale.toUpperCase()}] ${trimmed}`;
}

/** 번역의 남은 할 일 · 원문 변경 · 제안 수를 센다. */
export function translationSummary(translation: LocaleTranslation) {
	const entries = Object.entries(translation.blocks);
	const undecided = entries.filter(([, meta]) => meta.state === "untranslated" || meta.state === "added");
	const changed = entries.filter(([, meta]) => meta.state === "changed" || meta.state === "removed");
	const proposals = entries.filter(([, meta]) => meta.proposal !== undefined);
	return {
		undecidedIds: undecided.map(([id]) => id),
		changedIds: changed.map(([id]) => id),
		proposalIds: proposals.map(([id]) => id),
		undecidedCount: undecided.length + (translation.titleUntranslated ? 1 : 0),
		changedCount: changed.length,
		proposalCount: proposals.length,
		totalTodos: undecided.length + (translation.titleUntranslated ? 1 : 0) + changed.length,
	};
}

/** 이미 번역이 있는 언어의 초기 상태. 원문이 `changed` 상태이면 첫 본문 문단에 `changed`(전/후)를 달아 변경 카드를 바로 볼 수 있게 한다. */
export function initialTranslation(entry: Entry, locale: string): LocaleTranslation {
	const srcTitle = titleOf(entry);
	const srcBlocks = entry.body?.blocks ?? [];
	const sourceChanged = entry.locales[entry.source_locale] === "changed";
	const translatedTitle =
		locale === "en" && EN_DEMO_TITLES[srcTitle]
			? EN_DEMO_TITLES[srcTitle]
			: srcTitle
				? `[${locale.toUpperCase()}] ${srcTitle}`
				: "";

	const blocksMeta: Record<string, TranslationBlockMeta> = {};
	let markedChanged = false;
	const targetBlocks: Block[] = srcBlocks.map((block) => {
		const isCodeOrVoid = block.type === "codeBlock" || block.type === "divider" || block.type === "image";
		if (isCodeOrVoid) {
			blocksMeta[block.id] = { state: "follow" };
			return { ...block };
		}
		const raw = blockText(block);
		if (sourceChanged && !markedChanged && block.type === "paragraph" && raw.length > 0) {
			blocksMeta[block.id] = {
				state: "changed",
				beforeText: raw.length > 14 ? `${raw.slice(0, Math.floor(raw.length * 0.72))} (이전 원문)` : `${raw} (이전)`,
			};
			markedChanged = true;
		} else {
			blocksMeta[block.id] = { state: "translated" };
		}
		const translatedText = raw ? demoTranslateText(raw, locale) : "";
		return { ...block, content: translatedText ? [{ type: "text", text: translatedText }] : [] };
	});

	return {
		title: translatedTitle,
		titleUntranslated: false,
		body: { blocks: targetBlocks },
		blocks: blocksMeta,
	};
}

/** 새 번역 초안: 모든 글 블록이 흐린 블록(`untranslated`)으로 시작하고, 코드/그림/구분선은 `follow`(원문 따름)로 시작한다. */
export function blankTranslation(entry: Entry): LocaleTranslation {
	const srcBlocks = entry.body?.blocks ?? [];
	const blocksMeta: Record<string, TranslationBlockMeta> = {};
	const targetBlocks: Block[] = srcBlocks.map((block) => {
		const isText = block.type === "paragraph" || block.type === "heading";
		blocksMeta[block.id] = { state: isText ? "untranslated" : "follow" };
		return isText ? { ...block, content: [] } : { ...block };
	});
	return {
		title: "",
		titleUntranslated: true,
		body: { blocks: targetBlocks },
		blocks: blocksMeta,
	};
}

function TranslatedTitle({
	reading,
	title,
	untranslated,
	sourceTitle,
	label,
	placeholder,
	onChange,
}: {
	reading: boolean;
	title: string;
	untranslated: boolean;
	sourceTitle: string;
	label: string;
	placeholder: string;
	onChange: (next: string) => void;
}) {
	if (reading) return <h1 className="m-0 text-ink text-type-title">{title || placeholder}</h1>;
	return (
		<textarea
			aria-label={label}
			placeholder={untranslated && sourceTitle ? sourceTitle : placeholder}
			rows={1}
			value={title}
			onChange={(event) => onChange(event.target.value)}
			className="field-sizing-content w-full resize-none border-0 bg-transparent p-0 font-sans text-ink text-type-title outline-none placeholder:text-muted placeholder:opacity-55"
		/>
	);
}

/** 블록 종류 이름(나란히 보기의 왼쪽 길잡이). */
function blockKindName(block: Block, m: ReturnType<typeof useMessages>): string {
	if (block.type === "heading") {
		const level = Number(block.attrs?.level ?? 2);
		return m.editor.toolbar.heading(level);
	}
	if (block.type === "codeBlock") return m.editor.slash.items.codeBlock;
	if (block.type === "bulletList") return m.editor.slash.items.bulletList;
	if (block.type === "orderedList") return m.editor.slash.items.orderedList;
	if (block.type === "quote") return m.editor.slash.items.quote;
	if (block.type === "divider") return m.editor.slash.items.divider;
	if (block.type === "image") return m.editor.slash.items.image;
	return m.editor.slash.items.paragraph;
}

/** 블록 여백 마커(변경 · 추가 · 삭제 · 원문 따름)와 변경 카드 팝오버. */
function MarginMarker({
	meta,
	sourceText,
	reading,
	onKeep,
	onRetranslate,
	onExclude,
	onRemove,
}: {
	meta: TranslationBlockMeta;
	sourceText: string;
	reading: boolean;
	onKeep: () => void;
	onRetranslate: () => void;
	onExclude: () => void;
	onRemove: () => void;
}) {
	const m = useMessages();
	const tr = m.editor.translate;

	if (meta.state === "follow") {
		return (
			<span className="inline-flex rounded-xs bg-chip px-1.5 py-0.5 text-label text-type-caption">
				{tr.markers.keep}
			</span>
		);
	}

	if (meta.state !== "changed" && meta.state !== "added" && meta.state !== "removed") {
		return null;
	}

	const badgeStyle =
		meta.state === "changed"
			? "bg-status-changed-bg text-status-changed"
			: meta.state === "added"
				? "bg-status-published-bg text-status-published"
				: "bg-error/14 text-error";
	const badgeLabel =
		meta.state === "changed" ? tr.markers.changed : meta.state === "added" ? tr.markers.added : tr.markers.removed;
	const cardTitle =
		meta.state === "changed"
			? tr.card.changedTitle
			: meta.state === "added"
				? tr.card.addedTitle
				: tr.card.removedTitle;

	return (
		<Popover
			align="start"
			title={cardTitle}
			trigger={
				<button
					type="button"
					className={`inline-flex cursor-pointer items-center rounded-xs border-0 px-1.5 py-0.5 font-sans font-semibold text-type-caption ${badgeStyle}`}
				>
					{badgeLabel}
				</button>
			}
		>
			<div className="flex w-72 flex-col gap-3">
				{meta.state === "changed" ? (
					<div className="flex flex-col gap-2 text-type-label">
						{meta.beforeText ? (
							<div className="flex flex-col gap-0.5">
								<span className="text-muted text-type-caption">{tr.card.before}</span>
								<p className="m-0 rounded-sm bg-field px-2 py-1.5 text-label line-through">{meta.beforeText}</p>
							</div>
						) : null}
						<div className="flex flex-col gap-0.5">
							<span className="text-status-changed text-type-caption">{tr.card.after}</span>
							<p className="m-0 rounded-sm bg-status-changed-bg/60 px-2 py-1.5 text-ink">{sourceText}</p>
						</div>
					</div>
				) : (
					<p className="m-0 text-label text-type-label">{sourceText}</p>
				)}

				{reading ? null : (
					<div className="flex items-center justify-end gap-1.5 border-divider border-t pt-2">
						{meta.state === "changed" ? (
							<>
								<Button variant="quiet" size="sm" onClick={onKeep}>
									{tr.card.keep}
								</Button>
								<Button variant="primary" size="sm" onClick={onRetranslate}>
									<AiMark />
									{tr.card.retranslate}
								</Button>
							</>
						) : meta.state === "added" ? (
							<Button variant="quiet" size="sm" onClick={onExclude}>
								{tr.card.exclude}
							</Button>
						) : (
							<>
								<Button variant="quiet" size="sm" onClick={onKeep}>
									{tr.card.keep}
								</Button>
								<Button variant="danger" size="sm" onClick={onRemove}>
									{tr.card.remove}
								</Button>
							</>
						)}
					</div>
				)}
			</div>
		</Popover>
	);
}

/** 흐린 블록 · 원문 따름 블록의 선택지 메뉴(`✦ 번역 · 원문 따르기 · 따로 고치기 · 지우기`). */
function BlockActionMenu({
	meta,
	onTranslate,
	onFollow,
	onDetach,
	onExclude,
}: {
	meta: TranslationBlockMeta;
	onTranslate: () => void;
	onFollow: () => void;
	onDetach: () => void;
	onExclude: () => void;
}) {
	const m = useMessages();
	const bm = m.editor.translate.blockMenu;
	return (
		<Menu
			align="end"
			trigger={
				<Button variant="quiet" size="sm" iconOnly aria-label={bm.label}>
					<Icon icon={Ellipsis} size="sm" />
				</Button>
			}
		>
			{meta.state === "follow" ? (
				<MenuItem onClick={onDetach}>
					<Icon icon={PenLine} size="sm" />
					{bm.detach}
				</MenuItem>
			) : (
				<>
					<MenuItem onClick={onTranslate}>
						<AiMark />
						{bm.translate}
					</MenuItem>
					<MenuItem onClick={onFollow}>
						<Icon icon={Link2} size="sm" />
						{bm.followSource}
					</MenuItem>
					<MenuSeparator />
					<MenuItem danger onClick={onExclude}>
						<Icon icon={Trash2} size="sm" />
						{bm.remove}
					</MenuItem>
				</>
			)}
		</Menu>
	);
}

/** 번역본 한 블록의 본체: AI 인라인 제안(`Fill`) · 원문 따름(`follow`) · 흐린 블록(`untranslated`) · 일반 편집. */
function TranslationBlockContent({
	srcBlock,
	targetBlock,
	meta,
	media,
	reading,
	onChangeInlines,
	onDetach,
	onAcceptProposal,
	onDiscardProposal,
}: {
	srcBlock: Block;
	targetBlock: Block;
	meta: TranslationBlockMeta;
	media: readonly RenderMedia[];
	reading: boolean;
	onChangeInlines: (content: Inline[]) => void;
	onDetach: () => void;
	onAcceptProposal: () => void;
	onDiscardProposal: () => void;
}) {
	const m = useMessages();
	const tr = m.editor.translate;
	const isEditableText = srcBlock.type === "paragraph" || srcBlock.type === "heading";
	const sourceText = blockText(srcBlock);

	if (meta.proposal !== undefined) {
		return (
			<div className="flex flex-col gap-2 rounded-lg border border-border bg-surface-1 px-3 py-2">
				<p className="m-0 text-ai-text text-type-reading">{meta.proposal}</p>
				{reading ? null : (
					<div className="flex items-center justify-end gap-1.5">
						<Button variant="quiet" size="sm" onClick={onDiscardProposal}>
							<Icon icon={X} size="sm" />
							{m.cancel}
						</Button>
						<Button variant="primary" size="sm" onClick={onAcceptProposal}>
							<Icon icon={Check} size="sm" />
							{tr.card.keep === "번역 유지" ? "받기" : "Accept"}
						</Button>
					</div>
				)}
			</div>
		);
	}

	if (meta.state === "follow") {
		return (
			<div className="flex flex-col gap-1.5">
				<div className="opacity-70">
					<ReadingDoc doc={{ blocks: [srcBlock] }} media={media} idPrefix={`flw-${srcBlock.id}`} />
				</div>
				{!reading && isEditableText ? (
					<div>
						<Button variant="quiet" size="sm" onClick={onDetach}>
							{tr.blockMenu.detach}
						</Button>
					</div>
				) : null}
			</div>
		);
	}

	if (!isEditableText || reading) {
		return <ReadingDoc doc={{ blocks: [targetBlock] }} media={media} idPrefix={`tr-${srcBlock.id}`} />;
	}

	const key = JSON.stringify(targetBlock.content ?? []);
	const text = blockText(targetBlock);
	const isHeading = targetBlock.type === "heading";
	const isUntranslated = meta.state === "untranslated" || meta.state === "added";
	const className = isHeading
		? "min-h-lh m-0 font-semibold text-ink text-type-section outline-none empty:before:text-muted empty:before:opacity-50 empty:before:content-[attr(data-placeholder)]"
		: "min-h-lh m-0 text-ink text-type-reading outline-none empty:before:text-muted empty:before:opacity-50 empty:before:content-[attr(data-placeholder)]";

	return (
		<p
			key={key}
			data-block-id={targetBlock.id}
			data-untranslated={isUntranslated || undefined}
			data-placeholder={isUntranslated ? sourceText : m.editor.body}
			contentEditable="plaintext-only"
			suppressContentEditableWarning
			className={className}
			onBlur={(event) => {
				const next = domToInlines(event.currentTarget);
				if (JSON.stringify(next) !== key) onChangeInlines(next);
			}}
		>
			{text}
		</p>
	);
}

export function TranslationWorkspace({
	sourceLocale,
	targetLocale,
	sourcePublished,
	sourceHasUnpublished,
	sourceTitle,
	sourceDoc,
	translation,
	media,
	sourceView,
	onSourceViewChange,
	reading,
	bodyRef,
	onOpenSource,
	onChangeTitle,
	onChangeBlockInlines,
	onUpdateBlockMeta,
	onKeepAll,
	onTranslateBlock,
	onTranslateAllUndecided,
	onAcceptProposal,
	onDiscardProposal,
}: {
	sourceLocale: string;
	targetLocale: string;
	sourcePublished: boolean;
	sourceHasUnpublished: boolean;
	sourceTitle: string;
	sourceDoc: Doc;
	translation: LocaleTranslation;
	media: readonly RenderMedia[];
	sourceView: SourceViewMode;
	onSourceViewChange: (mode: SourceViewMode) => void;
	reading: boolean;
	bodyRef: RefObject<HTMLElement | null>;
	onOpenSource: () => void;
	onChangeTitle: (title: string) => void;
	onChangeBlockInlines: (blockId: string, content: Inline[]) => void;
	onUpdateBlockMeta: (blockId: string, meta: TranslationBlockMeta) => void;
	onKeepAll: () => void;
	onTranslateBlock: (blockId: string, sourceText: string) => void;
	onTranslateAllUndecided: () => void;
	onAcceptProposal: (blockId: string) => void;
	onDiscardProposal: (blockId: string) => void;
}) {
	const m = useMessages();
	const tr = m.editor.translate;
	const sourceName = localeName(sourceLocale, sourceLocale);
	const summary = translationSummary(translation);

	const visibleSourceBlocks = sourceDoc.blocks.filter((block) => translation.blocks[block.id]?.state !== "excluded");

	const targetOf = (srcBlock: Block): Block =>
		translation.body.blocks.find((item) => item.id === srcBlock.id) ?? ({ ...srcBlock, content: [] } as Block);

	const metaOf = (blockId: string): TranslationBlockMeta => translation.blocks[blockId] ?? { state: "translated" };

	const detachBlock = (srcBlock: Block) => {
		const raw = blockText(srcBlock);
		onChangeBlockInlines(srcBlock.id, raw ? [{ type: "text", text: raw }] : []);
		onUpdateBlockMeta(srcBlock.id, { state: "translated" });
	};

	const renderMarker = (srcBlock: Block) => {
		const meta = metaOf(srcBlock.id);
		const srcText = blockText(srcBlock);
		return (
			<MarginMarker
				meta={meta}
				sourceText={srcText}
				reading={reading}
				onKeep={() => onUpdateBlockMeta(srcBlock.id, { state: "translated" })}
				onRetranslate={() => onTranslateBlock(srcBlock.id, srcText)}
				onExclude={() => onUpdateBlockMeta(srcBlock.id, { state: "excluded" })}
				onRemove={() => onUpdateBlockMeta(srcBlock.id, { state: "excluded" })}
			/>
		);
	};

	const renderMenu = (srcBlock: Block) =>
		reading ? null : (
			<BlockActionMenu
				meta={metaOf(srcBlock.id)}
				onTranslate={() => onTranslateBlock(srcBlock.id, blockText(srcBlock))}
				onFollow={() => onUpdateBlockMeta(srcBlock.id, { state: "follow" })}
				onDetach={() => detachBlock(srcBlock)}
				onExclude={() => onUpdateBlockMeta(srcBlock.id, { state: "excluded" })}
			/>
		);

	const renderBlockBody = (srcBlock: Block) => {
		const targetBlock = targetOf(srcBlock);
		const meta = metaOf(srcBlock.id);
		return (
			<TranslationBlockContent
				srcBlock={srcBlock}
				targetBlock={targetBlock}
				meta={meta}
				media={media}
				reading={reading}
				onChangeInlines={(content) => onChangeBlockInlines(srcBlock.id, content)}
				onDetach={() => detachBlock(srcBlock)}
				onAcceptProposal={() => onAcceptProposal(srcBlock.id)}
				onDiscardProposal={() => onDiscardProposal(srcBlock.id)}
			/>
		);
	};

	const renderEditorColumn = () => (
		<div className="flex min-w-0 flex-col gap-6">
			<TranslatedTitle
				reading={reading}
				title={translation.title}
				untranslated={translation.titleUntranslated}
				sourceTitle={sourceTitle}
				label={m.editor.title}
				placeholder={m.editor.titlePlaceholder}
				onChange={onChangeTitle}
			/>
			<section ref={bodyRef} aria-label={m.editor.body} className="flex flex-col gap-4">
				{visibleSourceBlocks.map((srcBlock) => (
					<div key={srcBlock.id} id={`tr-block-${srcBlock.id}`} className="group/trrow relative flex items-start gap-2">
						<div className="pointer-events-auto absolute -start-24 top-1 flex w-20 justify-end">
							{renderMarker(srcBlock)}
						</div>
						<div className="min-w-0 flex-1">{renderBlockBody(srcBlock)}</div>
						<div className="opacity-0 transition-opacity focus-within:opacity-100 group-hover/trrow:opacity-100">
							{renderMenu(srcBlock)}
						</div>
					</div>
				))}
			</section>
		</div>
	);

	return (
		<div className="flex flex-col gap-5">
			{/* 탭 줄 아래 번역 도구 막대: ✦ 번역 + 원문 보기(끔 · 옆 창 · 나란히) */}
			<div className="flex flex-wrap items-center justify-between gap-3 border-divider border-b pb-3">
				<div className="flex items-center gap-2">
					{!reading && summary.undecidedCount > 0 ? (
						<Button variant="quiet" size="sm" onClick={onTranslateAllUndecided}>
							<AiMark />
							{tr.inlineTranslateAll}
						</Button>
					) : summary.changedCount === 0 ? (
						<span className="inline-flex items-center gap-1 font-medium text-status-published text-type-caption">
							<Icon icon={Check} size="sm" />
							{tr.synced}
						</span>
					) : null}
				</div>

				<div className="flex items-center gap-2">
					<span className="text-label text-type-caption">{tr.sourceViewLabel}</span>
					<SegmentedControl
						aria-label={tr.sourceViewLabel}
						value={sourceView}
						onValueChange={(next) => onSourceViewChange(next as SourceViewMode)}
						options={[
							{ value: "off", label: tr.sourceViews.off },
							{ value: "side", label: tr.sourceViews.side },
							{ value: "paired", label: tr.sourceViews.paired },
						]}
					/>
				</div>
			</div>

			{/* 원문 변경 알림 띠 · 원문 미발행 변경 안내 띠 */}
			{summary.changedCount > 0 ? (
				<Banner>
					<div className="flex w-full items-center justify-between gap-3">
						<span>
							<span className="font-semibold">{tr.bannerChangedTitle}</span>
							<span className="ms-2 text-label tabular-nums">{tr.bannerChangedMeta(summary.changedCount)}</span>
						</span>
						{reading ? null : (
							<Button variant="quiet" size="sm" onClick={onKeepAll}>
								{tr.keepAll}
							</Button>
						)}
					</div>
				</Banner>
			) : sourceHasUnpublished ? (
				<Banner>
					<div className="flex w-full items-center justify-between gap-3">
						<span>{tr.bannerUnpublished}</span>
						<Button variant="quiet" size="sm" onClick={onOpenSource}>
							{tr.openSource}
						</Button>
					</div>
				</Banner>
			) : null}

			{/* 모드 1: 끔 (번역 집중 + 여백 마커) */}
			{sourceView === "off" ? renderEditorColumn() : null}

			{/* 모드 2: 옆 창 (왼쪽 원문 읽기 전용 창 + 오른쪽 번역 편집기) */}
			{sourceView === "side" ? (
				<div className="grid grid-cols-2 items-start gap-8">
					<aside className="flex min-w-0 flex-col gap-5 rounded-xl border border-divider bg-surface-1 p-6">
						<span className="text-muted text-type-caption">{tr.sourcePaneMeta(sourceName, sourcePublished)}</span>
						<h1 className="m-0 text-ink text-type-title">{sourceTitle || m.editor.titlePlaceholder}</h1>
						<div className="flex flex-col gap-4">
							{visibleSourceBlocks.map((srcBlock) => {
								const isChanged = metaOf(srcBlock.id).state === "changed";
								return (
									<div
										key={srcBlock.id}
										data-changed={isChanged || undefined}
										className="data-changed:underline data-changed:decoration-2 data-changed:decoration-status-changed data-changed:underline-offset-4"
									>
										<ReadingDoc doc={{ blocks: [srcBlock] }} media={media} idPrefix={`side-${srcBlock.id}`} />
									</div>
								);
							})}
						</div>
					</aside>
					{renderEditorColumn()}
				</div>
			) : null}

			{/* 모드 3: 나란히 (블록 단위 짝 행: 블록 종류/메모 | 원문 | 번역) */}
			{sourceView === "paired" ? (
				<section ref={bodyRef} aria-label={m.editor.body} className="flex flex-col gap-3">
					<div className="grid grid-cols-[6.5rem_1fr_1fr] items-baseline gap-6 border-divider border-b pb-4">
						<span className="text-muted text-type-caption">{m.editor.title}</span>
						<div className="flex flex-col gap-1.5 rounded-lg bg-surface-1 p-3">
							<span className="text-muted text-type-caption">{tr.sourceLabel(sourceName)}</span>
							<h1 className="m-0 text-ink text-type-title">{sourceTitle || m.editor.titlePlaceholder}</h1>
						</div>
						<div className="flex flex-col gap-1.5 p-3">
							<span className="text-muted text-type-caption">
								{tr.targetLabel(localeName(targetLocale, targetLocale))}
							</span>
							<TranslatedTitle
								reading={reading}
								title={translation.title}
								untranslated={translation.titleUntranslated}
								sourceTitle={sourceTitle}
								label={m.editor.title}
								placeholder={m.editor.titlePlaceholder}
								onChange={onChangeTitle}
							/>
						</div>
					</div>

					{visibleSourceBlocks.map((srcBlock) => {
						const meta = metaOf(srcBlock.id);
						return (
							<div
								key={srcBlock.id}
								id={`tr-block-${srcBlock.id}`}
								className="group/pair grid grid-cols-[6.5rem_1fr_1fr] items-start gap-6 border-divider border-b pb-3 last:border-b-0"
							>
								<div className="flex flex-col items-start gap-1 pt-2">
									<span className="text-muted text-type-caption">{blockKindName(srcBlock, m)}</span>
									{renderMarker(srcBlock)}
								</div>
								<div
									data-changed={meta.state === "changed" || undefined}
									className="min-w-0 rounded-lg bg-surface-1 p-3 data-changed:underline data-changed:decoration-2 data-changed:decoration-status-changed data-changed:underline-offset-4"
								>
									<ReadingDoc doc={{ blocks: [srcBlock] }} media={media} idPrefix={`pair-${srcBlock.id}`} />
								</div>
								<div className="flex min-w-0 items-start gap-2 p-3">
									<div className="min-w-0 flex-1">{renderBlockBody(srcBlock)}</div>
									<div className="opacity-0 transition-opacity focus-within:opacity-100 group-hover/pair:opacity-100">
										{renderMenu(srcBlock)}
									</div>
								</div>
							</div>
						);
					})}
				</section>
			) : null}
		</div>
	);
}
