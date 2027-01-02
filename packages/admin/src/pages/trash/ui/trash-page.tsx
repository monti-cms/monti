import { PageShell, Toast } from "@monti-cms/ui";
import type { Folder } from "../../../data/types.ts";
import { useMixedSelection } from "../../../entities/folder/ui/use-mixed-selection.ts";
import {
	StatusBarScope,
	useStatusBarContext,
	useStatusBarFloatingBar,
} from "../../../entities/plugin/ui/status-bar-scope.tsx";
import { useEscapeKey } from "../../../shared/lib/use-escape-key.ts";
import { useLatestActions } from "../../../shared/lib/use-latest-actions.ts";
import { BulkContextMenuProvider } from "../../../shared/ui/bulk-context-menu.tsx";
import { ReadRefreshNotice } from "../../../shared/ui/read-refresh-notice.tsx";
import { ScopeScroll } from "../../../shared/ui/scope-scroll.tsx";
import { TrashHeader } from "./trash-header.tsx";
import { TrashBulkContextItems } from "./trash-menus.tsx";
import {
	TrashBulkBar,
	TrashConfirmDialog,
	TrashEmptyState,
	TrashLoadError,
	TrashLoadingState,
	TrashNoMatchState,
} from "./trash-states.tsx";
import { TrashTable } from "./trash-table.tsx";
import { useTrashActions } from "./use-trash-actions.ts";
import { useTrashData } from "./use-trash-data.ts";

const EMPTY_FOLDERS: readonly Folder[] = [];

/** 휴지통 화면(`/trash`). */
export function TrashPage() {
	return (
		<StatusBarScope>
			<TrashPageBody />
		</StatusBarScope>
	);
}

function TrashPageBody() {
	const data = useTrashData();
	const selection = useMixedSelection({
		scope: data.selectionScope,
		folders: EMPTY_FOLDERS,
		items: data.visibleItems,
		transitioning: false,
	});
	const { selectedIds, selected } = selection;
	const actions = useTrashActions({
		onDeselect: selection.deselect,
		onClearSelection: selection.clear,
	});

	useEscapeKey(selectedIds.size > 0, selection.clear);
	useStatusBarContext({ screen: "other" });
	useStatusBarFloatingBar(selectedIds.size > 0);

	const rowActions = useLatestActions({
		onRestore: actions.restoreOne,
		onDelete: actions.requestDeleteOne,
	});

	const ready = data.view !== "loading" && data.view !== "error";
	const emptyDisabled = !ready || data.totalCount === 0 || actions.pending;
	const emptyState = data.view === "noMatch" ? <TrashNoMatchState onClear={data.clearFilters} /> : undefined;
	const bulkContextMenu =
		selectedIds.size > 1 ? (
			<TrashBulkContextItems
				count={selectedIds.size}
				disabled={actions.pending}
				onBulkRestore={() => actions.restoreMany(selected.items)}
				onBulkDelete={() => actions.requestDeleteMany(selected.items)}
			/>
		) : undefined;

	return (
		<>
			<PageShell
				width="full"
				flushBottom
				header={
					<TrashHeader
						count={ready ? data.visibleCount : undefined}
						searchQuery={data.searchQuery}
						emptyDisabled={emptyDisabled}
						onSearchSubmit={data.submitSearch}
						onEmpty={actions.requestEmpty}
					/>
				}
				floatingBar={
					selectedIds.size > 0 ? (
						<TrashBulkBar
							count={selectedIds.size}
							pending={actions.pending}
							onClear={selection.clear}
							onBulkRestore={() => actions.restoreMany(selected.items)}
							onBulkDelete={() => actions.requestDeleteMany(selected.items)}
						/>
					) : undefined
				}
				toast={
					actions.notice ? (
						<Toast>
							<span>{actions.notice.message}</span>
						</Toast>
					) : undefined
				}
			>
				{ready ? <ScopeScroll scope={data.selectionScope} /> : null}
				{ready ? <ReadRefreshNotice state={data.readState} /> : null}
				{data.view === "loading" ? (
					<TrashLoadingState />
				) : data.view === "error" ? (
					<TrashLoadError onRetry={data.refetch} />
				) : data.view === "empty" ? (
					<TrashEmptyState />
				) : (
					<BulkContextMenuProvider menu={bulkContextMenu}>
						<TrashTable
							items={data.visibleItems}
							schema={data.schema}
							selectedIds={selectedIds}
							kind={data.kind}
							sort={data.sort}
							order={data.order}
							columnWidths={data.columnWidths}
							pending={actions.pending}
							emptyState={emptyState}
							rowActions={rowActions}
							onSelectKind={data.selectKind}
							onSelectSort={data.selectSort}
							onResizeColumns={data.resizeColumns}
							onResetColumnWidths={data.resetColumnWidths}
							onToggleSelect={selection.toggle}
						/>
					</BulkContextMenuProvider>
				)}
			</PageShell>
			<TrashConfirmDialog
				state={actions.confirm}
				totalCount={data.totalCount}
				hasAnyFolder={data.hasAnyFolder}
				onClose={actions.closeConfirm}
				onConfirm={actions.confirmDelete}
			/>
		</>
	);
}
