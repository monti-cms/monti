import {
	Button,
	Chip,
	Field,
	Icon,
	Input,
	MenuItem,
	type PublishStatus,
	SegmentedControl,
	Select,
	type SelectOption,
	SplitButton,
	StatusDot,
	Switch,
	Textarea,
} from "@monti-cms/shared-ui";
import { EditorTopbar, FloatingPanel, InlineDiff, Toast } from "@monti-cms/ui";
import { Eye, PanelRight, Plus } from "lucide-react";
import { type ReactNode, useId } from "react";
import type { Doc } from "../../data/types.ts";
import { useMessages } from "../../i18n/i18n.tsx";
import { ReadingDoc, type ReadingDocProps } from "../../render/reading-doc.tsx";

/** 본문 칸 하나: 문단 · 제목은 바로 고치는 글 칸이고, 그 밖의 블록(그림 · 목록 · 코드 · 표)은 읽기 그림으로 선다. */
export type EditorBlock =
	| { id: string; kind: "paragraph"; text: string }
	| { id: string; kind: "heading"; level: number; text: string }
	| { id: string; kind: "other"; doc: Doc };

/** 글의 언어 하나와 그 언어의 발행 상태. */
interface EditorLocale {
	code: string;
	label: string;
	status: PublishStatus;
}

/** 본문 옆에 투영한, 승인을 기다리는 AI 제안 하나(`entries_update`). */
export interface EditorSuggestion {
	blockId: string;
	label: string;
	before: string;
	after: string;
}

/** 오른쪽 `글 설정` 패널의 값들. */
export interface EntrySettings {
	slug: string;
	cover: { url: string; name: string } | null;
	summary: string;
	/** AI가 채운 요약이면 글자가 AI 색이다. 사람이 고치면 꺼진다. */
	summaryAi: boolean;
	folder: string;
	author: string;
	tags: readonly { id: string; name: string; ai?: boolean }[];
	seoTitle: string;
	seoDescription: string;
	hidden: boolean;
}

export interface EntryEditorViewProps {
	title: string;
	onTitleChange: (title: string) => void;
	status: PublishStatus;
	/** 머리 줄 오른쪽의 저장 표시(`저장됨`). */
	savedHint?: string;
	locales: readonly EditorLocale[];
	locale: string;
	onLocaleChange: (code: string) => void;
	/** 있으면 언어 줄 끝에 `+ 언어`가 선다. */
	onAddLocale?: () => void;
	blocks: readonly EditorBlock[];
	onBlockChange: (id: string, text: string) => void;
	/** 미리보기가 그리는 본문(지금 고친 글). */
	preview: Doc;
	media?: ReadingDocProps["media"];
	mode: "edit" | "preview";
	onModeChange: (mode: "edit" | "preview") => void;
	settingsOpen: boolean;
	onSettingsOpenChange: (open: boolean) => void;
	settings: EntrySettings;
	onSettingsChange: (patch: Partial<EntrySettings>) => void;
	folderOptions: readonly SelectOption[];
	authorOptions: readonly SelectOption[];
	/** 다음 표지로 바꾸기. 없으면 `바꾸기`가 서지 않는다. */
	onCoverChange?: () => void;
	suggestion?: EditorSuggestion;
	onSuggestionApply: () => void;
	onSuggestionReject: () => void;
	/** 있으면 본문 대신 동시 수정 충돌 비교가 선다: 내 작업본과 그사이 저장된 최신본. */
	conflict?: { mine: Doc; latest: Doc };
	onConflictOpen: () => void;
	onConflictResolve: (choice: "mine" | "latest" | "close") => void;
	onPublish: () => void;
	onRevert: () => void;
	onBack: () => void;
	/** 아래 가운데에 잠깐 뜨는 알림. */
	toast?: ReactNode;
	/** 머리 줄 끝 칸: Monti AI 알약. */
	headerEnd?: ReactNode;
}

