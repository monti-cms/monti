import type { AdminPluginApi, AdminPluginContext, AdminPluginEditorViewProps } from "@monti-cms/admin";
import {
	Banner,
	Button,
	EditorShell,
	EditorTopbar,
	EmptyState,
	Icon,
	MontiMotion,
	ScrollArea,
	SegmentedControl,
	Tooltip,
} from "@monti-cms/ui";
import { useQuery } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { LanguageProvider, useMessages } from "./language.tsx";
import { failureText, RemoveDialog, RestoreDialog } from "./revision-dialogs.tsx";
import { RevisionDocument, type RevisionViewMode } from "./revision-document.tsx";
import { RevisionListPanel } from "./revision-list-panel.tsx";
import { useRevisionActions } from "./use-revision-actions.ts";
import { revisionsOf, useRevisionList } from "./use-revision-list.ts";

/** 발행 이력 화면. 글이나 언어를 옮기면 고른 이력과 열린 확인 창을 버리고 그 글의 최신 이력부터 다시 연다. */
export function HistoryView(props: AdminPluginEditorViewProps) {
	const { api, context } = props;
	return (
		<LanguageProvider language={api.language}>
			<History key={`${context.entryId}:${context.locale}`} {...props} />
		</LanguageProvider>
	);
}

/** 고른 이력의 스냅샷과, 지금 작업본에 복원해 본 결과(시험 실행). */
function useSelectedRevision(api: AdminPluginApi, context: AdminPluginContext, id: string | undefined) {
	const version = context.entry?.version;
	const detail = useQuery({
		queryKey: ["revisions", "detail", id],
		queryFn: ({ signal }) => revisionsOf(api).get({ id: id as string }, { signal }),
		enabled: id !== undefined,
		staleTime: Number.POSITIVE_INFINITY,
	});
	const check = useQuery({
		queryKey: ["revisions", "check", id, version],
		queryFn: ({ signal }) =>
			revisionsOf(api).restore({ id: id as string, expected_version: version }, { dryRun: true, signal }),
		enabled: id !== undefined && version !== undefined,
		// 복원 시험 실행은 쓰기 작업이므로 읽기 자동 재시도를 적용하지 않는다.
		retry: false,
	});
	return { detail, check };
}

/** 가운데 놓는 불러오기 실패 안내. */
function LoadFailure({ title, onRetry }: { title: string; onRetry: () => void }) {
	const m = useMessages();
	return (
		<div role="alert" className="flex flex-1 items-center justify-center p-8">
			<EmptyState
				illustration={<MontiMotion state="problem" size="xl" />}
				title={title}
				action={
					<Button variant="primary" onClick={onRetry}>
						{m.retry}
					</Button>
				}
			/>
		</div>
	);
}

function Loading() {
	const m = useMessages();
	return (
		<output className="flex flex-1 animate-delayed-reveal items-center justify-center text-ink-soft text-type-body">
			{m.loading}
		</output>
	);
}

/** 복원해 보지 못한 까닭. 글이 다른 곳에서 바뀌었으면 다시 해 보아도 같으므로 `다시 시도`를 두지 않는다. */
function CheckFailure({ error, onRetry }: { error: unknown; onRetry: () => void }) {
	const m = useMessages();
	const text = failureText(m, error, m.checkError);
	return (
		<Banner tone="error">
			{text === m.conflict ? (
				text
			) : (
				<div className="flex items-center justify-between gap-3">
					<span>{text}</span>
					<Button variant="secondary" size="sm" onClick={onRetry}>
						{m.retry}
					</Button>
				</div>
			)}
		</Banner>
	);
}

function History({ api, context, onClose }: AdminPluginEditorViewProps) {
	const m = useMessages();
	const list = useRevisionList(api, context);
	const { items, query } = list;
	// 고르지 않은 동안은 늘 최신 이력을 본다.
	const [pickedId, setPickedId] = useState<string | null>(null);
	const [mode, setMode] = useState<RevisionViewMode>("changes");
	const [dialog, setDialog] = useState<"restore" | "remove" | null>(null);
	const selected = items.find(({ id }) => id === pickedId) ?? items[0];
	const { detail, check } = useSelectedRevision(api, context, selected?.id);
	const actions = useRevisionActions(api);

	const closeDialog = () => {
		setDialog(null);
		actions.reset();
	};
	const remove = () => {
		if (!selected) return;
		const at = items.indexOf(selected);
		const next = items[at + 1] ?? items[at - 1];
		actions.remove(selected.id, () => {
			setPickedId(next?.id ?? null);
			closeDialog();
		});
	};

	return (
		<EditorShell
			flushBottom
			sidePanelBeside
			sidePanel={
				selected ? (
					<RevisionListPanel list={list} selected={selected} disabled={actions.pending} onSelect={setPickedId} />
				) : undefined
			}
		>
			<EditorTopbar
				onBack={onClose}
				backLabel={m.back}
				actions={
					selected ? (
						<>
							<SegmentedControl
								aria-label={m.view}
								options={[
									{ value: "changes", label: m.changes },
									{ value: "original", label: m.original },
								]}
								value={mode}
								onValueChange={(next) => setMode(next === "original" ? "original" : "changes")}
							/>
							<Tooltip label={m.remove}>
								<Button
									variant="quiet"
									iconOnly
									aria-label={m.remove}
									disabled={actions.pending}
									onClick={() => setDialog("remove")}
								>
									<Icon icon={Trash2} />
								</Button>
							</Tooltip>
							<Button
								variant="primary"
								disabled={actions.pending || !detail.data || !check.data || check.isError}
								onClick={() => setDialog("restore")}
							>
								{m.restore}
							</Button>
						</>
					) : undefined
				}
			/>
			{selected && detail.data ? (
				<ScrollArea key={selected.id} corner="none">
					<RevisionDocument
						api={api}
						context={context}
						item={selected}
						revision={detail.data}
						mode={mode}
						banner={
							check.isError ? <CheckFailure error={check.error} onRetry={() => void check.refetch()} /> : undefined
						}
					/>
				</ScrollArea>
			) : selected && detail.isError ? (
				<LoadFailure title={m.detailError} onRetry={() => void detail.refetch()} />
			) : !selected && query.isError ? (
				<LoadFailure title={m.listError} onRetry={() => void query.refetch()} />
			) : !selected && query.isSuccess ? (
				<div className="flex flex-1 items-center justify-center p-8">
					<EmptyState
						illustration={<MontiMotion state="empty" size="xl" />}
						title={m.emptyTitle}
						description={m.emptyDescription}
					/>
				</div>
			) : (
				<Loading />
			)}
			{selected ? (
				<>
					<RestoreDialog
						open={dialog === "restore"}
						context={context}
						warnings={check.data?.warnings ?? []}
						version={selected.version}
						pending={actions.pending}
						error={actions.restoreError}
						onClose={closeDialog}
						onConfirm={() => actions.restore(selected.id, onClose)}
					/>
					<RemoveDialog
						open={dialog === "remove"}
						version={selected.version}
						pending={actions.pending}
						error={actions.removeError}
						onClose={closeDialog}
						onConfirm={remove}
					/>
				</>
			) : null}
		</EditorShell>
	);
}
