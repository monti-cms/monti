import { DocEditor, useUnsavedGuard } from "@monti-cms/admin";
import {
	Banner,
	Button,
	ConfirmDialog,
	Dialog,
	EmptyState,
	MontiMotion,
	ScrollArea,
	Skeleton,
	Textarea,
} from "@monti-cms/ui";
import { useQuery } from "@tanstack/react-query";
import { type RefObject, useEffect, useRef } from "react";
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

/** 한 열로 이어지는 조각의 내용: 링크 · 제목 · 태그 · 연결된 글 · 본문. */
function Editor({
	item,
	state,
	session,
	error,
}: {
	item: InboxDetail;
	state: ItemState;
	session: ItemSession;
	error: string | undefined;
}) {
	const { api, m, mediaFolder } = useInboxUi();
	const { draft, failure } = state;
	const message = failure === undefined ? error : failure === "conflict" ? m.conflict : m.saveError;
	return (
		<div className="mx-auto flex w-full max-w-155 flex-col gap-5">
			{message ? <Banner tone="error">{message}</Banner> : null}
			{item.link ? <SourceCard link={item.link} /> : null}
			<Textarea
				variant="title"
				rows={1}
				aria-label={m.titleField}
				placeholder={m.titleField}
				value={draft.title}
				onChange={(event) => session.change({ title: event.target.value.replaceAll("\n", " ") })}
			/>
			{/* 본문 편집기는 비어 있어도 키가 커서, 태그와 연결된 글을 그 아래 두면 스크롤해야 보인다. */}
			<TagEditor tags={draft.tags} onChange={(tags) => session.change({ tags })} />
			<LinkedEntries entries={item.entries} />
			<DocEditor
				doc={item.body ?? EMPTY_BODY}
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
	/** 버려도 되는 것을 확인한 뒤 창을 닫는다. */
	onClosed: () => void;
	/** 다른 조각을 열기 전에 저장하지 않은 변경을 버려도 되는지 묻는 함수를 여기에 둔다. */
	leave: RefObject<() => Promise<boolean>>;
}

/** 조각 하나를 읽고 고치는 한 열짜리 창. */
export function DetailDialog({ id, onClosed, leave }: DetailDialogProps) {
	const { api, m } = useInboxUi();
	const query = useQuery(itemOptions(api, id));
	const { session, state } = useItemSession(query.data);
	const { confirmDiscard } = useUnsavedGuard(state !== undefined && state.draft !== state.saved);
	const actions = useItemActions(id, session, onClosed);
	const { promotion, asking, setAsking } = actions;
	const item = query.data;
	// 확인 창을 누르는 것이 이 창의 바깥을 누른 것으로 다시 들어와도 한 번만 묻는다.
	const closing = useRef(false);
	const close = async () => {
		if (closing.current) return;
		closing.current = true;
		if (await confirmDiscard()) onClosed();
		closing.current = false;
	};
	useEffect(() => {
		leave.current = confirmDiscard;
		return () => {
			leave.current = async () => true;
		};
	}, [leave, confirmDiscard]);

	return (
		<Dialog
			open
			size="lg"
			onOpenChange={() => void close()}
			title={m.detail}
			closeLabel={m.close}
			headerActions={state ? <SaveStatus state={state} /> : undefined}
			actions={
				item && session && state ? (
					<DetailFooter
						status={item.status}
						busy={actions.busy}
						saving={state.saving}
						onStatus={() => void actions.toggleStatus(item.status)}
						onRemove={() => setAsking("remove")}
						onSave={() => void session.save().catch(() => {})}
						onPromote={() => setAsking("promote")}
					/>
				) : undefined
			}
		>
			{item && session && state ? (
				// 본문 손잡이가 글과 함께 스크롤되고 잘리게, 스크롤은 창이 아니라 이 칸이 한다.
				<div className="flex h-full flex-col">
					<ScrollArea corner="none">
						<Editor item={item} state={state} session={session} error={actions.error} />
					</ScrollArea>
				</div>
			) : query.isError ? (
				<LoadFailure error={query.error} onRetry={() => void query.refetch()} />
			) : (
				<div role="status" aria-label={m.loading} className="mx-auto flex w-full max-w-155 flex-col gap-5">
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
				onClose={() => setAsking(undefined)}
				onPromote={() => void actions.promote()}
			/>
			<PromoteWarnings promotion={promotion} onClose={onClosed} />
		</Dialog>
	);
}
