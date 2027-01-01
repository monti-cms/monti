import { DocEditor, useUnsavedGuard } from "@monti-cms/admin";
import {
	Banner,
	BlockBox,
	Button,
	ConfirmDialog,
	Dialog,
	Divider,
	EmptyState,
	Icon,
	ItemLink,
	MontiMotion,
	ScrollArea,
	Skeleton,
	Textarea,
	Thumbnail,
	Tooltip,
} from "@monti-cms/ui";
import { useQuery } from "@tanstack/react-query";
import { Archive, ArchiveRestore, ArrowUpRight, FilePlus2, Link2, Trash2 } from "lucide-react";
import { type RefObject, useCallback, useEffect, useRef } from "react";
import type { InboxLink } from "../../types.ts";
import { codeOf, ensureUploadFolder, type InboxDetail } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import type { ItemSession, ItemState } from "./item-session.ts";
import { nameOf, safeUrl, siteOf } from "./item-text.ts";
import { LinkedEntries } from "./linked-entries.tsx";
import { PromoteDialog, PromoteWarnings } from "./promote.tsx";
import { itemOptions } from "./queries.ts";
import { TagEditor } from "./tag-editor.tsx";
import { useItemActions } from "./use-item-actions.ts";
import { useItemSession } from "./use-item-session.ts";

const EMPTY_BODY = { blocks: [] };

/** 읽지 못한 조각: 사라졌으면 닫기만, 아니면 다시 읽기. */
function LoadFailure({ error, onRetry }: { error: unknown; onRetry: () => void }) {
	const { m } = useInboxUi();
	const missing = codeOf(error) === "NOT_FOUND";
	return (
		<div role="alert" className="flex items-center justify-center px-6 py-12">
			<EmptyState
				illustration={<MontiMotion state={missing ? "empty" : "problem"} size="lg" />}
				title={missing ? m.missing : m.detailError}
				action={missing ? undefined : <Button onClick={onRetry}>{m.retry}</Button>}
			/>
		</div>
	);
}

/** 링크 조각의 컴팩트 출처 카드: 썸네일 · 링크 제목 · 설명 · 도메인. */
function SourceCard({ link }: { link: InboxLink }) {
	const { m } = useInboxUi();
	const source = safeUrl(link.url);
	const image = safeUrl(link.image);
	const site = siteOf(link);
	const heading = link.title || site;
	const inner = (
		<div className="flex min-w-0 items-center gap-3 px-3 py-2.5">
			<Thumbnail>
				{image ? <img src={image} alt="" className="size-full object-cover" /> : <Icon icon={Link2} size="sm" />}
			</Thumbnail>
			<div className="flex min-w-0 flex-1 flex-col gap-0.5">
				<span className="truncate font-semibold text-ink text-type-menu">{heading}</span>
				{link.description ? <span className="truncate text-ink-soft text-type-caption">{link.description}</span> : null}
				<span className="inline-flex items-center gap-1 text-ink-soft text-type-caption">
					<span className="truncate">{site}</span>
					{source ? <Icon icon={ArrowUpRight} size="sm" soft /> : null}
				</span>
			</div>
		</div>
	);
	return (
		<BlockBox surface="fill" pointable={source !== undefined} corner="control">
			{source ? (
				<ItemLink
					fit="cover"
					href={source}
					target="_blank"
					rel="noopener noreferrer"
					aria-label={`${m.openSource}: ${heading}`}
				>
					<span className="sr-only">{heading}</span>
				</ItemLink>
			) : null}
			{inner}
		</BlockBox>
	);
}

