import type { RenderComponents, RenderMedia } from "@monti-cms/render";
import {
	AiSuggestion,
	Avatar,
	Banner,
	Button,
	ChatBubble,
	ChatInput,
	ChatSuggestion,
	ChipField,
	DisclosureRow,
	EditorColumn,
	EditorLayout,
	EmptyState,
	Field,
	Icon,
	LanguageTabs,
	MediaField,
	MontiLauncher,
	Panel,
	PanelSection,
	PrefixInput,
	Select,
	SuggestionAnchor,
	SuggestionCard,
	SuggestionMark,
	Textarea,
	ThinkingStatus,
	TopBar,
	WritingColumn,
} from "@monti-cms/shared-ui";
import { Plus } from "lucide-react";
import { Children, type ReactNode, useState } from "react";
import type { DemoSuggestion } from "../../app/demo-ai.ts";
import type { Doc } from "../../data/types.ts";
import { useMessages } from "../../i18n/i18n.tsx";
import { ReadingDoc } from "../../render/reading-doc.tsx";

export interface EditorViewProps {
	title: string;
	backHref: string;
	locales: readonly { code: string; label: string; note?: string }[];
	locale: string;
	onLocale: (code: string) => void;
	doc?: Doc;
	media: readonly RenderMedia[];
	/** 발행본이 있으면 그 날짜("08. 15"). */
	publishedOn?: string;
	suggestions: readonly DemoSuggestion[];
	chat: readonly { from: "user" | "monti"; text: string }[];
	slug: string;
	slugPrefix: string;
	urlHelp: string;
	cover?: { src: string; alt: string };
	summary: string;
	/** AI가 채운 요약 제안(받거나 버리기 전). */
	summarySuggestion?: string;
	folder: string;
	folders: readonly { value: string; label: string }[];
	author: string;
	authors: readonly { value: string; label: string }[];
	tags: readonly { id: string; label: string; ai?: boolean }[];
}

