import type { Block, Doc } from "@monti-cms/core";
import type { BlockRenderProps } from "@monti-cms/render";
import {
	Button,
	ConfirmDialog,
	Dialog,
	EditorTopbar,
	EmptyState,
	Icon,
	Menu,
	MenuItem,
	MenuSeparator,
	Popover,
	Tab,
	TabList,
	Tabs,
	ToggleButton,
} from "@monti-cms/ui";
import { useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { Check, ChevronDown, ChevronUp, Copy, Ellipsis, Eye, RotateCcw, Settings2, Trash2 } from "lucide-react";
import {
	createContext,
	createRef,
	type FormEvent,
	type KeyboardEvent,
	type RefObject,
	useCallback,
	useContext,
	useEffect,
	useRef,
	useState,
} from "react";
import type { Entry } from "../data/types.ts";
import { useAiDock } from "../entities/ai/api/ai-dock.tsx";
import type { Proposal } from "../entities/ai/model/types.ts";
import {
	blockText,
	collectBlockTexts,
	findBlockInTree,
	mutateBlockListInTree,
	updateBlockInTree,
	withText,
} from "../entities/entry/model/blocks.ts";
import {
	blankEntry,
	NEW_ENTRY,
	titleFieldKey,
	titleOf,
	validateEntryForPublish,
} from "../entities/entry/model/entry.ts";
import { useFixtures, useUpdateFixtures } from "../shared/api/provider.tsx";
import { localeName } from "../shared/i18n/format.ts";
import { useMessages } from "../shared/i18n/i18n.tsx";
import { ReadingDoc } from "../shared/ui/reading-doc.tsx";
import { useToast } from "../shared/ui/toast.ts";
import { acceptedText, ProposalCard, ProposalText } from "./editor-proposals.tsx";
import { EntrySettingsPanel } from "./editor-settings.tsx";
import { SlashBlockMenu, type SlashState } from "./editor-slash.tsx";
import { domToInlines, FloatingFormatBar } from "./editor-toolbar.tsx";
import { type BlockToolId, countDocChars, createBlock } from "./editor-tools.ts";
import {
	blankTranslation,
	demoTranslateText,
	initialTranslation,
	type LocaleTranslation,
	type SourceViewMode,
	type TranslationBlockMeta,
	TranslationWorkspace,
	translationSummary,
} from "./editor-translation.tsx";
import { HeaderDivider, MontiPill, PageToast } from "./frame.tsx";
import { MediaPickerDialog } from "./media-picker.tsx";

type Inline = NonNullable<Block["content"]>[number];

// 글 편집 화면: 원문/번역 편집, 드래그 서식 막대, `/` 블록 메뉴(중첩 목록·인용·코드·보관함 이미지),
// 실제 발행본 스냅샷 보기 및 되돌리기, 이탈 확인 · 발행 검증 · 동시 수정 충돌 비교.

interface Editing {
	proposals: readonly Proposal[];
	focused: string | undefined;
	open: (id: string) => void;
	changeInlines: (blockId: string, content: Inline[]) => void;
	anchor: (blockId: string) => RefObject<HTMLParagraphElement | null>;
	slashOpen: boolean;
	onSlashInput: (blockId: string, el: HTMLElement) => void;
	onSplitBlock: (blockId: string, before: string, after: string) => void;
	onBackspaceStart: (blockId: string, currentText: string) => void;
}

const EditingContext = createContext<Editing | null>(null);

const contentKey = (block: Block) => JSON.stringify(block.content ?? []);

function caretOffsetIn(el: HTMLElement): number | null {
	const sel = window.getSelection();
	if (!sel || !sel.isCollapsed || sel.rangeCount === 0) return null;
	const range = sel.getRangeAt(0);
	if (!el.contains(range.startContainer)) return null;
	const pre = document.createRange();
	pre.selectNodeContents(el);
	pre.setEnd(range.startContainer, range.startOffset);
	return pre.toString().length;
}

function focusBlockAt(container: HTMLElement | null, blockId: string, offset: number) {
	if (!container) return;
	const el = container.querySelector<HTMLElement>(`[data-block-id="${CSS.escape(blockId)}"]`);
	if (!el) return;
	el.focus();
	const sel = window.getSelection();
	if (!sel) return;
	const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
	let pos = 0;
	let target: Text | null = null;
	let inner = 0;
	while (walker.nextNode()) {
		const node = walker.currentNode as Text;
		if (pos + node.data.length >= offset) {
			target = node;
			inner = Math.max(0, offset - pos);
			break;
		}
		pos += node.data.length;
	}
	const range = document.createRange();
	if (target) {
		range.setStart(target, inner);
		range.collapse(true);
	} else {
		range.selectNodeContents(el);
		range.collapse(false);
	}
	sel.removeAllRanges();
	sel.addRange(range);
}

function blockHandlers(block: Block, editing: Editing) {
	const key = contentKey(block);
	const onInput = (event: FormEvent<HTMLElement>) => {
		editing.onSlashInput(block.id, event.currentTarget);
	};
	const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
		if (event.nativeEvent.isComposing || event.keyCode === 229) return;
		if (event.key === "Enter" && !event.shiftKey && !editing.slashOpen) {
			const el = event.currentTarget;
			const offset = caretOffsetIn(el);
			if (offset === null) return;
			event.preventDefault();
			const full = el.textContent ?? "";
			editing.onSplitBlock(block.id, full.slice(0, offset), full.slice(offset));
		} else if (event.key === "Backspace" && !editing.slashOpen) {
			const el = event.currentTarget;
			if (caretOffsetIn(el) === 0) {
				event.preventDefault();
				editing.onBackspaceStart(block.id, el.textContent ?? "");
			}
		}
	};
	const onBlur = (event: React.FocusEvent<HTMLElement>) => {
		const next = domToInlines(event.currentTarget);
		if (JSON.stringify(next) !== key) editing.changeInlines(block.id, next);
	};
	return { key, onInput, onKeyDown, onBlur };
}

