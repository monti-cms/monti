import type { AdminPluginApi } from "@monti-cms/admin";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { dropRevision, revisionsOf } from "./use-revision-list.ts";

// 이력의 쓰기 둘: 초안으로 복원하기와 지우기. 하나가 끝날 때까지 다른 하나도 받지 않는다.

export function useRevisionActions(api: AdminPluginApi) {
	const queryClient = useQueryClient();
	// 눌림이 화면에 그려지기 전에 온 두 번째 누름도 막는다.
	const running = useRef(false);
	const release = () => {
		running.current = false;
	};
	const restore = useMutation({
		mutationFn: (id: string) =>
			api.replaceEntry(
				async (expected_updated_at) => (await revisionsOf(api).restore({ id, expected_updated_at })).entry,
			),
		onSettled: release,
	});
	const remove = useMutation({
		mutationFn: (id: string) => revisionsOf(api).delete({ id }),
		onSuccess: (_, id) => {
			dropRevision(queryClient, id);
			void api.invalidate("revisions");
		},
		onSettled: release,
	});
	const start = (action: typeof restore | typeof remove, id: string, done: () => void) => {
		if (running.current) return;
		running.current = true;
		action.mutate(id, { onSuccess: done });
	};
	return {
		pending: restore.isPending || remove.isPending,
		restoreError: restore.error,
		removeError: remove.error,
		restore: (id: string, done: () => void) => start(restore, id, done),
		remove: (id: string, done: () => void) => start(remove, id, done),
		/** 확인 창을 닫을 때 지난 실패를 지운다. */
		reset: () => {
			restore.reset();
			remove.reset();
		},
	};
}
