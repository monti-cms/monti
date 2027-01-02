import { useInfiniteQuery, useQueries, useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import type { EntryList, EntryListInput } from "../../../data/types.ts";
import { entryQueries } from "../../../entities/entry/api/queries.ts";
import { titleOf } from "../../../entities/entry/model/entry.ts";
import { folderQueries } from "../../../entities/folder/api/queries.ts";
import { folderPlace, listingView } from "../../../entities/folder/model/listing.ts";
import { childFolders, type FolderListing, NO_LISTING } from "../../../entities/folder/model/shelf.ts";
import { folderPath } from "../../../entities/folder/model/tree.ts";
import { useBatches } from "../../../entities/folder/ui/use-batches.ts";
import { mediaQueries } from "../../../entities/media/api/queries.ts";
import { schemaQueries, templateQueries } from "../../../entities/schema/api/queries.ts";
import { useCanReadMedia } from "../../../entities/schema/ui/use-can-read-media.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { queryReadState } from "../../../shared/api/query-read-state.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { type ColumnPrefs, deriveColumns, mergeColumnPrefs } from "../model/columns.ts";
import { buildListQuery, hasActiveFilters, type ListPlace, pickListFilters } from "../model/query.ts";
import type { FilterOption } from "./list-filter-options.tsx";

export interface UseListDataInput {
	collection: string;
	/** 주소가 가리키는 자리. */
	place: ListPlace;
	savedCols?: ColumnPrefs;
}

/** 관계 대상마다 불러온 글들. 밖에 두어, 내용이 그대로면 결과의 정체도 그대로다. */
const itemsOfEach = (results: readonly { data?: EntryList }[]) => results.map(({ data }) => data?.items);

/** 목록 화면에 필요한 스키마·폴더·템플릿·관계 선택지·글 조회를 한데 묶는다. */
export function useListData(input: UseListDataInput) {
	const client = useAdminClient();
	const m = useMessages();

	const schemaQuery = useQuery(schemaQueries.get(client));
	const foldersQuery = useQuery(folderQueries.list(client, input.collection));
	const templatesQuery = useQuery(templateQueries.list(client, input.collection));

	const schema = schemaQuery.data;
	const schemaReady = schema !== undefined;
	const locales = schema?.locales ?? ["ko"];
	const isMultilingual = locales.length > 1;
	const { place } = input;
	const locale = place.locale && locales.includes(place.locale) ? place.locale : (locales[0] ?? "ko");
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
	const canReadMedia = useCanReadMedia();
	const mediaQuery = useQuery({
		...mediaQueries.list(client, { limit: 200 }),
		enabled: hasMediaField && canReadMedia === true,
	});
	const mediaLookup = useMemo(() => {
		const map = new Map<string, string>();
		for (const item of mediaQuery.data?.items ?? []) {
			if (item.mime_type.startsWith("image/") && item.url) map.set(item.id, item.url);
		}
		return map;
	}, [mediaQuery.data?.items]);

	const relationItems = useQueries({
		queries: relationTargets.map((target) =>
			entryQueries.list(client, { collection: target, draft: true, limit: 200 }),
		),
		combine: itemsOfEach,
	});

	const relationLookup = useMemo(() => {
		const map: Record<string, Map<string, string>> = {};
		relationTargets.forEach((target, index) => {
			const items = relationItems[index] ?? [];
			const inner = new Map<string, string>();
			for (const item of items) {
				inner.set(item.id, titleOf(item, schema).trim() || item.slug || item.id);
			}
			map[target] = inner;
		});
		return map;
	}, [relationItems, relationTargets, schema]);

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

	const currentFolderId = place.folder;
	const search = place.q ?? undefined;
	const filters = pickListFilters(
		{
			status: place.status,
			fieldFilters: place.where,
			sort: place.sort?.key ?? "created_at",
			order: place.sort?.order ?? "desc",
		},
		columns,
		isMultilingual,
	);
	const filtering = hasActiveFilters({ search, ...filters });
	const listQueryInput = buildListQuery({
		collection: input.collection,
		locale,
		isMultilingual,
		folderId: currentFolderId,
		search,
		columns,
		...filters,
	});

	const entriesQuery = useInfiniteQuery({
		...entryQueries.batches(client, listQueryInput),
		enabled: schemaReady,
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
	const scope = JSON.stringify(listQueryInput);
	const { items: entries, total, failed: entriesFailed, more } = useBatches(entriesQuery, scope);
	// 배지에만 쓰므로, 아직 오지 않았거나 못 읽어도 목록은 그대로 선다.
	const outdatedQuery = useQuery({
		...entryQueries.outdatedCounts(client, input.collection, locale),
		enabled: schemaReady && isMultilingual,
	});

	const allFolders = foldersQuery.data ?? [];
	// 다시 불러오는 중에는 판단하지 않는다. 다른 탭에서 막 만든 폴더를 낡은 캐시로 없다고 보지 않게 한다.
	const folderState = folderPlace(currentFolderId, foldersQuery.data, foldersQuery.isFetching || foldersQuery.isError);
	const folderMissing = folderState === "missing";
	const foldersFailed = foldersQuery.isLoadingError || (foldersQuery.isError && folderState === "unknown");
	const breadcrumbs = useMemo(
		() => folderPath(allFolders, currentFolderId ?? undefined),
		[allFolders, currentFolderId],
	);
	const directFolders = useMemo(() => childFolders(allFolders, currentFolderId), [allFolders, currentFolderId]);

	const folderListing = useMemo<FolderListing>(() => {
		if (filtering) return NO_LISTING;
		const parentFolderId = breadcrumbs.at(-2)?.id ?? null;
		return { inSubfolder: currentFolderId !== null, parentFolderId, folders: directFolders };
	}, [breadcrumbs, currentFolderId, directFolders, filtering]);

	// 폴더를 아직 모르거나 없는 폴더를 바로잡는 중이면 빈 화면이 잠깐 비치지 않게 불러오는 중으로 둔다.
	const view = listingView({
		loading: schemaQuery.isPending || entriesQuery.isPending || foldersQuery.isPending,
		failed: schemaQuery.isLoadingError || foldersFailed || entriesFailed,
		correcting: folderMissing || folderState === "unknown",
		transitioning: entriesQuery.isPlaceholderData,
		filtering,
		inFolder: currentFolderId !== null,
		itemCount: entries.length,
		total,
		childFolderCount: directFolders.length,
	});

	return {
		readState: queryReadState(schemaQuery, foldersQuery, entriesQuery),
		schema,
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
		outdatedCounts: outdatedQuery.data,
		filterOptions,
		/** 주소의 필터와 정렬 가운데 이 목록에서 쓸 수 있는 것. */
		filters,
		currentFolderId,
		folderMissing,
		entries,
		total,
		/** 다음 묶음 이어 불러오기. */
		more,
		listRefetchFailed: entriesQuery.isRefetchError,
		allFolders,
		breadcrumbs,
		/** 표 · 시트 위에 서는 폴더. 거르는 중에는 없다. */
		folderListing,
		/** 지금 보일 화면. `empty`는 첫 글을 쓰라는 빈 화면, `emptyFolder`는 표 틀과 상위 폴더로를 남긴 빈 안내. */
		view,
		/** 선택을 비우고 스크롤을 맨 위로 올리는 범위: 조회 조건 전체(폴더 · 언어 · 검색 · 필터 · 정렬). */
		selectionScope: scope,
		templates: templatesQuery.data ?? [],
		schemaReady,
		entriesReady: entriesQuery.data !== undefined && !entriesQuery.isPlaceholderData,
		isTransitioning: entriesQuery.isPlaceholderData,
		refetchEntries: () => {
			if (schemaQuery.isError) void schemaQuery.refetch();
			if (foldersQuery.isError) void foldersQuery.refetch();
			if (entriesFailed || (!schemaQuery.isError && !foldersQuery.isError)) void entriesQuery.refetch();
		},
	};
}
