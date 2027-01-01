import type { AdminPluginApi, AdminPluginContext } from "@monti-cms/admin";
import type { Monti } from "@monti-cms/core";
import {
	infiniteQueryOptions,
	keepPreviousData,
	queryOptions,
	useInfiniteQuery,
	useQuery,
} from "@tanstack/react-query";
import type { InboxStatus } from "../../types.ts";
import { canShowEntryReferences, NEW_ENTRY } from "../model/context.ts";
import { buildInboxListInput, nextInboxOffset } from "../model/list.ts";
import { type EntryRef, mergeReferences } from "../model/references.ts";
import { type InboxListItem, inboxOf } from "./client.ts";
import { type PendingReferences, usePendingRecord } from "./pending-references.ts";

// 인박스 화면이 읽는 것들. 키가 `inbox`로 시작하는 것은 조각을 고칠 때 모두 다시 읽는다.

const PAGE_SIZE = 20;

export interface InboxFilters {
	status: InboxStatus;
	tags?: readonly string[];
	search: string;
}

const listOptions = (api: AdminPluginApi, filters: InboxFilters) =>
	infiniteQueryOptions({
		queryKey: ["inbox", "list", filters] as const,
		queryFn: ({ pageParam, signal }) =>
			inboxOf(api).list(buildInboxListInput({ ...filters, limit: PAGE_SIZE, offset: pageParam }), { signal }),
		initialPageParam: 0,
		getNextPageParam: (_last, pages) => nextInboxOffset(pages),
		// 검색어 · 태그를 바꾸는 동안은 앞의 결과를 남기지만, 인박스와 보관됨 사이에서는 남기지 않는다: 고정 묶음과 단추가 다른 화면의 것이다.
		placeholderData: (previous, previousQuery) =>
			previousQuery?.queryKey[2].status === filters.status ? previous : undefined,
	});

/** 조건에 맞는 조각들(최신순, 이어 불러오기). */
export function useInboxList(api: AdminPluginApi, filters: InboxFilters) {
	const query = useInfiniteQuery(listOptions(api, filters));
	return { query, items: query.data?.pages.flatMap((page) => page.items) ?? [], total: query.data?.pages[0]?.total };
}

/** 사이드바 배지의 미보관 조각 수. 없으면 숨긴다. */
export function useInboxTotal(api: AdminPluginApi): number | undefined {
	const query = useQuery({
		queryKey: ["inbox", "total"],
		queryFn: ({ signal }) => inboxOf(api).list({ status: "inbox", limit: 1 }, { signal }),
	});
	return query.data?.total || undefined;
}

/** 쓰고 있는 태그들. `status`를 생략하면 보관한 조각의 것까지 모두 읽는다. */
export const useInboxTags = (api: AdminPluginApi, status?: InboxStatus) => {
	const query = useQuery({
		queryKey: ["inbox", "tags", status],
		queryFn: ({ signal }) => inboxOf(api).tags(status ? { status } : {}, { signal }),
	});
	return { ...query, tags: query.data ?? [] };
};

/** 조각 하나. 고치는 동안 쓰는 값은 화면이 따로 쥐므로, 닫으면 버리고 열 때마다 새로 읽는다. */
export const itemOptions = (api: AdminPluginApi, id: string) =>
	queryOptions({
		queryKey: ["inbox", "get", id],
		queryFn: ({ signal }) => inboxOf(api).get({ id }, { signal }),
		retry: false,
		gcTime: 0,
	});

/** 화면의 지금 글. 아직 저장하지 않은 새 글이면 `entry_id`가 `"new"`다. */
export const targetOf = ({ collection = "", entryId = "" }: AdminPluginContext): EntryRef => ({
	collection,
	entry_id: entryId,
});

const NO_LINKS: { items: InboxListItem[]; total: number } = { items: [], total: 0 };

/** 지금 글의 자료: 서버에 연결된 조각과 아직 서버에 적지 못한 것. 상태 줄 배지와 팝업 · 슬래시 창이 함께 읽는다. */
export function useReferences(api: AdminPluginApi, pending: PendingReferences, context: AdminPluginContext) {
	const target = targetOf(context);
	const { collection, entry_id } = target;
	const unsaved = entry_id === NEW_ENTRY;
	const { data, isPending, isError, refetch } = useQuery({
		queryKey: ["inbox", "entry", collection, entry_id],
		queryFn: ({ signal }) => inboxOf(api).list({ ...target, limit: 200 }, { signal }),
		enabled: canShowEntryReferences(context) && !unsaved && entry_id !== "",
		initialData: unsaved ? NO_LINKS : undefined,
		// 새 글이 막 글이 되었을 때는 서버에 이은 것이 없었다. 첫 답을 기다리는 동안 목록을 비우지 않는다.
		placeholderData: (previous, previousQuery) => (previousQuery?.queryKey[3] === NEW_ENTRY ? previous : undefined),
	});
	const { links, syncing, failed } = usePendingRecord(pending, context);
	const items = data || links.length > 0 ? mergeReferences(data?.items ?? [], links, target) : undefined;
	const total = (data?.total ?? 0) + (items?.length ?? 0) - (data?.items.length ?? 0);
	return { items, total, isPending, isError, refetch, syncing, failed };
}

export type References = ReturnType<typeof useReferences>;

/** 상태와 상관없이 인박스 전체에서 찾은 조각들(이어 불러오기). */
export function useInboxSearch(api: AdminPluginApi, search: string) {
	const query = useInfiniteQuery({
		queryKey: ["inbox", "search", search],
		queryFn: ({ pageParam, signal }) =>
			inboxOf(api).list(buildInboxListInput({ search, limit: 50, offset: pageParam }), { signal }),
		initialPageParam: 0,
		getNextPageParam: (_last, pages) => nextInboxOffset(pages),
		placeholderData: keepPreviousData,
	});
	return { query, items: query.data?.pages.flatMap((page) => page.items) ?? [] };
}

/** 파일 저장소가 있는 사이트인지. 아직 모르면 `undefined`다. 관리자의 설정 조회와 같은 캐시를 쓴다. */
export const useHasStorage = (api: AdminPluginApi): boolean | undefined =>
	useQuery({
		queryKey: ["config", "get"],
		queryFn: () => api.resource<Monti["config"]>("config").get({}),
		select: (config) => config.storage !== undefined,
	}).data;

/** 컬렉션과 콘텐츠 언어. 관리자의 스키마 조회와 같은 캐시를 쓴다. */
export const useSchema = (api: AdminPluginApi) =>
	useQuery({
		queryKey: ["schema", "get"],
		queryFn: () => api.resource<Monti["schema"]>("schema").get({}),
		structuralSharing: false,
	}).data;

/** 미디어 파일 하나. 관리자의 미디어 상세와 같은 캐시를 쓴다. */
export const useMediaFile = (api: AdminPluginApi, id: string | null) =>
	useQuery({
		queryKey: ["media", "detail", id],
		queryFn: () => api.resource<Monti["media"]>("media").get({ id: id ?? "" }),
		enabled: id !== null,
		retry: false,
	}).data;
