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
import { canShowEntryReferences } from "../model/context.ts";
import { buildInboxListInput, nextInboxOffset } from "../model/list.ts";
import { inboxOf } from "./client.ts";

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

export const useInboxTags = (api: AdminPluginApi, status: InboxStatus) => {
	const query = useQuery({
		queryKey: ["inbox", "tags", status],
		queryFn: ({ signal }) => inboxOf(api).tags({ status }, { signal }),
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

/** 글 하나에 연결된 조각들. 상태 줄 배지와 팝업이 함께 읽는다. */
export function useLinkedItems(api: AdminPluginApi, context: AdminPluginContext) {
	const { collection = "", entryId = "" } = context;
	return useQuery({
		queryKey: ["inbox", "entry", collection, entryId],
		queryFn: ({ signal }) => inboxOf(api).list({ collection, entry_id: entryId, limit: 200 }, { signal }),
		enabled: canShowEntryReferences(context),
	});
}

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