/** 내용 중심 본문 구역: 헤더 · 하단 띠와 동일한 20px(`px-5`) 좌우 축으로 제목 · 출처 카드 · 본문을 일직선 정렬한다. */
function EditorBody({
	item,
	state,
	session,
	revision,
	busy,
	error,
	onReload,
}: {
	item: InboxDetail;
	state: ItemState;
	session: ItemSession;
	revision: number;
	busy: boolean;
	error: string | undefined;
	onReload: () => void;
}) {
	const { api, m, mediaFolder } = useInboxUi();
	const { draft, failure } = state;
	const message = failure === undefined ? error : failure === "conflict" ? m.conflict : m.saveError;
	return (
		<div className="flex w-full flex-col gap-3 px-5 pt-1 pb-4">
			{message ? (
				<Banner tone="error">
					<span className="flex items-center justify-between gap-2">
						<span>{message}</span>
						{failure === "conflict" ? (
							<Button size="xs" onClick={onReload}>
								{m.reload}
							</Button>
						) : null}
					</span>
				</Banner>
			) : null}
			<Textarea
				variant="page-title"
				rows={1}
				disabled={busy}
				aria-label={m.titleField}
				placeholder={m.titleField}
				value={draft.title}
				onChange={(event) => session.change({ title: event.target.value.replaceAll("\n", " ") })}
			/>
			{item.link ? <SourceCard link={item.link} /> : null}
			<DocEditor
				key={revision}
				compact
				doc={draft.body ?? EMPTY_BODY}
				readOnly={busy}
				onChange={(body) => session.change({ body })}
				uploadFolderId={() => ensureUploadFolder(api, mediaFolder)}
			/>
		</div>
	);
}

/** 상단바 왼쪽: 모은 날 · 상태, 그리고 변경 시 드러나는 명시적 저장 단추와 저장 상태. */
function HeaderMeta({
	item,
	state,
	busy,
	onSave,
}: {
	item: InboxDetail;
	state: ItemState;
	busy: boolean;
	onSave: () => void;
}) {
	const { api, m } = useInboxUi();
	const { draft, saved, saving, stored, failure } = state;
	const dirty = draft !== saved || failure !== undefined;
	const done = stored && !dirty;
	const createdText = `${new Intl.DateTimeFormat(api.language, { dateStyle: "medium" }).format(
		new Date(item.created_at),
	)} · ${item.status === "inbox" ? m.title : m.archived}`;
	return (
		<div className="flex min-w-0 items-center gap-2">
			<span className="truncate text-ink-soft text-type-label">{createdText}</span>
			{dirty ? (
				<Button size="xs" loading={saving} disabled={busy} onClick={onSave}>
					{m.save}
				</Button>
			) : null}
			{saving || done ? (
				<span role="status" className="shrink-0 text-ink-soft text-type-label">
					{saving ? m.saving : m.saved}
				</span>
			) : null}
		</div>
	);
}

export interface DetailDialogProps {
	id: string;
	/** 버려도 되는 것을 확인한 뒤 창을 닫는다. 이미 다른 화면으로 옮겨 가는 중이면 `navigated: true`다. */
	onClosed: (options?: { navigated?: boolean }) => void;
	/** 보관 · 복원 · 삭제처럼 조각이 현재 목록에서 빠졌을 때 알린다. */
	onMutated?: (id: string) => void;
	/** 다른 조각을 열기 전에 저장하지 않은 변경을 버려도 되는지 묻는 함수를 여기에 둔다. */
	leave: RefObject<() => Promise<boolean>>;
}

/** 모달이 열린 동안 본문 편집기 바깥(헤더 · 배경 포함)에 파일을 놓아도 브라우저가 파일을 열어 화면을 떠나지 않게 막는다. */
function useBlockOuterFileDrop() {
	useEffect(() => {
		const block = (event: DragEvent) => {
			if (!event.dataTransfer?.types.includes("Files")) return;
			if (event.target instanceof Element && event.target.closest(".ProseMirror")) return;
			event.preventDefault();
		};
		window.addEventListener("dragover", block);
		window.addEventListener("drop", block);
		return () => {
			window.removeEventListener("dragover", block);
			window.removeEventListener("drop", block);
		};
	}, []);
}

