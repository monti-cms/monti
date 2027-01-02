import { Banner, Button, ConfirmDialog, EmptyState, MontiMotion, PageCanvas } from "@monti-cms/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import type { Template } from "../../../data/types.ts";
import { mediaQueries } from "../../../entities/media/api/queries.ts";
import { schemaQueries, templateQueries } from "../../../entities/schema/api/queries.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { errorMessage, useMessages } from "../../../shared/i18n/i18n.tsx";
import { useWriteLock } from "../../../shared/lib/use-write-lock.ts";
import { usePref } from "../../../shared/settings/prefs.ts";
import {
	bodyCollectionsOf,
	filterAndSortTemplates,
	type SortOrder,
	type TemplateSortKey,
	toggleToolsSort,
} from "../model/tools-model.ts";
import { TemplatesTable } from "./templates-table.tsx";

export interface TemplatesTabProps {
	searchQuery: string;
	collectionFilter: string | null;
	onCollectionFilterChange: (next: string | null) => void;
	onClearFilters: () => void;
	onCreateTemplate: () => void;
	onEditTemplate: (id: string) => void;
	onNotify: (message: string) => void;
}

/** 도구 화면의 `템플릿` 탭 본문. */
export function TemplatesTab({
	searchQuery,
	collectionFilter,
	onCollectionFilterChange,
	onClearFilters,
	onCreateTemplate,
	onEditTemplate,
	onNotify,
}: TemplatesTabProps) {
	const client = useAdminClient();
	const queryClient = useQueryClient();
	const m = useMessages();
	const lock = useWriteLock();
	const [toolsView, setToolsView] = usePref("toolsView");
	const [sortState, setSortState] = useState<{ sort: TemplateSortKey; order: SortOrder }>({
		sort: "updated_at",
		order: "desc",
	});
	const [deleteTarget, setDeleteTarget] = useState<Template | null>(null);

	const schemaQuery = useQuery(schemaQueries.get(client));
	const templatesQuery = useQuery(templateQueries.list(client));
	const bodyCollections = useMemo(() => bodyCollectionsOf(schemaQuery.data), [schemaQuery.data]);
	const hasBodyCollections = bodyCollections.length > 0;

	const collectionOptions = useMemo(() => {
		const keys = new Set<string>(bodyCollections);
		for (const item of templatesQuery.data ?? []) keys.add(item.collection);
		return [...keys].map((value) => ({
			value,
			label: schemaQuery.data?.collections[value]?.label ?? value,
		}));
	}, [bodyCollections, schemaQuery.data, templatesQuery.data]);

	const visibleItems = useMemo(
		() =>
			filterAndSortTemplates(templatesQuery.data ?? [], {
				collection: collectionFilter,
				search: searchQuery,
				sort: sortState.sort,
				order: sortState.order,
				collectionLabel: (key) => schemaQuery.data?.collections[key]?.label ?? key,
			}),
		[collectionFilter, schemaQuery.data, searchQuery, sortState.order, sortState.sort, templatesQuery.data],
	);

	const handleConfirmDelete = () => {
		if (deleteTarget === null) return;
		const target = deleteTarget;
		void lock.run(async () => {
			try {
				await client.templates.delete({ id: target.id });
				setDeleteTarget(null);
				await Promise.all([
					queryClient.invalidateQueries({ queryKey: templateQueries.all }),
					queryClient.invalidateQueries({ queryKey: mediaQueries.all }),
				]);
				onNotify(m.templates.removed);
			} catch (error) {
				setDeleteTarget(null);
				onNotify(errorMessage(m, error));
				await queryClient.invalidateQueries({ queryKey: templateQueries.all });
			}
		});
	};

	const renderBody = () => {
		if (templatesQuery.isPending || schemaQuery.isPending) {
			return (
				<output className="flex animate-delayed-reveal items-center justify-center py-20 text-ink-soft text-type-menu">
					{m.list.loading}
				</output>
			);
		}
		if (templatesQuery.isLoadingError) {
			return (
				<div className="py-6">
					<Banner tone="error">
						<div className="flex items-center justify-between gap-3">
							<span>{m.templates.loadErrorTitle}</span>
							<Button variant="secondary" size="sm" onClick={() => void templatesQuery.refetch()}>
								{m.list.retry}
							</Button>
						</div>
					</Banner>
				</div>
			);
		}
		const allItems = templatesQuery.data ?? [];
		if (allItems.length === 0) {
			return (
				<PageCanvas>
					<div className="flex min-h-60 flex-1 items-center justify-center py-20">
						<EmptyState
							illustration={<MontiMotion state="empty" size="xl" />}
							title={hasBodyCollections ? m.templates.empty.title : m.templates.noBodyCollectionsTitle}
							description={
								hasBodyCollections ? m.templates.empty.description : m.templates.noBodyCollectionsDescription
							}
							action={
								hasBodyCollections ? (
									<Button variant="brand" onClick={onCreateTemplate}>
										{m.templates.create}
									</Button>
								) : undefined
							}
						/>
					</div>
				</PageCanvas>
			);
		}
		const noMatch =
			visibleItems.length === 0 ? (
				<EmptyState
					illustration={<MontiMotion state="search" size="xl" />}
					title={m.templates.noMatch.title}
					description={m.templates.noMatch.description}
					action={
						<Button variant="secondary" onClick={onClearFilters}>
							{m.templates.noMatch.clear}
						</Button>
					}
				/>
			) : undefined;

		return (
			<TemplatesTable
				items={visibleItems}
				schema={schemaQuery.data}
				collectionFilter={collectionFilter}
				collectionOptions={collectionOptions}
				sort={sortState.sort}
				order={sortState.order}
				columnWidths={toolsView.templatesColumnWidths}
				pending={lock.pending}
				emptyState={noMatch}
				actions={{
					onEdit: (item) => onEditTemplate(item.id),
					onDelete: (item) => setDeleteTarget(item),
				}}
				onSelectCollection={onCollectionFilterChange}
				onSelectSort={(key) => setSortState((prev) => toggleToolsSort(prev, key, "updated_at"))}
				onResizeColumns={(widths) => setToolsView({ ...toolsView, templatesColumnWidths: widths })}
				onResetColumnWidths={() => setToolsView({ ...toolsView, templatesColumnWidths: undefined })}
			/>
		);
	};

	return (
		<>
			{renderBody()}
			<ConfirmDialog
				open={deleteTarget !== null}
				onOpenChange={(open) => {
					if (!open && !lock.pending) setDeleteTarget(null);
				}}
				title={deleteTarget ? m.templates.removeTitle(deleteTarget.name) : ""}
				description={m.templates.removeNote}
				confirmLabel={m.templates.remove}
				cancelLabel={m.cancel}
				danger
				onConfirm={handleConfirmDelete}
			/>
		</>
	);
}
