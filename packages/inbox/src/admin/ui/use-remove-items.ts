import { type InfiniteData, useQueryClient } from "@tanstack/react-query";
import type { InboxDeleteInput } from "../../types.ts";
import { withoutItems } from "../model/list.ts";
import { type InboxListItem, inboxOf } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { useDraftTray } from "./use-draft-tray.ts";

type ListPages = InfiniteData<{ items: InboxListItem[]; total: number }>;

const LISTS = { queryKey: ["inbox", "list"] };

/**
 * 조각을 영구 삭제하고, 이미 읽어 둔 목록과 초안 바구니에서도 곧바로 뺀다. 목록을 다시 읽는 사이에 없는 조각을 고르거나 열지 못하게 한다.
 * 삭제하기 전에 떠난 목록 요청은 지운 조각을 되살리므로 버린다. 부른 쪽이 이어서 `inbox`를 다시 읽는다.
 */
export function useRemoveItems() {
	const { api } = useInboxUi();
	const client = useQueryClient();
	const tray = useDraftTray();
	return async (input: InboxDeleteInput) => {
		await inboxOf(api).delete(input);
		const ids = "ids" in input ? input.ids : [input.id];
		tray.remove(...ids);
		await client.cancelQueries(LISTS);
		client.setQueriesData<ListPages>(LISTS, (data) => data && { ...data, pages: withoutItems(data.pages, ids) });
	};
}
