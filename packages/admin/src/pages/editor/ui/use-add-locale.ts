import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import type { Entry } from "../../../data/types.ts";
import { entryQueries } from "../../../entities/entry/api/queries.ts";
import { type AdminClient, AdminClientError } from "../../../shared/api/client.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { errorMessage, useMessages } from "../../../shared/i18n/i18n.tsx";
import { useWriteLock } from "../../../shared/lib/use-write-lock.ts";
import type { EditorToast } from "./notice-text.ts";

const hasCode = (error: unknown, code: AdminClientError["code"]) =>
	error instanceof AdminClientError && error.code === code;

interface Added {
	entry: Entry;
	/** 원문의 주소를 다른 글이 쓰고 있어 비운 채 시작했다. */
	slugCleared: boolean;
}

/**
 * 원문의 주소를 베낀 빈 번역을 더한다. `CONFLICT`는 두 가지다: 그사이 다른 곳에서 그 번역을 더했으면 그것을 열고, 주소가
 * 다른 글과 겹치면 주소를 비워 다시 더한다.
 */
async function addOrOpen(client: AdminClient, id: string, locale: string): Promise<Added> {
	try {
		return { entry: await client.entries.addLocale({ id, locale }), slugCleared: false };
	} catch (error) {
		if (!hasCode(error, "CONFLICT")) throw error;
	}
	try {
		return { entry: await client.entries.get({ id, locale, draft: true }), slugCleared: false };
	} catch (error) {
		if (!hasCode(error, "NOT_FOUND")) throw error;
	}
	return { entry: await client.entries.addLocale({ id, locale, slug: null }), slugCleared: true };
}

/** 글에 번역 언어를 더한다. 더하는 동안 다시 누른 것은 받지 않는다. */
export function useAddLocale(id: string, pushToast: (toast: Omit<EditorToast, "id">) => void) {
	const client = useAdminClient();
	const queryClient = useQueryClient();
	const m = useMessages();
	const { pending, run } = useWriteLock();
	const mounted = useRef(false);
	useEffect(() => {
		mounted.current = true;
		return () => {
			mounted.current = false;
		};
	}, []);

	/** `added`는 화면이 그대로 있을 때만 부른다. 떠난 뒤에 끝났으면 보고 있는 곳을 바꾸지 않는다. */
	const add = (locale: string, { added, failed }: { added?: () => void; failed?: () => void } = {}) =>
		run(async () => {
			try {
				const { entry, slugCleared } = await addOrOpen(client, id, locale);
				queryClient.setQueryData(entryQueries.detail(client, id, locale).queryKey, entry);
				void queryClient.invalidateQueries({ queryKey: entryQueries.all });
				if (slugCleared) pushToast({ message: m.editor.translation.slugCleared, tone: "neutral" });
				if (mounted.current) added?.();
			} catch (error) {
				pushToast({ message: errorMessage(m, error), tone: "danger" });
				failed?.();
			}
		});

	return { pending, add };
}