/** 편집기: 위 막대(초안 · 발행본), 언어 탭, 글쓰기 칸과 제안 표시, 왼쪽 채팅 · 오른쪽 글 설정 패널, monti 버튼. */
export function EditorView(props: EditorViewProps) {
	const t = useMessages().screens.editor;
	const [version, setVersion] = useState("draft");
	const [chatOpen, setChatOpen] = useState(true);
	const [settingsOpen, setSettingsOpen] = useState(true);
	const [open, setOpen] = useState<number | undefined>();
	const [resolved, setResolved] = useState<Record<number, "accepted" | "discarded">>({});
	const [draft, setDraft] = useState("");
	const [busy, setBusy] = useState(false);
	const [summary, setSummary] = useState({ value: props.summary, pending: props.summarySuggestion });
	const readOnly = version === "published";
	const pending = props.suggestions.filter((suggestion) => resolved[suggestion.n] === undefined);
	const resolve = (n: number, how: "accepted" | "discarded") => {
		setResolved({ ...resolved, [n]: how });
		const next = pending.find((suggestion) => suggestion.n !== n);
		setOpen(next?.n);
	};
	const paragraph: RenderComponents[string] = (render) => {
		if (render.kind !== "block") return null;
		const marks = props.suggestions.filter((suggestion) => suggestion.blockId === render.block.id);
		if (readOnly || marks.length === 0) return <p>{render.children}</p>;
		const parts = Children.toArray(render.children as ReactNode);
		const shown = parts.map((part, index) => {
			const mark = marks.find((suggestion) => suggestion.inline === index);
			if (mark === undefined) return part;
			const state = resolved[mark.n];
			if (state === "accepted") return mark.after;
			if (state === "discarded") return mark.before;
			return (
				<SuggestionMark
					key={mark.n}
					n={mark.n}
					original={mark.before}
					open={open === mark.n}
					onClick={() => setOpen(open === mark.n ? undefined : mark.n)}
				>
					{mark.after}
				</SuggestionMark>
			);
		});
		const card = marks.find((suggestion) => suggestion.n === open && resolved[suggestion.n] === undefined);
		const at = card === undefined ? -1 : pending.indexOf(card);
		return (
			<SuggestionAnchor
				card={
					card ? (
						<SuggestionCard
							index={at + 1}
							total={pending.length}
							title={card.title}
							thread={card.thread}
							busy={busy}
							onPrev={() => setOpen(pending[(at - 1 + pending.length) % pending.length]?.n)}
							onNext={() => setOpen(pending[(at + 1) % pending.length]?.n)}
							onAccept={() => resolve(card.n, "accepted")}
							onDiscard={() => resolve(card.n, "discarded")}
						/>
					) : undefined
				}
			>
				<p>{shown}</p>
			</SuggestionAnchor>
		);
	};
	const topBar = (
		<TopBar
			backLabel={t.back}
			onBack={() => window.location.assign(props.backHref)}
			title={props.title}
			version={{
				value: version,
				onChange: setVersion,
				options: [
					{ value: "draft", label: t.draft, note: t.draftNote },
					...(props.publishedOn
						? [{ value: "published", label: t.published, note: t.publishedNote(props.publishedOn) }]
						: []),
				],
			}}
			savedLabel={readOnly ? undefined : t.saved}
			onSave={readOnly ? undefined : () => {}}
			onPreview={() => {}}
			onPublish={readOnly ? undefined : () => {}}
			settingsOpen={settingsOpen}
			onToggleSettings={() => setSettingsOpen(!settingsOpen)}
		/>
	);
	const chat = (
		<Panel
			title={t.chat}
			leading={<Avatar who="monti" />}
			onClose={() => setChatOpen(false)}
			actions={
				<Button iconOnly size="sm" variant="quiet" aria-label={t.chat}>
					<Icon icon={Plus} />
				</Button>
			}
			footer={
				<ChatInput
					value={draft}
					onValueChange={setDraft}
					attachments={[{ id: "post", kind: "post", name: props.title }]}
					busy={busy}
					onSend={() => {
						setDraft("");
						setBusy(true);
					}}
					onStop={() => setBusy(false)}
					placeholder={t.askPlaceholder}
				/>
			}
		>
			{props.chat.map((message, index) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: 데모 대화는 순서가 곧 정체다.
				<ChatBubble key={index} from={message.from}>
					{message.text}
				</ChatBubble>
			))}
			{pending.map((suggestion) => (
				<ChatSuggestion
					key={suggestion.n}
					title={`${t.suggestion} ${suggestion.n} · ${suggestion.title}`}
					description={t.marked}
					onClick={() => setOpen(suggestion.n)}
				/>
			))}
			{busy ? <ThinkingStatus label={t.thinking} /> : null}
		</Panel>
	);
	const settings = (
		<Panel title={t.entrySettings} onClose={() => setSettingsOpen(false)}>
			<PanelSection>
				<Field label={t.slug} help={props.urlHelp}>
					<PrefixInput prefix={props.slugPrefix} defaultValue={props.slug} aria-label={t.slug} readOnly={readOnly} />
				</Field>
				<Field label={t.cover}>
					<MediaField
						src={props.cover?.src}
						alt={props.cover?.alt ?? ""}
						changeLabel={t.change}
						removeLabel={t.remove}
						chooseLabel={t.addCover}
					/>
				</Field>
				<Field label={t.summary}>
					{summary.pending ? (
						<AiSuggestion
							label={t.suggestion}
							onAccept={() => setSummary({ value: summary.pending ?? "", pending: undefined })}
							onDiscard={() => setSummary({ ...summary, pending: undefined })}
						>
							{summary.pending}
						</AiSuggestion>
					) : (
						<Textarea defaultValue={summary.value} aria-label={t.summary} />
					)}
				</Field>
			</PanelSection>
			<PanelSection>
				<Field label={t.folder}>
					<Select options={props.folders} defaultValue={props.folder} aria-label={t.folder} />
				</Field>
				<Field label={t.author}>
					<Select options={props.authors} defaultValue={props.author} aria-label={t.author} />
				</Field>
				<Field label={t.tags}>
					<ChipField chips={props.tags} />
				</Field>
			</PanelSection>
			<PanelSection>
				<DisclosureRow label={t.seo} value="글 제목과 요약을 그대로 씀" />
			</PanelSection>
		</Panel>
	);
	return (
		<EditorLayout
			topBar={topBar}
			chat={chatOpen ? chat : undefined}
			settings={settingsOpen ? settings : undefined}
			launcher={<MontiLauncher count={pending.length || undefined} onClick={() => setChatOpen(!chatOpen)} />}
		>
			<EditorColumn>
				<LanguageTabs tabs={props.locales} value={props.locale} onChange={props.onLocale} addLabel={t.addLocale} />
				{readOnly ? (
					<Banner tone="info">
						{t.readOnly}{" "}
						<Button size="xs" variant="secondary" onClick={() => setVersion("draft")}>
							{t.editDraft}
						</Button>
					</Banner>
				) : null}
				<WritingColumn title={props.title}>
					{props.doc ? <ReadingDoc doc={props.doc} media={props.media} components={{ paragraph }} /> : null}
				</WritingColumn>
			</EditorColumn>
		</EditorLayout>
	);
}

/** 글을 찾지 못했을 때(주소가 틀렸거나 지워짐). */
export function EditorNotFound({ backHref }: { backHref: string }) {
	const t = useMessages().screens.editor;
	return (
		<EmptyState
			title={t.notFoundTitle}
			description={t.notFoundBody}
			action={<Button onClick={() => window.location.assign(backHref)}>{t.backToList}</Button>}
		/>
	);
}
