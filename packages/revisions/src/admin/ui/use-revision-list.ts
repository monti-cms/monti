import type { AdminPluginApi, AdminPluginContext, PluginResource } from "@monti-cms/admin";
import {
	type InfiniteData,
	infiniteQueryOptions,
	type QueryClient,
	useInfiniteQuery,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";
import { useState } from "react";
import type { RevisionsClient } from "../../types.ts";
import { canShowRevisions, nextRevisionOffset } from "../model/guard.ts";

// 이력 목록. 상태 줄 배지와 이력 화면이 같은 쿼리 하나를 함께 읽는다.

export const revisionsOf = (api: AdminPluginApi): PluginResource<RevisionsClient> =>
	api.resource<RevisionsClient>("revisions");

type RevisionPage = Awaited<ReturnType<PluginResource<RevisionsClient>["list"]>>;
export type RevisionItem = RevisionPage["items"][number];

const PAGE_SIZE = 20;

const listOptions = (api: AdminPluginApi, context: AdminPluginContext) => {
	const { entryId = "", locale = "" } = context;
	return infiniteQueryOptions({
		queryKey: ["revisions", "list", entryId, locale],
		queryFn: ({ pageParam, signal }) =>
			revisionsOf(api).list(
				{ entry_id: entryId, locale, order: "desc", limit: PAGE_SIZE, offset: pageParam },
				{ signal },
			),
		initialPageParam: 0,
		getNextPageParam: (last, pages) =>
			last.items.length === 0
				? undefined
				: nextRevisionOffset(
						pages.reduce((sum, page) => sum + page.items.length, 0),
						last.total,
					),
		enabled: canShowRevisions(context),
	});
};

/** 발행한 뒤 이력이 기록되기를 기다리며 목록을 다시 읽는 간격(ms). 코어는 발행 응답 뒤에 이력을 기록한다. */
const SYNC_DELAYS = [0, 300, 700, 1500, 3000];

/** 발행된 글의 지금 발행본. 발행되지 않았거나 고친 뒤면 `null`, 글을 읽는 중이면 `undefined`다. */
function publicationOf({ entry, locale }: AdminPluginContext): string | null | undefined {
	if (!entry) return undefined;
	return locale !== undefined && entry.locales[locale] === "published"
		? `${entry.published_at} ${entry.published_updated_at}`
		: null;
}

/** 처음 본 뒤에 새로 발행했으면 그 발행본. 처음부터 발행되어 있던 글은 `null`이다. */
function useNewPublication(context: AdminPluginContext): string | null {
	const scope = `${context.entryId}:${context.locale}`;
	const publication = publicationOf(context);
	const [first, setFirst] = useState({ scope, publication });
	if (first.scope !== scope || (first.publication === undefined && publication !== undefined)) {
		setFirst({ scope, publication });
		return null;
	}
	return publication !== undefined && publication !== first.publication ? publication : null;
}

/** 새로 발행하면 맨 위 버전이 바뀔 때까지 목록을 짧게 다시 읽는다. 배지와 화면이 함께 떠 있어도 쿼리 하나라 한 번만 돈다. */
function usePublishSync(api: AdminPluginApi, context: AdminPluginContext) {
	const queryClient = useQueryClient();
	const publication = useNewPublication(context);
	const { queryKey } = listOptions(api, context);
	useQuery({
		// `revisions`로 시작하지 않아 목록을 무효화할 때 함께 다시 돌지 않는다.
		queryKey: ["revisions-sync", ...queryKey, publication],
		enabled: publication !== null,
		staleTime: Number.POSITIVE_INFINITY,
		queryFn: async ({ signal }) => {
			const latest = () => queryClient.getQueryData(queryKey)?.pages[0]?.items[0]?.version;
			const before = latest();
			for (const delay of SYNC_DELAYS) {
				await new Promise((resolve) => setTimeout(resolve, delay));
				if (signal.aborted) return false;
				await queryClient.refetchQueries({ queryKey, exact: true });
				if (latest() !== before) return true;
			}
			return false;
		},
	});
}

/** 지금 글 · 언어의 이력 목록(최신순, 이어 불러오기). */
export function useRevisionList(api: AdminPluginApi, context: AdminPluginContext) {
	usePublishSync(api, context);
	const query = useInfiniteQuery(listOptions(api, context));
	return { query, items: query.data?.pages.flatMap((page) => page.items) ?? [] };
}

/** 상태 줄 배지의 이력 개수. 없으면 숨긴다. */
export function useRevisionTotal(api: AdminPluginApi, context: AdminPluginContext): number | undefined {
	return useRevisionList(api, context).query.data?.pages[0]?.total || undefined;
}

/** 지운 이력을 읽어 둔 모든 목록에서 바로 뺀다. */
export function dropRevision(queryClient: QueryClient, id: string) {
	queryClient.removeQueries({ queryKey: ["revisions", "detail", id] });
	queryClient.setQueriesData<InfiniteData<RevisionPage>>({ queryKey: ["revisions", "list"] }, (data) => {
		if (!data?.pages.some((page) => page.items.some((item) => item.id === id))) return data;
		const pages = data.pages.map((page) => ({
			...page,
			items: page.items.filter((item) => item.id !== id),
			total: page.total - 1,
		}));
		return { ...data, pages };
	});
}
