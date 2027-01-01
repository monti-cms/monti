import { DocEditor, useUnsavedGuard } from "@monti-cms/admin";
import {
	Banner,
	Button,
	ConfirmDialog,
	DetailItem,
	DetailList,
	Dialog,
	Divider,
	EmptyState,
	MontiMotion,
	ScrollArea,
	Skeleton,
	Textarea,
} from "@monti-cms/ui";
import { useQuery } from "@tanstack/react-query";
import { type RefObject, useCallback, useEffect, useRef } from "react";
import { codeOf, ensureUploadFolder, type InboxDetail } from "./client.ts";
import { DetailFooter } from "./detail-footer.tsx";
import { useInboxUi } from "./inbox-context.tsx";
import type { ItemSession, ItemState } from "./item-session.ts";
import { LinkedEntries } from "./linked-entries.tsx";
import { PromoteDialog, PromoteWarnings } from "./promote.tsx";
import { itemOptions } from "./queries.ts";
import { SourceCard } from "./source-card.tsx";
import { TagEditor } from "./tag-editor.tsx";
import { useItemActions } from "./use-item-actions.ts";
import { useItemSession } from "./use-item-session.ts";

const EMPTY_BODY = { blocks: [] };

/** 읽지 못한 조각: 사라졌으면 닫기만, 아니면 다시 읽기. */
function LoadFailure({ error, onRetry }: { error: unknown; onRetry: () => void }) {
	const { m } = useInboxUi();
	const missing = codeOf(error) === "NOT_FOUND";
	return (
		<div role="alert" className="flex h-full items-center justify-center">
			<EmptyState
				illustration={<MontiMotion state={missing ? "empty" : "problem"} size="lg" />}
				title={missing ? m.missing : m.detailError}
				action={missing ? undefined : <Button onClick={onRetry}>{m.retry}</Button>}
			/>
		</div>
	);
}

/** 한 열로 이어지는 조각의 내용: 제목 → 정돈된 메타 구역(출처 · 태그 · 연결된 글) → 구분선 → 본문. */
function Editor({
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
		<div className="flex w-full flex-col gap-4 px-6 py-4">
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
				variant="title"
				rows={1}
				disabled={busy}
				aria-label={m.titleField}
				placeholder={item.link?.title || m.titleField}
				value={draft.title}
				onChange={(event) => session.change({ title: event.target.value.replaceAll("\n", " ") })}
			/>
			<DetailList>
				{item.link ? (
					<DetailItem label={m.source}>
						<SourceCard link={item.link} />
					</DetailItem>
				) : null}
				<DetailItem label={m.tags}>
					<TagEditor tags={draft.tags} disabled={busy} onChange={(tags) => session.change({ tags })} />
				</DetailItem>
				{item.entries.length > 0 ? (
					<DetailItem label={m.linkedEntries}>
						<LinkedEntries entries={item.entries} />
					</DetailItem>
				) : null}
			</DetailList>
			<Divider />
			<DocEditor
				key={revision}
				doc={draft.body ?? EMPTY_BODY}
				readOnly={busy}
				onChange={(body) => session.change({ body })}
				uploadFolderId={() => ensureUploadFolder(api, mediaFolder)}
			/>
		</div>
	);
}

function SaveStatus({ state }: { state: ItemState }) {
	const { m } = useInboxUi();
	const { draft, saved, saving, stored, failure } = state;
	const done = stored && draft === saved && failure === undefined;
	return (
		<span role="status" className="text-ink-soft text-type-label">
			{saving ? m.saving : done ? m.saved : ""}
		</span>
	);
}

export interface DetailDialogProps {
	id: string;
	/** 버려도 되는 것을 확인한 뒤 창을 닫는다. 이미 다른 화면으로 옮겨 가는 중이면 `navigated: true`다. */
	onClosed: (options?: { navigated?: boolean }) => void;
	/** 다른 조각을 열기 전에 저장하지 않은 변경을 버려도 되는지 묻는 함수를 여기에 둔다. */
	leave: RefObject<() => Promise<boolean>>;
}

/** 모달이 열린 동안 본문 편집기 바깥(헤더 · 푸터 · 배경 포함)에 파일을 놓아도 브라우저가 파일을 열어 화면을 떠나지 않게 막는다. */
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

/** 조각 하나를 읽고 고치는 한 열짜리 창. */
export function DetailDialog({ id, onClosed, leave }: DetailDialogProps) {
	useBlockOuterFileDrop();
	const { api, m } = useInboxUi();
	const query = useQuery(itemOptions(api, id));
	const { session, state, revision, reset } = useItemSession(query.data);
	const { confirmDiscard } = useUnsavedGuard(state !== undefined && state.draft !== state.saved);
	const actions = useItemActions(id, session, () => onClosed());
	const { promotion, asking, setAsking } = actions;
	const item = query.data;
	const askLeave = useCallback(async () => {
		session?.pause();
		const left = await confirmDiscard();
		if (left) session?.discard();
		else session?.resume();
		return left;
	}, [confirmDiscard, session]);
	// 확인 창을 누르는 것이 이 창의 바깥을 누른 것으로 다시 들어와도 한 번만 묻는다.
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
		// 재조회가 실패하면 캐시의 옛 `data`로 로컬 수정을 덮어쓰지 않고 유지한다.
		if (!result.isError && result.data) reset(result.data);
	};
	const heading = item
		? `${new Intl.DateTimeFormat(api.language, { dateStyle: "medium" }).format(new Date(item.created_at))} · ${
				item.status === "inbox" ? m.title : m.archived
			}`
		: m.detail;

	return (
		<Dialog
			open
			size="reading"
			onOpenChange={() => void close()}
			title={heading}
			closeLabel={m.close}
			headerActions={state ? <SaveStatus state={state} /> : undefined}
			actions={
				item && session && state ? (
					<DetailFooter
						status={item.status}
						busy={actions.busy}
						saving={state.saving}
						dirty={state.draft !== state.saved || state.failure !== undefined}
						onStatus={() => void actions.toggleStatus(item.status)}
						onRemove={() => setAsking("remove")}
						onSave={() => void session.save().catch(() => {})}
						onPromote={() => {
							promotion.reset();
							setAsking("promote");
						}}
					/>
				) : undefined
			}
		>
			{item && session && state ? (
				// 본문 손잡이가 글과 함께 스크롤되고 잘리게, 스크롤은 창이 아니라 모달 끝에 붙은 이 칸이 한다.
				<ScrollArea corner="none">
					<Editor
						item={item}
						state={state}
						session={session}
						revision={revision}
						busy={actions.busy}
						error={actions.error}
						onReload={() => void reload()}
					/>
				</ScrollArea>
			) : query.isError ? (
				<LoadFailure error={query.error} onRetry={() => void query.refetch()} />
			) : (
				<div role="status" aria-label={m.loading} className="flex w-full flex-col gap-5 px-6 py-4">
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
				onClose={() => {
					promotion.reset();
					setAsking(undefined);
				}}
				onPromote={() => void actions.promote()}
			/>
			<PromoteWarnings promotion={promotion} onClose={onClosed} />
		</Dialog>
	);
}