function EditableParagraph({ block, children }: BlockRenderProps) {
	const editing = useContext(EditingContext);
	if (editing === null) return <p>{children}</p>;
	const text = blockText(block);
	const mine = editing.proposals.filter((proposal) => proposal.blockId === block.id);
	if (mine.length > 0) {
		return (
			<p ref={editing.anchor(block.id)}>
				<ProposalText text={text} proposals={mine} focused={editing.focused} onOpen={editing.open} />
			</p>
		);
	}
	const { key, onInput, onKeyDown, onBlur } = blockHandlers(block, editing);
	return (
		<p
			key={key}
			ref={editing.anchor(block.id)}
			data-block-id={block.id}
			contentEditable="plaintext-only"
			suppressContentEditableWarning
			className="min-h-lh outline-none"
			onInput={onInput}
			onKeyDown={onKeyDown}
			onBlur={onBlur}
		>
			{children}
		</p>
	);
}

function EditableHeading({ block, attrs, children }: BlockRenderProps<{ level?: number }>) {
	const editing = useContext(EditingContext);
	const raw = Number(attrs.level ?? 2);
	const level = raw >= 1 && raw <= 6 ? raw : 2;
	const Tag = `h${level}` as "h1" | "h2" | "h3" | "h4" | "h5" | "h6";
	if (editing === null) return <Tag>{children}</Tag>;
	const { key, onInput, onKeyDown, onBlur } = blockHandlers(block, editing);
	return (
		<Tag
			key={key}
			data-block-id={block.id}
			contentEditable="plaintext-only"
			suppressContentEditableWarning
			className="min-h-lh outline-none"
			onInput={onInput}
			onKeyDown={onKeyDown}
			onBlur={onBlur}
		>
			{children}
		</Tag>
	);
}

function EditableCodeBlock({ block, children }: BlockRenderProps<{ language?: string }>) {
	const editing = useContext(EditingContext);
	if (editing === null) {
		return (
			<pre>
				<code>{children}</code>
			</pre>
		);
	}
	const text = blockText(block);
	return (
		<pre>
			<code
				key={text}
				data-block-id={block.id}
				contentEditable="plaintext-only"
				suppressContentEditableWarning
				className="block min-h-lh outline-none"
				onBlur={(event) => {
					const next = event.currentTarget.textContent ?? "";
					if (next !== text) editing.changeInlines(block.id, next ? [{ type: "text", text: next }] : []);
				}}
			>
				{text}
			</code>
		</pre>
	);
}

function useNow(): number {
	const [now, setNow] = useState(Date.now);
	useEffect(() => {
		const timer = setInterval(() => setNow(Date.now()), 30_000);
		return () => clearInterval(timer);
	}, []);
	return now;
}

export function EditorScreen() {
	const { collection, id } = useParams({ from: "/c/$collection/$id" });
	const { template, folder } = useSearch({ from: "/c/$collection/$id" });
	return <Editor key={`${collection}/${id}`} collection={collection} id={id} template={template} folder={folder} />;
}

