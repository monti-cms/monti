import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { type InboxDetail, type ItemChange, updateItem } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { itemOptions } from "./queries.ts";
import { useDraftTray } from "./use-draft-tray.ts";

/** 조각마다 이 탭에서 보낸 마지막 수정의 답. */
type OwnWrites = Map<string, Promise<InboxDetail | undefined>>;

// 카드에서 보낸 고정이 끝나기 전에 그 조각의 상세 모달을 열 수 있다. 모달의 편집이 그 답을 이어받도록 관리자 앱 하나가 함께 쓴다.
const ownWrites = new WeakMap<QueryClient, OwnWrites>();

function ownWritesOf(client: QueryClient): OwnWrites {
	const existing = ownWrites.get(client);
	if (existing) return existing;
	const made: OwnWrites = new Map();
	ownWrites.set(client, made);
	return made;
}

/** 조각 하나를 고치고, 초안 바구니와 읽어 둔 상세도 새 값으로 바꾸는 일. 카드 메뉴와 상세 모달이 함께 쓴다. */
export function useItemWrites() {
	const { api } = useInboxUi();
	const client = useQueryClient();
	const { refresh } = useDraftTray();
	const write = useCallback(
		(change: ItemChange): Promise<InboxDetail> => {
			const writes = ownWritesOf(client);
			const before = writes.get(change.id);
			const sent = updateItem(api, change).then((updated) => {
				refresh(updated);
				client.setQueryData(itemOptions(api, updated.id).queryKey, (old) => old && updated);
				return updated;
			});
			writes.set(
				change.id,
				sent.catch(() => before),
			);
			return sent;
		},
		[api, client, refresh],
	);
	/** `id` 조각에 이 탭에서 보낸 마지막 수정의 답. 보내는 중이면 끝나기를 기다리고, 실패했으면 그 앞의 답이다. */
	const lastWrite = useCallback(async (id: string) => ownWritesOf(client).get(id), [client]);
	return { write, lastWrite };
}