/**
 * 머리 줄의 켜고 끄는 버튼(`미리보기` · `글 설정`). 켜진 모양은 중립 채움(selected)이다: 다홍은 주요 실행에만 쓴다.
 * shared-ui Button은 눌린 모양을 두지 않으므로 Button lg와 같은 높이(36px) · 모서리 · 글자로 손수 짓는다.
 */
function ToggleButton({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: ReactNode }) {
	return (
		<button
			type="button"
			aria-pressed={pressed}
			onClick={onClick}
			className="inline-flex h-9 flex-none cursor-pointer items-center gap-1.5 rounded-lg border-0 bg-transparent px-3.5 font-sans font-semibold text-ink text-type-body outline-none transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-2 aria-pressed:bg-selected aria-pressed:text-ink"
		>
			{children}
		</button>
	);
}

/**
 * 글 편집 화면: 목록 사이드바 없이 작업 칸을 다 쓴다. 맨 위 줄(← 목록 · 제목 · 상태 | 미리보기 · 글 설정 · 발행하기 · Monti AI),
 * 그 아래 가운데 본문 칸(언어 줄 · 제목 · 본문과 여백의 AI 제안)과 따로 여닫는 오른쪽 `글 설정` 패널.
 */
export function EntryEditorView(props: EntryEditorViewProps) {
	const t = useMessages().editor;
	return (
		<div className="flex h-full min-h-0 flex-col">
			<EditorTopbar
				onBack={props.onBack}
				backLabel={t.back}
				title={props.title || t.titlePlaceholder}
				meta={<StatusDot status={props.status} />}
				actions={
					<>
						{props.savedHint ? <span className="pe-1 text-muted text-type-caption">{props.savedHint}</span> : null}
						<ToggleButton
							pressed={props.mode === "preview"}
							onClick={() => props.onModeChange(props.mode === "preview" ? "edit" : "preview")}
						>
							<Icon icon={Eye} />
							{t.preview}
						</ToggleButton>
						<ToggleButton pressed={props.settingsOpen} onClick={() => props.onSettingsOpenChange(!props.settingsOpen)}>
							<Icon icon={PanelRight} />
							{t.settings}
						</ToggleButton>
						<SplitButton
							onClick={props.onPublish}
							menuLabel={t.publishMenu}
							menu={
								<>
									<MenuItem onClick={props.onPublish}>{t.publish}</MenuItem>
									<MenuItem onClick={props.onRevert}>{t.revert}</MenuItem>
									<MenuItem onClick={props.onConflictOpen}>{t.compare}</MenuItem>
								</>
							}
						>
							{t.publish}
						</SplitButton>
						{props.headerEnd ? (
							<>
								<span aria-hidden="true" className="h-4.5 w-px flex-none bg-border" />
								{props.headerEnd}
							</>
						) : null}
					</>
				}
			/>
			<div className="relative flex min-h-0 flex-1 gap-3 p-3">
				<main className="min-w-0 flex-1 overflow-y-auto">
					{props.conflict ? (
						<ConflictView conflict={props.conflict} media={props.media} onResolve={props.onConflictResolve} />
					) : (
						<Canvas {...props} />
					)}
				</main>
				{props.settingsOpen ? <SettingsPanel {...props} /> : null}
				{props.toast ? (
					<div className="pointer-events-none absolute inset-x-0 bottom-6 flex justify-center">
						<Toast>{props.toast}</Toast>
					</div>
				) : null}
			</div>
		</div>
	);
}

