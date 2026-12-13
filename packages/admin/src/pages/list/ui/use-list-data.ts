import { useQueries, useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import type { EntryListInput } from "../../../data/types.ts";
import { entryQueries } from "../../../entities/entry/api/queries.ts";
import { titleOf } from "../../../entities/entry/model/entry.ts";
import { folderQueries } from "../../../entities/folder/api/queries.ts";
import { folderPath } from "../../../entities/folder/model/tree.ts";
import { mediaQueries } from "../../../entities/media/api/queries.ts";
import { schemaQueries, templateQueries } from "../../../entities/schema/api/queries.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { type ColumnPrefs, deriveColumns, mergeColumnPrefs } from "../model/columns.ts";
import { buildListQuery, clampPagination, countActiveFilters, hasActiveFilters } from "../model/query.ts";
import type { RowStatus } from "../model/rows.ts";
import type { FilterOption } from "./list-column-controls.tsx";

export interface UseListDataInput {
	collection: string;
	folder?: string;
	selectedLocale?: string;
	search?: string;
	statusFilter?: RowStatus;
	fieldFilters: Record<string, readonly string[]>;
	sort: string;
	order: "asc" | "desc";
	page: number;
	pageSize: number;
	savedCols?: ColumnPrefs;
}

/** 목록 화면에 필요한 스키마·폴더·템플릿·관계 선택지·글 조회를 한데 묶는다. */
export function useListData(input: UseListDataInput) {
	const client = useAdminClient();
	const m = useMessages();

	const schemaQuery = useQuery(schemaQueries.get(client));
	const foldersQuery = useQuery(folderQueries.list(client, input.collection));
	const templatesQuery = useQuery(templateQueries.list(client, input.collection));

	const schema = schemaQuery.data;
	const locales = schema?.locales ?? ["ko"];
	const isMultilingual = locales.length > 1;
	const locale =
		input.selectedLocale && locales.includes(input.selectedLocale) ? input.selectedLocale : (locales[0] ?? "ko");
	const colSchema = schema?.collections[input.collection];
	const collectionLabel = colSchema?.label ?? input.collection;

	const columns = useMemo(
		() =>
			colSchema
				? deriveColumns(colSchema, {
						status: m.list.columns.status,
						title: m.list.columns.title,
						slug: m.list.columns.slug,
						created: m.list.columns.created,
						updated: m.list.columns.updated,
					})
				: [],
		[colSchema, m.list.columns],
	);

	const {
		ordered: orderedColumns,
		visible: visibleColumns,
		hidden: hiddenColumns,
	} = useMemo(() => mergeColumnPrefs(columns, input.savedCols), [columns, input.savedCols]);

	const relationTargets = useMemo(() => {
		const targets = new Set<string>();
		for (const col of columns) {
			if (col.fieldType === "relation" && col.to) targets.add(col.to);
		}
		return [...targets];
	}, [columns]);

	const hasMediaField = useMemo(() => columns.some((col) => col.fieldType === "media"), [columns]);
	const mediaQuery = useQuery({
		...mediaQueries.list(client, { limit: 200 }),
		enabled: hasMediaField,
	});
	const mediaLookup = useMemo(() => {
		const map = new Map<string, string>();
		for (const item of mediaQuery.data?.items ?? []) {
			if (item.mime_type.startsWith("image/") && item.url) map.set(item.id, item.url);
		}
		return map;
	}, [mediaQuery.data?.items]);

	const relationQueries = useQueries({
		queries: relationTargets.map((target) =>
			entryQueries.list(client, { collection: target, draft: true, limit: 200 }),
		),
	});

	const relationLookup = useMemo(() => {
		const map: Record<string, Map<string, string>> = {};
		relationTargets.forEach((target, index) => {
			const items = relationQueries[index]?.data?.items ?? [];
			const inner = new Map<string, string>();
			for (const item of items) {
				inner.set(item.id, titleOf(item).trim() || item.slug || item.id);
			}
			map[target] = inner;
		});
		return map;
	}, [relationQueries, relationTargets]);

	const filterOptions = useMemo(() => {
		const options: Record<string, FilterOption[]> = {};
		for (const col of columns) {
			if (!col.filterable || col.kind === "status") continue;
			if (col.fieldType === "relation" && col.to) {
				const lookup = relationLookup[col.to];
				options[col.key] = lookup ? [...lookup.entries()].map(([value, label]) => ({ value, label })) : [];
			} else if (col.fieldType === "select") {
				options[col.key] = (col.options ?? []).map((opt) => ({ value: opt, label: opt }));
			} else if (col.fieldType === "boolean") {
				options[col.key] = [
					{ value: "true", label: m.list.booleanYes },
					{ value: "false", label: m.list.booleanNo },
				];
			}
		}
		return options;
	}, [columns, m.list.booleanNo, m.list.booleanYes, relationLookup]);

	const currentFolderId = input.folder ?? null;
	const filtering = hasActiveFilters({
		search: input.search,
		status: input.statusFilter,
		fieldFilters: input.fieldFilters,
	});
	const activeFilterCount = countActiveFilters({ status: input.statusFilter, fieldFilters: input.fieldFilters });

	const listQueryInput = useMemo(
		() =>
			buildListQuery({
				collection: input.collection,
				locale,
				isMultilingual,
				folderId: currentFolderId,
				search: input.search,
				status: input.statusFilter,
				fieldFilters: input.fieldFilters,
				columns,
				sort: input.sort,
				order: input.order,
				page: input.page,
				pageSize: input.pageSize,
			}),
		[
			columns,
			currentFolderId,
			input.collection,
			input.fieldFilters,
			input.order,
			input.page,
			input.pageSize,
			input.search,
			input.sort,
			input.statusFilter,
			isMultilingual,
			locale,
		],
	);

	const entriesQuery = useQuery({
		...entryQueries.list(client, listQueryInput),
		enabled: schemaQuery.isSuccess,
		placeholderData: (prev, prevQuery) => {
			const prevInput = prevQuery?.queryKey[2] as EntryListInput | undefined;
			if (!prevInput) return undefined;
			const sameScope =
				prevInput.collection === listQueryInput.collection &&
				prevInput.folder_id === listQueryInput.folder_id &&
				prevInput.locale === listQueryInput.locale &&
				prevInput.search === listQueryInput.search;
			return sameScope ? prev : undefined;
		},
	});
	const entries = entriesQuery.data?.items ?? [];
	const total = entriesQuery.data?.total ?? 0;
	const pagination = clampPagination(total, input.page, input.pageSize);

	const allFolders = foldersQuery.data ?? [];
	const folderMissing =
		foldersQuery.isSuccess && currentFolderId !== null && !allFolders.some((item) => item.id === currentFolderId);
	const breadcrumbs = useMemo(() => folderPath(allFolders, input.folder), [allFolders, input.folder]);
	const childFolders = useMemo(
		() => (!filtering && pagination.page === 1 ? allFolders.filter((item) => item.parent_id === currentFolderId) : []),
		[allFolders, currentFolderId, filtering, pagination.page],
	);

	const isError = schemaQuery.isError || foldersQuery.isError || entriesQuery.isError;
	const isLoading = !isError && (schemaQuery.isPending || entriesQuery.isPending);

	return {
		locales,
		isMultilingual,
		locale,
		collectionLabel,
		columns,
		orderedColumns,
		visibleColumns,
		hiddenColumns,
		relationLookup,
		mediaLookup,
		filterOptions,
		currentFolderId,
		folderMissing,
		filtering,
		activeFilterCount,
		entries,
		total,
		pagination,
		allFolders,
		breadcrumbs,
		childFolders,
		templates: templatesQuery.data ?? [],
		schemaReady: schemaQuery.isSuccess,
		entriesReady: entriesQuery.isSuccess && !entriesQuery.isPlaceholderData,
		isTransitioning: entriesQuery.isPlaceholderData,
		isLoading,
		isError,
		refetchEntries: () => {
			if (schemaQuery.isError) void schemaQuery.refetch();
			if (foldersQuery.isError) void foldersQuery.refetch();
			if (entriesQuery.isError || (!schemaQuery.isError && !foldersQuery.isError)) void entriesQuery.refetch();
		},
	};
}