function Editor({
	collection,
	id,
	template,
	folder,
}: {
	collection: string;
	id: string;
	template: string | undefined;
	folder: string | undefined;
}) {
	const m = useMessages();
	const fixtures = useFixtures();
	const update = useUpdateFixtures();
	const navigate = useNavigate();
	const ai = useAiDock();
	const now = useNow();
	const [toast, notify] = useToast();
	const { locale: picked } = useSearch({ from: "/c/$collection/$id" });
	const stored = id === NEW_ENTRY ? undefined : fixtures.entries.find((entry) => entry.id === id);
	const [draft, setDraft] = useState<Entry>(() => stored ?? blankEntry(fixtures, collection, template, folder));
	const [dirty, setDirty] = useState(false);
	const [savedAt, setSavedAt] = useState<number | null>(() => (stored ? stored.updated_at.getTime() : null));
	const loadedUpdatedAt = useRef<number>(stored ? stored.updated_at.getTime() : 0);
	const [preview, setPreview] = useState(false);
	const [version, setVersion] = useState<"draft" | "published">("draft");
	const [settings, setSettings] = useState(false);
	const [sourceView, setSourceView] = useState<SourceViewMode>("off");
	const [slash, setSlash] = useState<SlashState | null>(null);
	const [pickingImageForBlock, setPickingImageForBlock] = useState<string | null>(null);
	const [confirmTrash, setConfirmTrash] = useState(false);
	const [confirmTrashTranslation, setConfirmTrashTranslation] = useState(false);
	const [confirmLeave, setConfirmLeave] = useState(false);
	const [confirmRevert, setConfirmRevert] = useState(false);
	const [conflictState, setConflictState] = useState<{
		server: Entry;
		pendingEntry: Entry;
		publishSnapshot?: boolean;
		toastMessage?: string;
	} | null>(null);
	const anchors = useRef(new Map<string, RefObject<HTMLParagraphElement | null>>()).current;
	const bodyRef = useRef<HTMLElement>(null);

	const titleKey = titleFieldKey(fixtures, collection);
	const hasBody = fixtures.schema.collections[collection]?.body !== false;
	const source = draft.source_locale;
	const locale = picked ?? source;
	const slug = stored?.slug ?? undefined;
	const pending = ai.proposals
		.filter((proposal) => proposal.slug === slug && proposal.status === "pending")
		.sort((a, b) => a.number - b.number);
	const summaryProposal = ai.fieldProposals.find(
		(proposal) => proposal.slug === slug && proposal.field === "summary" && proposal.status === "pending",
	);
	const body = draft.body ?? { blocks: [] };
	const publishedSnapshot = fixtures.publishedSnapshots[draft.id];

	const focusedBlock = pending.find((proposal) => proposal.id === ai.focused)?.blockId;
	useEffect(() => {
		if (focusedBlock !== undefined) anchors.get(focusedBlock)?.current?.scrollIntoView({ block: "center" });
	}, [focusedBlock, anchors]);

	const mutateDraft = useCallback((updater: (prev: Entry) => Entry) => {
		setDraft(updater);
		setDirty(true);
	}, []);

	const updateBlock = useCallback(
		(blockId: string, updater: (block: Block) => Block) =>
			mutateDraft((prev) => {
				const doc = prev.body ?? { blocks: [] };
				return { ...prev, body: { ...doc, blocks: updateBlockInTree(doc.blocks, blockId, updater) } };
			}),
		[mutateDraft],
	);

	const setBlockText = (blockId: string, text: string) => updateBlock(blockId, (block) => withText(block, text));
	const setBlockInlines = (blockId: string, content: Inline[]) =>
		updateBlock(blockId, (block) => ({ ...block, content }));

	const onSlashInput = useCallback((blockId: string, el: HTMLElement) => {
		const raw = el.textContent ?? "";
		if (!raw.startsWith("/")) {
			setSlash((prev) => (prev?.blockId === blockId ? null : prev));
			return;
		}
		const rect = el.getBoundingClientRect();
		setSlash({ blockId, query: raw.slice(1), x: rect.left, y: rect.bottom });
	}, []);

	const onSplitBlock = useCallback(
		(blockId: string, before: string, after: string) => {
			const nextBlock = createBlock("paragraph", after);
			let splitOk = false;
			mutateDraft((prev) => {
				const doc = prev.body ?? { blocks: [] };
				const res = mutateBlockListInTree(doc.blocks, blockId, (list, index) => {
					const current = list[index] as Block;
					const updated = withText(current, before);
					return [...list.slice(0, index), updated, nextBlock, ...list.slice(index + 1)];
				});
				if (!res.changed) return prev;
				splitOk = true;
				return { ...prev, body: { ...doc, blocks: res.blocks } };
			});
			setSlash(null);
			if (splitOk) requestAnimationFrame(() => focusBlockAt(bodyRef.current, nextBlock.id, 0));
		},
		[mutateDraft],
	);

	const onBackspaceStart = useCallback(
		(blockId: string, currentText: string) => {
			let focusTarget: { id: string; offset: number } | null = null;
			mutateDraft((prev) => {
				const doc = prev.body ?? { blocks: [] };
				const res = mutateBlockListInTree(doc.blocks, blockId, (list, index) => {
					const current = list[index] as Block;
					if (current.type === "heading") {
						const { level: _level, ...rest } = current.attrs ?? {};
						const asParagraph: Block = {
							...current,
							type: "paragraph",
							attrs: Object.keys(rest).length === 0 ? undefined : rest,
						};
						focusTarget = { id: blockId, offset: 0 };
						return list.map((item, at) => (at === index ? asParagraph : item));
					}
					if (index === 0) return [...list];
					const above = list[index - 1] as Block;
					if (above.type === "paragraph" || above.type === "heading") {
						const aboveText = blockText(above);
						const merged = withText(above, aboveText + currentText);
						focusTarget = { id: above.id, offset: aboveText.length };
						return [...list.slice(0, index - 1), merged, ...list.slice(index + 1)];
					}
					if (currentText === "" && list.length > 1) {
						return list.filter((_, at) => at !== index);
					}
					return [...list];
				});
				if (!res.changed) return prev;
				return { ...prev, body: { ...doc, blocks: res.blocks } };
			});
			requestAnimationFrame(() => {
				if (focusTarget) focusBlockAt(bodyRef.current, focusTarget.id, focusTarget.offset);
			});
		},
		[mutateDraft],
	);

	const replaceSlashBlock = useCallback(
		(blockId: string, kind: BlockToolId, mediaId?: string) => {
			const created = createBlock(kind, "", mediaId);
			const needsTrailing = kind === "divider" || kind === "image" || kind === "codeBlock";
			const trailing = needsTrailing ? createBlock("paragraph", "") : null;
			const focusId =
				kind === "bulletList" || kind === "orderedList"
					? `${created.id}-p`
					: kind === "quote"
						? `${created.id}-p`
						: trailing
							? trailing.id
							: created.id;

			mutateDraft((prev) => {
				const doc = prev.body ?? { blocks: [] };
				const inserted = trailing ? [created, trailing] : [created];
				const res = mutateBlockListInTree(doc.blocks, blockId, (list, index) => [
					...list.slice(0, index),
					...inserted,
					...list.slice(index + 1),
				]);
				if (!res.changed) return prev;
				return { ...prev, body: { ...doc, blocks: res.blocks } };
			});
			requestAnimationFrame(() => focusBlockAt(bodyRef.current, focusId, 0));
		},
		[mutateDraft],
	);

	const pickSlashBlock = useCallback(
		(kind: BlockToolId) => {
			if (!slash) return;
			const targetId = slash.blockId;
			setSlash(null);
			if (kind === "image") {
				setPickingImageForBlock(targetId);
				return;
			}
			replaceSlashBlock(targetId, kind);
		},
		[slash, replaceSlashBlock],
	);

	const appendParagraph = () => {
		const fresh = createBlock("paragraph", "");
		mutateDraft((prev) => {
			const doc = prev.body ?? { blocks: [] };
			return { ...prev, body: { ...doc, blocks: [...doc.blocks, fresh] } };
		});
		requestAnimationFrame(() => focusBlockAt(bodyRef.current, fresh.id, 0));
	};

	const editing: Editing = {
		proposals: pending,
		focused: ai.focused,
		open: ai.focus,
		changeInlines: setBlockInlines,
		anchor: (blockId) => {
			let ref = anchors.get(blockId);
			if (ref === undefined) {
				ref = createRef<HTMLParagraphElement>();
				anchors.set(blockId, ref);
			}
			return ref;
		},
		slashOpen: slash !== null,
		onSlashInput,
		onSplitBlock,
		onBackspaceStart,
	};

	const store = (
		next: Entry,
		options?: { publishSnapshot?: boolean; force?: boolean; toastMessage?: string },
	): boolean => {
		const serverEntry = next.id === NEW_ENTRY ? undefined : fixtures.entries.find((item) => item.id === next.id);
		if (
			!options?.force &&
			serverEntry &&
			loadedUpdatedAt.current > 0 &&
			serverEntry.updated_at.getTime() > loadedUpdatedAt.current
		) {
			setConflictState({
				server: serverEntry,
				pendingEntry: next,
				publishSnapshot: options?.publishSnapshot,
				toastMessage: options?.toastMessage,
			});
			return false;
		}
		const savedAtDate = new Date();
		const saved = {
			...next,
			id: next.id === NEW_ENTRY ? crypto.randomUUID() : next.id,
			updated_at: savedAtDate,
		};
		update((prev) => ({
			...prev,
			entries: prev.entries.some((entry) => entry.id === saved.id)
				? prev.entries.map((entry) => (entry.id === saved.id ? saved : entry))
				: [saved, ...prev.entries],
			publishedSnapshots: options?.publishSnapshot
				? {
						...prev.publishedSnapshots,
						[saved.id]: {
							slug: saved.slug,
							fields: structuredClone(saved.fields),
							body: saved.body ? structuredClone(saved.body) : null,
							published_at: savedAtDate,
						},
					}
				: prev.publishedSnapshots,
		}));
		setDraft(saved);
		setDirty(false);
		setSavedAt(savedAtDate.getTime());
		loadedUpdatedAt.current = savedAtDate.getTime();
		if (next.id === NEW_ENTRY) {
			navigate({ to: "/c/$collection/$id", params: { collection, id: saved.id }, replace: true });
		}
		return true;
	};

	const save = () => {
		const state = draft.locales[locale];
		const ok = store(
			{
				...draft,
				locales: { ...draft.locales, [locale]: state === "published" ? "changed" : (state ?? "draft") },
			},
			{ toastMessage: m.editor.saved },
		);
		if (ok) notify(m.editor.saved);
	};

	const unpublish = () => {
		if (store({ ...draft, locales: { ...draft.locales, [locale]: "draft" } })) notify(m.list.unpublished);
	};

	const duplicate = () => {
		const copyId = crypto.randomUUID();
		const copy: Entry = {
			...draft,
			id: copyId,
			slug: draft.slug ? `${draft.slug}-copy` : null,
			fields: { ...draft.fields, [titleKey]: `${titleOf(draft) || m.editor.titlePlaceholder} (복사)` },
			locales: { [draft.source_locale]: "draft" },
			published_at: null,
			created_at: new Date(),
			updated_at: new Date(),
		};
		update((prev) => ({ ...prev, entries: [copy, ...prev.entries] }));
		notify(m.editor.more.duplicated);
		navigate({ to: "/c/$collection/$id", params: { collection, id: copyId } });
	};

	const moveToTrash = () => {
		update((prev) => ({
			...prev,
			entries: prev.entries.filter((entry) => entry.id !== draft.id),
			trashedEntries: [draft, ...prev.trashedEntries],
			trash: [{ kind: "entry", id: draft.id, name: titleOf(draft) || null, trashed_at: new Date() }, ...prev.trash],
		}));
		setConfirmTrash(false);
		navigate({ to: "/c/$collection", params: { collection } });
	};

	const revertToPublished = () => {
		if (!publishedSnapshot) return;
		const reverted: Entry = {
			...draft,
			slug: publishedSnapshot.slug,
			fields: structuredClone(publishedSnapshot.fields),
			body: publishedSnapshot.body ? structuredClone(publishedSnapshot.body) : undefined,
			locales: { ...draft.locales, [source]: "published" },
		};
		if (store(reverted, { force: true })) {
			setVersion("draft");
			setConfirmRevert(false);
			notify(m.editor.revertedPublished);
		}
	};

	const acceptAllProposals = () => {
		mutateDraft((prev) => {
			const doc = prev.body ?? { blocks: [] };
			let blocks = doc.blocks;
			for (const proposal of pending) {
				blocks = updateBlockInTree(blocks, proposal.blockId, (block) =>
					withText(block, acceptedText(blockText(block), proposal)),
				);
			}
			return { ...prev, body: { ...doc, blocks } };
		});
		for (const proposal of pending) ai.settle(proposal.id, "accepted");
		ai.focus(undefined);
	};

	const rejectAllProposals = () => {
		for (const proposal of pending) ai.settle(proposal.id, "rejected");
		ai.focus(undefined);
	};

	const title = String(draft.fields[titleKey] ?? "");
	const isSource = locale === source;
	const reading = preview || version === "published";
	const translated = draft.locales[locale] !== undefined;
	const writable = isSource || translated;
	const localeState = draft.locales[locale];
	const canUnpublish = localeState === "published" || localeState === "changed";

	const storedTranslations = fixtures.translations[draft.id] ?? {};
	const currentTranslation: LocaleTranslation | undefined =
		!isSource && translated ? (storedTranslations[locale] ?? initialTranslation(draft, locale)) : undefined;
	const trSummary = currentTranslation ? translationSummary(currentTranslation) : null;

	const updateTranslation = useCallback(
		(updater: (prev: LocaleTranslation) => LocaleTranslation) => {
			setDirty(true);
			update((prev) => {
				const entryMap = prev.translations[draft.id] ?? {};
				const base = entryMap[locale] ?? initialTranslation(draft, locale);
				return {
					...prev,
					translations: {
						...prev.translations,
						[draft.id]: { ...entryMap, [locale]: updater(base) },
					},
				};
			});
		},
		[update, draft, locale],
	);

	const updateTranslationMeta = (blockId: string, meta: TranslationBlockMeta) =>
		updateTranslation((prev) => ({ ...prev, blocks: { ...prev.blocks, [blockId]: meta } }));

	const translateBlockInline = (blockId: string, sourceText: string) => {
		const proposal = demoTranslateText(sourceText, locale);
		updateTranslation((prev) => ({
			...prev,
			blocks: {
				...prev.blocks,
				[blockId]: { ...(prev.blocks[blockId] ?? { state: "untranslated" }), proposal },
			},
		}));
	};

	const translateAllUndecided = () => {
		updateTranslation((prev) => {
			const nextBlocks = { ...prev.blocks };
			for (const srcBlock of body.blocks) {
				const meta = nextBlocks[srcBlock.id];
				if (meta && (meta.state === "untranslated" || meta.state === "added") && !meta.proposal) {
					nextBlocks[srcBlock.id] = { ...meta, proposal: demoTranslateText(blockText(srcBlock), locale) };
				}
			}
			return {
				...prev,
				title: prev.titleUntranslated && title ? demoTranslateText(title, locale) : prev.title,
				titleUntranslated: prev.titleUntranslated && title ? false : prev.titleUntranslated,
				blocks: nextBlocks,
			};
		});
	};

	const acceptTranslationProposal = (blockId: string) => {
		updateTranslation((prev) => {
			const meta = prev.blocks[blockId];
			if (!meta?.proposal) return prev;
			const nextText = meta.proposal;
			return {
				...prev,
				body: {
					blocks: prev.body.blocks.map((block) =>
						block.id === blockId ? { ...block, content: [{ type: "text", text: nextText }] } : block,
					),
				},
				blocks: { ...prev.blocks, [blockId]: { state: "translated" } },
			};
		});
	};

	const discardTranslationProposal = (blockId: string) => {
		updateTranslation((prev) => {
			const meta = prev.blocks[blockId];
			if (!meta) return prev;
			const { proposal: _drop, ...rest } = meta;
			return { ...prev, blocks: { ...prev.blocks, [blockId]: rest } };
		});
	};

	const acceptAllTranslationProposals = () => {
		if (!trSummary) return;
		for (const itemId of trSummary.proposalIds) acceptTranslationProposal(itemId);
	};

	const discardAllTranslationProposals = () => {
		if (!trSummary) return;
		for (const itemId of trSummary.proposalIds) discardTranslationProposal(itemId);
	};

	const keepAllTranslations = () => {
		updateTranslation((prev) => {
			const nextBlocks: Record<string, TranslationBlockMeta> = {};
			for (const [key, meta] of Object.entries(prev.blocks)) {
				nextBlocks[key] = meta.state === "changed" || meta.state === "removed" ? { state: "translated" } : meta;
			}
			return { ...prev, blocks: nextBlocks };
		});
	};

	const startTranslation = (askAi: boolean) => {
		const fresh = blankTranslation(draft);
		if (askAi) {
			for (const srcBlock of body.blocks) {
				const meta = fresh.blocks[srcBlock.id];
				if (meta?.state === "untranslated") {
					fresh.blocks[srcBlock.id] = { ...meta, proposal: demoTranslateText(blockText(srcBlock), locale) };
				}
			}
			if (title) {
				fresh.title = demoTranslateText(title, locale);
				fresh.titleUntranslated = false;
			}
		}
		update((prev) => ({
			...prev,
			translations: { ...prev.translations, [draft.id]: { ...(prev.translations[draft.id] ?? {}), [locale]: fresh } },
		}));
		store({ ...draft, locales: { ...draft.locales, [locale]: "draft" } });
	};

	const trashCurrentTranslation = () => {
		const { [locale]: _removed, ...restLocales } = draft.locales;
		update((prev) => {
			const entryMap = { ...(prev.translations[draft.id] ?? {}) };
			delete entryMap[locale];
			return { ...prev, translations: { ...prev.translations, [draft.id]: entryMap } };
		});
		store({ ...draft, locales: restLocales }, { force: true });
		setConfirmTrashTranslation(false);
		notify(m.editor.translate.trashedTranslation);
	};

	const jumpToTranslationBlock = (blockId: string) => {
		document.getElementById(`tr-block-${blockId}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
	};

	const publish = () => {
		if (isSource) {
			const invalid = validateEntryForPublish(fixtures, draft);
			if (invalid === "title") {
				notify(m.editor.validationTitleRequired);
				return;
			}
			if (invalid === "slug") {
				notify(m.editor.validationSlugDuplicate);
				return;
			}
		} else if (trSummary && trSummary.undecidedCount > 0) {
			notify(m.editor.translate.publishBlocked(trSummary.undecidedCount));
			const first = trSummary.undecidedIds[0];
			if (first) jumpToTranslationBlock(first);
			return;
		}
		const ok = store(
			{ ...draft, published_at: new Date(), locales: { ...draft.locales, [locale]: "published" } },
			{ publishSnapshot: isSource, toastMessage: m.editor.published },
		);
		if (ok) notify(m.editor.published);
	};

	const goBack = () => {
		if (dirty) {
			setConfirmLeave(true);
			return;
		}
		navigate({ to: "/c/$collection", params: { collection } });
	};

	const shownDoc: Doc = version === "published" && publishedSnapshot?.body ? publishedSnapshot.body : body;
	const shownTitle =
		version === "published" && publishedSnapshot ? String(publishedSnapshot.fields[titleKey] ?? title) : title;

	const activeBlocks = isSource ? shownDoc.blocks : (currentTranslation?.body.blocks ?? []);
	const charCount = countDocChars(activeBlocks);
	const wideWorkspace = !isSource && translated && sourceView !== "off";
	const focusedIndex = pending.findIndex((proposal) => proposal.id === ai.focused);
	const moveProposal = (step: number) => {
		if (pending.length === 0) return;
		const base = focusedIndex < 0 ? 0 : focusedIndex;
		const next = pending[(base + step + pending.length) % pending.length];
		ai.focus(next?.id);
	};

	return (
		<div className="flex h-full min-w-0 flex-col">
			<EditorTopbar
				onBack={goBack}
				backLabel={m.editor.back}
				title={title || m.editor.titlePlaceholder}
				meta={
					<Menu
						trigger={
							<Button variant="quiet" size="sm">
								{version === "draft" ? m.editor.version.draft : m.editor.version.published}
								<Icon icon={ChevronDown} />
							</Button>
						}
					>
						<MenuItem onClick={() => setVersion("draft")} trail={m.editor.version.editing}>
							{version === "draft" ? <Icon icon={Check} /> : <span className="size-4" />}
							{m.editor.version.draft}
						</MenuItem>
						{draft.published_at === null ? null : (
							<>
								<MenuItem
									onClick={() => setVersion("published")}
									trail={m.editor.version.publishedAt(m.format.date(draft.published_at))}
								>
									{version === "published" ? <Icon icon={Check} /> : <span className="size-4" />}
									{m.editor.version.published}
								</MenuItem>
								{publishedSnapshot && isSource ? (
									<>
										<MenuSeparator />
										<MenuItem onClick={() => setConfirmRevert(true)}>
											<Icon icon={RotateCcw} />
											{m.editor.revertPublished}
										</MenuItem>
									</>
								) : null}
							</>
						)}
					</Menu>
				}
				actions={
					<>
						{writable && version === "draft" ? (
							<Button variant="quiet" size="lg" onClick={save}>
								{m.editor.save}
							</Button>
						) : null}
						<ToggleButton pressed={preview} onClick={() => setPreview((on) => !on)}>
							<Icon icon={Eye} />
							{m.editor.preview}
						</ToggleButton>
						<ToggleButton pressed={settings} onClick={() => setSettings((on) => !on)}>
							<Icon icon={Settings2} />
							{m.editor.settings}
						</ToggleButton>
						{writable && version === "draft" ? (
							<Button variant="primary" size="lg" onClick={publish}>
								{m.editor.publish}
							</Button>
						) : null}
						<Menu
							align="end"
							trigger={
								<Button variant="quiet" size="lg" iconOnly aria-label={m.editor.more.label}>
									<Icon icon={Ellipsis} />
								</Button>
							}
						>
							{canUnpublish ? (
								<MenuItem onClick={unpublish}>
									<Icon icon={RotateCcw} />
									{m.editor.more.unpublish}
								</MenuItem>
							) : null}
							<MenuItem onClick={duplicate}>
								<Icon icon={Copy} />
								{m.editor.more.duplicate}
							</MenuItem>
							{!isSource && translated ? (
								<>
									<MenuSeparator />
									<MenuItem
										danger
										trail={m.editor.translate.trashTranslationNote}
										onClick={() => setConfirmTrashTranslation(true)}
									>
										<Icon icon={Trash2} />
										{m.editor.translate.trashTranslation}
									</MenuItem>
								</>
							) : id !== NEW_ENTRY ? (
								<>
									<MenuSeparator />
									<MenuItem danger onClick={() => setConfirmTrash(true)}>
										<Icon icon={Trash2} />
										{m.editor.more.toTrash}
									</MenuItem>
								</>
							) : null}
						</Menu>
						<HeaderDivider />
						<MontiPill />
					</>
				}
			/>
			<div className="flex min-h-0 flex-1 gap-3">
				<div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
					<main className="min-w-0 flex-1 overflow-y-auto">
						<div
							className={`mx-auto flex flex-col gap-8 px-10 pt-3 pb-28 ${wideWorkspace ? "max-w-300" : "max-w-176"}`}
						>
							<Tabs
								value={locale}
								onValueChange={(next: string) =>
									navigate({
										to: "/c/$collection/$id",
										params: { collection, id },
										search: (prev) => ({ ...prev, locale: next === source ? undefined : next }),
									})
								}
							>
								<TabList>
									{fixtures.schema.locales.map((code) => (
										<Tab key={code} value={code}>
											{localeName(code, code)}
											{draft.locales[code] === undefined ? (
												<span className="text-muted text-type-label">{m.editor.untranslated}</span>
											) : null}
										</Tab>
									))}
								</TabList>
							</Tabs>
							{isSource && !reading ? (
								<div className="flex flex-col gap-6">
									<textarea
										aria-label={m.editor.title}
										placeholder={m.editor.titlePlaceholder}
										rows={1}
										value={title}
										onChange={(event) =>
											mutateDraft((prev) => ({
												...prev,
												fields: { ...prev.fields, [titleKey]: event.target.value },
											}))
										}
										className="field-sizing-content w-full resize-none border-0 bg-transparent p-0 font-sans text-ink text-type-title outline-none placeholder:text-muted"
									/>
									{hasBody ? (
										<>
											<EditingContext value={editing}>
												<section ref={bodyRef} aria-label={m.editor.body}>
													<ReadingDoc
														doc={body}
														media={fixtures.media}
														paragraph={EditableParagraph}
														heading={EditableHeading}
														codeBlock={EditableCodeBlock}
													/>
												</section>
											</EditingContext>
											<button
												type="button"
												onClick={appendParagraph}
												className="cursor-text border-0 bg-transparent p-0 text-start font-sans text-muted text-type-body opacity-60 transition-opacity hover:opacity-100"
											>
												{m.editor.status.addParagraph}
											</button>
										</>
									) : null}
								</div>
							) : isSource && reading ? (
								<div className="flex flex-col gap-6">
									<h1 className="m-0 text-ink text-type-title">{shownTitle || m.editor.titlePlaceholder}</h1>
									{hasBody ? <ReadingDoc doc={shownDoc} media={fixtures.media} /> : null}
								</div>
							) : currentTranslation ? (
								<TranslationWorkspace
									sourceLocale={source}
									targetLocale={locale}
									sourcePublished={draft.published_at !== null}
									sourceHasUnpublished={draft.locales[source] === "changed"}
									sourceTitle={shownTitle}
									sourceDoc={shownDoc}
									translation={currentTranslation}
									media={fixtures.media}
									sourceView={sourceView}
									onSourceViewChange={setSourceView}
									reading={reading}
									bodyRef={bodyRef}
									onOpenSource={() =>
										navigate({
											to: "/c/$collection/$id",
											params: { collection, id },
											search: (prev) => ({ ...prev, locale: undefined }),
										})
									}
									onChangeTitle={(nextTitle) =>
										updateTranslation((prev) => ({
											...prev,
											title: nextTitle,
											titleUntranslated: nextTitle.trim() === "",
										}))
									}
									onChangeBlockInlines={(blockId, content) =>
										updateTranslation((prev) => {
											const exists = prev.body.blocks.some((block) => block.id === blockId);
											const srcBlock = shownDoc.blocks.find((block) => block.id === blockId);
											const nextBlocks = exists
												? prev.body.blocks.map((block) => (block.id === blockId ? { ...block, content } : block))
												: [...prev.body.blocks, { ...(srcBlock ?? { id: blockId, type: "paragraph" }), content }];
											return {
												...prev,
												body: { blocks: nextBlocks },
												blocks: { ...prev.blocks, [blockId]: { state: "translated" } },
											};
										})
									}
									onUpdateBlockMeta={updateTranslationMeta}
									onKeepAll={keepAllTranslations}
									onTranslateBlock={translateBlockInline}
									onTranslateAllUndecided={translateAllUndecided}
									onAcceptProposal={acceptTranslationProposal}
									onDiscardProposal={discardTranslationProposal}
								/>
							) : (
								<div className="flex min-h-[55vh] items-center justify-center">
									<EmptyState
										title={m.editor.translate.title}
										description={m.editor.translate.description}
										action={
											<div className="flex flex-wrap items-center justify-center gap-2">
												<Button variant="primary" onClick={() => startTranslation(true)}>
													{m.editor.translate.action}
												</Button>
												<Button variant="secondary" onClick={() => startTranslation(false)}>
													{m.editor.translate.startManual}
												</Button>
											</div>
										}
									/>
								</div>
							)}
						</div>
					</main>

					<footer
						data-slot="editor-status-bar"
						className="flex min-h-10 flex-none items-center justify-between gap-4 border-divider border-t px-6 py-1 text-label text-type-caption tabular-nums"
					>
						<div className="flex items-center gap-2.5">
							<span>
								{dirty ? m.editor.unsaved : savedAt === null ? m.editor.unsaved : m.editor.savedAgo(now - savedAt)}
							</span>
							<span aria-hidden="true" className="h-3 w-px bg-divider" />
							{!isSource && currentTranslation && trSummary && trSummary.totalTodos > 0 ? (
								<Popover
									align="start"
									title={m.editor.translate.todosTitle(trSummary.totalTodos)}
									trigger={
										<button
											type="button"
											className="cursor-pointer border-0 bg-transparent p-0 font-medium font-sans text-ink text-type-caption hover:underline"
										>
											{m.editor.translate.todosTitle(trSummary.totalTodos)}
										</button>
									}
								>
									<div className="flex w-72 flex-col gap-2">
										{trSummary.undecidedIds.map((blockId) => (
											<button
												key={blockId}
												type="button"
												onClick={() => jumpToTranslationBlock(blockId)}
												className="flex cursor-pointer items-center justify-between gap-2 rounded-sm border-0 bg-transparent px-2 py-1.5 text-start font-sans text-ink text-type-label hover:bg-hover"
											>
												<span className="truncate">{m.editor.translate.todoUndecided}</span>
												<span className="text-label text-type-caption">{m.editor.translate.markers.undecided}</span>
											</button>
										))}
										{trSummary.changedIds.length > 0 ? (
											<div className="flex flex-col gap-1 border-divider border-t pt-2">
												<span className="px-2 text-label text-type-caption">{m.editor.translate.todoChangedGroup}</span>
												{trSummary.changedIds.map((blockId) => {
													const srcBlock = body.blocks.find((item) => item.id === blockId);
													return (
														<div
															key={blockId}
															className="flex items-center justify-between gap-2 rounded-sm px-2 py-1 hover:bg-hover"
														>
															<button
																type="button"
																onClick={() => jumpToTranslationBlock(blockId)}
																className="min-w-0 flex-1 cursor-pointer truncate border-0 bg-transparent p-0 text-start font-sans text-ink text-type-label"
															>
																{srcBlock ? blockText(srcBlock) : blockId}
															</button>
															<Button
																variant="quiet"
																size="sm"
																onClick={() => updateTranslationMeta(blockId, { state: "translated" })}
															>
																{m.editor.translate.card.keep}
															</Button>
														</div>
													);
												})}
											</div>
										) : null}
									</div>
								</Popover>
							) : (
								<span>{pending.length > 0 ? m.editor.status.pending(pending.length) : m.editor.status.idle}</span>
							)}
						</div>

						{isSource && !reading && pending.length > 0 ? (
							<div data-slot="proposal-bulk-bar" className="flex items-center gap-1.5">
								<span className="px-1 text-label text-type-caption tabular-nums">
									{focusedIndex >= 0 ? focusedIndex + 1 : 1} / {pending.length}
								</span>
								<Button
									variant="quiet"
									size="sm"
									iconOnly
									aria-label={m.editor.status.prevProposal}
									onClick={() => moveProposal(-1)}
								>
									<Icon icon={ChevronUp} size="sm" />
								</Button>
								<Button
									variant="quiet"
									size="sm"
									iconOnly
									aria-label={m.editor.status.nextProposal}
									onClick={() => moveProposal(1)}
								>
									<Icon icon={ChevronDown} size="sm" />
								</Button>
								<span aria-hidden="true" className="mx-0.5 h-3.5 w-px bg-divider" />
								<Button variant="quiet" size="sm" onClick={rejectAllProposals}>
									{m.editor.status.rejectAll}
								</Button>
								<Button variant="primary" size="sm" onClick={acceptAllProposals}>
									{m.editor.status.acceptAll}
								</Button>
							</div>
						) : !isSource && !reading && trSummary && trSummary.proposalCount > 0 ? (
							<div data-slot="translation-proposal-bar" className="flex items-center gap-1.5">
								<span className="px-1 text-label text-type-caption tabular-nums">
									{m.editor.translate.action} · {trSummary.proposalCount}
								</span>
								<span aria-hidden="true" className="mx-0.5 h-3.5 w-px bg-divider" />
								<Button variant="quiet" size="sm" onClick={discardAllTranslationProposals}>
									{m.editor.status.rejectAll}
								</Button>
								<Button variant="primary" size="sm" onClick={acceptAllTranslationProposals}>
									{m.editor.status.acceptAll}
								</Button>
							</div>
						) : null}

						<span>{m.editor.status.chars(charCount)}</span>
					</footer>
				</div>

				{settings ? (
					<div className="flex flex-none pe-3 pb-3">
						<EntrySettingsPanel
							collection={collection}
							value={{ slug: draft.slug ?? "", folder: draft.folder_id, fields: draft.fields }}
							onChange={(next) =>
								mutateDraft((prev) => ({
									...prev,
									slug: next.slug || null,
									folder_id: next.folder,
									fields: next.fields,
								}))
							}
							summaryProposal={summaryProposal}
							onSummaryProposal={(accept) => {
								if (summaryProposal === undefined || slug === undefined) return;
								if (accept)
									mutateDraft((prev) => ({ ...prev, fields: { ...prev.fields, summary: summaryProposal.value } }));
								ai.settleField(slug, "summary", accept ? "accepted" : "rejected");
							}}
							onClose={() => setSettings(false)}
						/>
					</div>
				) : null}
			</div>

			{!reading && writable ? (
				<FloatingFormatBar
					containerRef={bodyRef}
					blocks={activeBlocks}
					onChangeBlock={(blockId, updater) => {
						if (isSource) {
							updateBlock(blockId, updater);
						} else {
							updateTranslation((prev) => ({
								...prev,
								body: { blocks: prev.body.blocks.map((block) => (block.id === blockId ? updater(block) : block)) },
								blocks: { ...prev.blocks, [blockId]: { state: "translated" } },
							}));
						}
					}}
					onAskAi={(selectedText) => {
						if (!ai.open) ai.toggle();
						ai.send(m.editor.toolbar.aiPrompt(selectedText));
					}}
				/>
			) : null}
			{isSource && !reading ? (
				<>
					<SlashBlockMenu state={slash} onPick={pickSlashBlock} onClose={() => setSlash(null)} />
					<ProposalCard
						pending={pending}
						anchors={anchors}
						onAccept={(proposal) => {
							const block = findBlockInTree(body.blocks, proposal.blockId);
							if (block !== undefined) setBlockText(block.id, acceptedText(blockText(block), proposal));
						}}
					/>
				</>
			) : null}

			<MediaPickerDialog
				open={pickingImageForBlock !== null}
				onOpenChange={(open) => {
					if (!open) setPickingImageForBlock(null);
				}}
				onPick={(file) => {
					if (pickingImageForBlock) replaceSlashBlock(pickingImageForBlock, "image", file.id);
				}}
			/>

			<Dialog
				open={conflictState !== null}
				onOpenChange={(open) => {
					if (!open) setConflictState(null);
				}}
				title={m.editor.conflict.title}
				actions={
					<>
						<Button
							variant="secondary"
							onClick={() => {
								if (!conflictState) return;
								setDraft(conflictState.server);
								setDirty(false);
								loadedUpdatedAt.current = conflictState.server.updated_at.getTime();
								setSavedAt(conflictState.server.updated_at.getTime());
								setConflictState(null);
								notify(m.editor.conflict.resolved);
							}}
						>
							{m.editor.conflict.loadLatest}
						</Button>
						<Button
							variant="primary"
							onClick={() => {
								if (!conflictState) return;
								const { pendingEntry, publishSnapshot, toastMessage } = conflictState;
								setConflictState(null);
								if (store(pendingEntry, { publishSnapshot, force: true })) {
									notify(toastMessage ?? m.editor.conflict.resolved);
								}
							}}
						>
							{m.editor.conflict.keepMine}
						</Button>
					</>
				}
			>
				{conflictState ? (
					<div className="grid grid-cols-2 gap-4 text-type-label">
						<div className="flex flex-col gap-2 rounded-lg border border-divider bg-surface-1 p-3">
							<span className="font-semibold text-ink text-type-caption">{m.editor.conflict.mine}</span>
							<p className="m-0 font-semibold text-ink">{title || m.editor.titlePlaceholder}</p>
							{conflictState.pendingEntry.slug ? (
								<span className="font-mono text-label text-type-caption">/{conflictState.pendingEntry.slug}</span>
							) : null}
							<p className="m-0 whitespace-pre-line text-label">{collectBlockTexts(body.blocks).join("\n")}</p>
						</div>
						<div className="flex flex-col gap-2 rounded-lg border border-divider bg-surface-1 p-3">
							<span className="font-semibold text-ink text-type-caption">{m.editor.conflict.latest}</span>
							<p className="m-0 font-semibold text-ink">{titleOf(conflictState.server) || m.editor.titlePlaceholder}</p>
							{conflictState.server.slug ? (
								<span className="font-mono text-label text-type-caption">/{conflictState.server.slug}</span>
							) : null}
							<p className="m-0 whitespace-pre-line text-label">
								{collectBlockTexts(conflictState.server.body?.blocks ?? []).join("\n")}
							</p>
						</div>
					</div>
				) : null}
			</Dialog>

			<ConfirmDialog
				open={confirmLeave}
				onOpenChange={setConfirmLeave}
				title={m.editor.leaveTitle}
				description={m.editor.leaveNote}
				confirmLabel={m.editor.leaveConfirm}
				cancelLabel={m.cancel}
				danger
				onConfirm={() => {
					setConfirmLeave(false);
					navigate({ to: "/c/$collection", params: { collection } });
				}}
			/>
			<ConfirmDialog
				open={confirmRevert}
				onOpenChange={setConfirmRevert}
				title={m.editor.revertPublishedTitle}
				description={m.editor.revertPublishedNote}
				confirmLabel={m.editor.revertPublished}
				cancelLabel={m.cancel}
				onConfirm={revertToPublished}
			/>
			<ConfirmDialog
				open={confirmTrash}
				onOpenChange={setConfirmTrash}
				title={m.editor.more.trashTitle}
				description={m.editor.more.trashNote}
				confirmLabel={m.editor.more.toTrash}
				cancelLabel={m.cancel}
				danger
				onConfirm={moveToTrash}
			/>
			<ConfirmDialog
				open={confirmTrashTranslation}
				onOpenChange={setConfirmTrashTranslation}
				title={m.editor.translate.trashTranslationConfirm}
				description={m.editor.translate.trashTranslationNote}
				confirmLabel={m.editor.translate.trashTranslation}
				cancelLabel={m.cancel}
				danger
				onConfirm={trashCurrentTranslation}
			/>
			<PageToast toast={toast} />
		</div>
	);
}