/** 가운데 본문 칸(최대 680px): 언어 줄, 고치는 제목, 본문. 미리보기에서는 본문이 읽기 그림으로 선다. */
function Canvas(props: EntryEditorViewProps) {
	const t = useMessages().editor;
	return (
		<article className="mx-auto flex max-w-170 flex-col gap-6 px-8 py-8">
			<div className="flex flex-wrap items-center gap-2">
				<SegmentedControl
					aria-label={t.locales}
					value={props.locale}
					onValueChange={props.onLocaleChange}
					options={props.locales.map((locale) => ({
						value: locale.code,
						label: <StatusDot status={locale.status} label={locale.label} />,
					}))}
				/>
				{props.onAddLocale ? (
					<Button variant="quiet" size="lg" onClick={props.onAddLocale}>
						<Icon icon={Plus} />
						{t.addLocale}
					</Button>
				) : null}
			</div>
			<input
				aria-label={t.title}
				value={props.title}
				placeholder={t.titlePlaceholder}
				readOnly={props.mode === "preview"}
				onChange={(event) => props.onTitleChange(event.target.value)}
				className="w-full border-0 bg-transparent p-0 font-bold font-sans text-ink text-type-title outline-none placeholder:text-muted"
			/>
			{props.mode === "preview" ? (
				<ReadingDoc doc={props.preview} media={props.media} idPrefix="preview-" />
			) : (
				<section aria-label={t.body} className="flex flex-col gap-4">
					{props.blocks.map((block) => (
						<div key={block.id} className="flex flex-col gap-3">
							<BlockField
								block={block}
								label={t.body}
								media={props.media}
								onChange={(text) => props.onBlockChange(block.id, text)}
							/>
							{props.suggestion?.blockId === block.id ? (
								<InlineDiff
									label={props.suggestion.label}
									before={props.suggestion.before}
									after={props.suggestion.after}
									onApply={props.onSuggestionApply}
									onReject={props.onSuggestionReject}
								/>
							) : null}
						</div>
					))}
				</section>
			)}
		</article>
	);
}

/** 본문 칸 하나. 문단 · 제목은 내용만큼 자라는 글 칸(제목은 미리보기와 같은 단계), 그 밖의 블록은 읽기 그림이다. */
function BlockField({
	block,
	label,
	media,
	onChange,
}: {
	block: EditorBlock;
	label: string;
	media: ReadingDocProps["media"];
	onChange: (text: string) => void;
}) {
	if (block.kind === "other") return <ReadingDoc doc={block.doc} media={media} idPrefix={`${block.id}-`} />;
	return (
		<textarea
			aria-label={label}
			value={block.text}
			rows={1}
			data-kind={block.kind}
			data-size={block.kind === "heading" ? (block.level <= 2 ? "title" : "heading") : undefined}
			onChange={(event) => onChange(event.target.value)}
			className="field-sizing-content w-full resize-none border-0 bg-transparent p-0 font-sans text-base text-ink outline-none data-[kind=heading]:font-semibold data-[size=heading]:text-type-heading data-[size=title]:text-type-title data-[kind=paragraph]:leading-7"
		/>
	);
}

/** 동시 수정 충돌: 내 작업본과 그사이 저장된 최신본을 나란히 두고 하나를 고른다. */
function ConflictView({
	conflict,
	media,
	onResolve,
}: {
	conflict: { mine: Doc; latest: Doc };
	media: ReadingDocProps["media"];
	onResolve: EntryEditorViewProps["onConflictResolve"];
}) {
	const t = useMessages().editor.conflict;
	const titleId = useId();
	return (
		<section aria-labelledby={titleId} className="flex flex-col gap-5 px-6 py-6">
			<header className="flex items-center gap-3">
				<div className="flex min-w-0 flex-1 flex-col gap-1">
					<h2 id={titleId} className="m-0 text-type-heading">
						{t.title}
					</h2>
					<p className="m-0 text-label text-type-body">{t.note}</p>
				</div>
				<Button variant="quiet" size="lg" onClick={() => onResolve("close")}>
					{t.close}
				</Button>
				<Button variant="secondary" size="lg" onClick={() => onResolve("latest")}>
					{t.takeLatest}
				</Button>
				<Button variant="primary" size="lg" onClick={() => onResolve("mine")}>
					{t.keepMine}
				</Button>
			</header>
			<div className="grid grid-cols-2 gap-3">
				{(
					[
						["mine", t.mine, conflict.mine],
						["latest", t.latest, conflict.latest],
					] as const
				).map(([key, label, doc]) => (
					<div
						key={key}
						data-monti-level="1"
						className="flex min-w-0 flex-col gap-3 rounded-2xl border border-border bg-surface-1 p-6 shadow-1"
					>
						<h3 className="m-0 text-label text-type-label">{label}</h3>
						<ReadingDoc doc={doc} media={media} idPrefix={`${key}-`} />
					</div>
				))}
			</div>
		</section>
	);
}