/** 조각 하나를 읽고 고치는 내용 맞춤 카드형 모달: 상단 날짜·도구, 가운데 제목·본문, 하단 태그·연결된 글. */
export function DetailDialog({ id, onClosed, onMutated, leave }: DetailDialogProps) {
	useBlockOuterFileDrop();
	const { api, m } = useInboxUi();
	const query = useQuery(itemOptions(api, id));
	const { session, state, revision, reset } = useItemSession(query.data);
	const { confirmDiscard } = useUnsavedGuard(state !== undefined && state.draft !== state.saved);
	const actions = useItemActions(id, session, () => {
		onMutated?.(id);
		onClosed();
	});
	const { promotion, asking, setAsking } = actions;
	const item = query.data;
	const askLeave = useCallback(async () => {
		session?.pause();
		const left = await confirmDiscard();
		if (left) session?.discard();
		else session?.resume();
		return left;
	}, [confirmDiscard, session]);
	const closing = useRef(false);
	const close = async () => {
		if (closing.current || actions.busy) return;
		closing.current = true;
		if (await askLeave()) onClosed();
		closing.current = false;
	};
	useEffect(() => {
		leave.current = askLeave;
		return () => {
			leave.current = async () => true;
		};
	}, [leave, askLeave]);
	const reload = async () => {
		const result = await query.refetch();
		if (!result.isError && result.data) reset(result.data);
	};
	const accessibleTitle = item ? nameOf(item, m) : m.detail;
	const hasBodyContent = (state?.draft.body?.blocks.length ?? 0) > 0;

	return (
		<Dialog
			open
			size="reading"
			hideTitle
			onOpenChange={() => void close()}
			title={accessibleTitle}
			closeLabel={m.close}
			headerStart={
				item && state && session ? (
					<HeaderMeta
						item={item}
						state={state}
						busy={actions.busy}
						onSave={() => void session.save().catch(() => {})}
					/>
				) : undefined
			}
			headerActions={
				item && session && state ? (
					<>
						<Tooltip label={m.promote}>
							<Button
								variant="quiet"
								size="sm"
								iconOnly
								aria-label={m.promote}
								disabled={actions.busy}
								onClick={() => {
									promotion.reset();
									setAsking("promote");
								}}
							>
								<Icon icon={FilePlus2} size="sm" />
							</Button>
						</Tooltip>
						<Tooltip label={item.status === "inbox" ? m.archive : m.restore}>
							<Button
								variant="quiet"
								size="sm"
								iconOnly
								aria-label={item.status === "inbox" ? m.archive : m.restore}
								disabled={actions.busy}
								onClick={() => void actions.toggleStatus(item.status)}
							>
								<Icon icon={item.status === "inbox" ? Archive : ArchiveRestore} size="sm" />
							</Button>
						</Tooltip>
						<Tooltip label={m.remove}>
							<Button
								variant="quiet"
								size="sm"
								iconOnly
								aria-label={m.remove}
								disabled={actions.busy}
								onClick={() => setAsking("remove")}
							>
								<Icon icon={Trash2} size="sm" />
							</Button>
						</Tooltip>
					</>
				) : undefined
			}
		>
			{item && session && state ? (
				<>
					<ScrollArea corner="none">
						<EditorBody
							item={item}
							state={state}
							session={session}
							revision={revision}
							busy={actions.busy}
							error={actions.error}
							onReload={() => void reload()}
						/>
					</ScrollArea>
					<div className="flex flex-none flex-col">
						<Divider />
						{/* 태그가 30개까지 늘어나도 본문 스크롤 영역이 0으로 눌리지 않게 하단 띠 높이를 제한한다. */}
						<div className="flex max-h-24 flex-wrap items-center justify-between gap-x-4 gap-y-2 overflow-y-auto px-5 py-3">
							<TagEditor
								tags={state.draft.tags}
								disabled={actions.busy}
								onChange={(tags) => session.change({ tags })}
							/>
							<LinkedEntries entries={item.entries} />
						</div>
					</div>
				</>
			) : query.isError ? (
				<LoadFailure error={query.error} onRetry={() => void query.refetch()} />
			) : (
				<div role="status" aria-label={m.loading} className="flex w-full flex-col gap-4 px-5 pt-2 pb-8">
					<Skeleton corner="control" height="control" motion="delayed" />
					<Skeleton height="line" motion="delayed" />
				</div>
			)}
			<ConfirmDialog
				danger
				open={asking === "remove"}
				onOpenChange={() => setAsking(undefined)}
				pending={actions.busy}
				title={m.removeTitle}
				description={m.removeDescription}
				confirmLabel={m.remove}
				cancelLabel={m.cancel}
				onConfirm={() => void actions.remove()}
			/>
			<PromoteDialog
				open={asking === "promote" && promotion.made === undefined}
				promotion={promotion}
				count={1}
				showIncludeBody={hasBodyContent}
				onClose={() => {
					promotion.reset();
					setAsking(undefined);
				}}
				onPromote={(includeBody) => void actions.promote(includeBody)}
			/>
			<PromoteWarnings promotion={promotion} onClose={onClosed} />
		</Dialog>
	);
}