/** 오른쪽 `글 설정` 패널: 주소, 표지, 요약, 폴더, 글쓴이, 태그, 검색 노출, 목록에 숨기기. */
function SettingsPanel(props: EntryEditorViewProps) {
	const t = useMessages().editor.panel;
	const { settings, onSettingsChange: change } = props;
	return (
		<FloatingPanel
			title={useMessages().editor.settings}
			width="sm"
			onClose={() => props.onSettingsOpenChange(false)}
			closeLabel={t.close}
		>
			<div className="flex flex-col gap-4">
				<Field label={t.slug}>
					<Input value={settings.slug} onValueChange={(slug) => change({ slug })} />
				</Field>
				<Field label={t.cover}>
					<div className="flex flex-col gap-2">
						{settings.cover ? (
							<img
								src={settings.cover.url}
								alt={settings.cover.name}
								className="aspect-video w-full rounded-md border border-border object-cover"
							/>
						) : (
							<div className="flex aspect-video w-full items-center justify-center rounded-md bg-field text-muted text-type-caption">
								{t.noCover}
							</div>
						)}
						<div className="flex gap-2">
							{props.onCoverChange ? (
								<Button size="sm" onClick={props.onCoverChange}>
									{t.change}
								</Button>
							) : null}
							{settings.cover ? (
								<Button variant="quiet" size="sm" onClick={() => change({ cover: null })}>
									{t.remove}
								</Button>
							) : null}
						</div>
					</div>
				</Field>
				<Field label={t.summary}>
					<Textarea
						ai={settings.summaryAi}
						rows={3}
						value={settings.summary}
						onChange={(event) => change({ summary: event.target.value, summaryAi: false })}
					/>
				</Field>
				<Field label={t.folder}>
					<Select
						aria-label={t.folder}
						value={settings.folder}
						onValueChange={(folder) => change({ folder })}
						options={props.folderOptions}
					/>
				</Field>
				<Field label={t.author}>
					<Select
						aria-label={t.author}
						value={settings.author}
						onValueChange={(author) => change({ author })}
						options={props.authorOptions}
					/>
				</Field>
				<Field label={t.tags}>
					<div className="flex flex-wrap gap-1.5">
						{settings.tags.map((tag) => (
							<Chip
								key={tag.id}
								ai={tag.ai}
								removeLabel={t.removeTag(tag.name)}
								onRemove={() => change({ tags: settings.tags.filter((other) => other.id !== tag.id) })}
							>
								{tag.name}
							</Chip>
						))}
					</div>
				</Field>
				<section className="flex flex-col gap-3 border-divider border-t pt-4">
					<h3 className="m-0 font-semibold text-type-body">{t.seo}</h3>
					<Field label={t.seoTitle}>
						<Input value={settings.seoTitle} onValueChange={(seoTitle) => change({ seoTitle })} />
					</Field>
					<Field label={t.seoDescription}>
						<Textarea
							rows={2}
							value={settings.seoDescription}
							onChange={(event) => change({ seoDescription: event.target.value })}
						/>
					</Field>
				</section>
				<Switch label={t.hidden} checked={settings.hidden} onCheckedChange={(hidden) => change({ hidden })} />
			</div>
		</FloatingPanel>
	);
}
