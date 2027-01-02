import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import type { Entry } from "../../../data/types.ts";
import { entryQueries } from "../../../entities/entry/api/queries.ts";
import { type AdminClient, AdminClientError } from "../../../shared/api/client.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { errorMessage, useMessages } from "../../../shared/i18n/i18n.tsx";
import { useSiteBlocks } from "../../../shared/lib/site-blocks.ts";
import { useWriteLock } from "../../../shared/lib/use-write-lock.ts";
import type { EditorToast } from "./notice-text.ts";
import { startFromSource } from "./translation-start.ts";

const hasCode = (error: unknown, code: AdminClientError["code"]) =>
	error instanceof AdminClientError && error.code === code;

interface Added {
	entry: Entry;
	/** 원문의 주소를 다른 글이 쓰고 있어 비운 채 시작했다. */
	slugCleared: boolean;
	/** 이번에 새로 만들었다. 그사이 다른 곳에서 더한 번역을 열었으면 거짓이다. */
	created: boolean;
}

/**
 * 원문의 주소를 베낀 빈 번역을 더한다. `CONFLICT`는 두 가지다: 그사이 다른 곳에서 그 번역을 더했으면 그것을 열고, 주소가
 * 다른 글과 겹치면 주소를 비워 다시 더한다.
 */
async function addOrOpen(client: AdminClient, id: string, locale: string): Promise<Added> {
	try {
		return { entry: await client.entries.addLocale({ id, locale }), slugCleared: false, created: true };
	} catch (error) {
		if (!hasCode(error, "CONFLICT")) throw error;
	}
	try {
		return { entry: await client.entries.get({ id, locale, draft: true }), slugCleared: false, created: false };
	} catch (error) {
		if (!hasCode(error, "NOT_FOUND")) throw error;
	}
	return { entry: await client.entries.addLocale({ id, locale, slug: null }), slugCleared: true, created: true };
}

/**
 * 글에 번역 언어를 더한다. 더하는 동안 다시 누른 것은 받지 않는다. 본문이 있는 글을 새로 더하면 원문 골격을 깐다(`source`는 이미 읽어
 * 둔 원문 작업본). 골격을 깔지 못해도 번역은 이미 생겼으므로 알리고 빈 번역을 연다.
 */
export function useAddLocale(
	id: string,
	pushToast: (toast: Omit<EditorToast, "id">) => void,
	hasBody: boolean,
	source?: Entry,
) {
	const client = useAdminClient();
	const queryClient = useQueryClient();
	const m = useMessages();
	const { blocks } = useSiteBlocks();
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
				const made = await addOrOpen(client, id, locale);
				const { slugCleared } = made;
				// 새 번역에서 비어 있는 body는 응답에 없으므로 컬렉션 스키마로 판단한다. 골격과 최신 버전을 얻은 뒤에 편집 화면을 연다.
				const { entry, failure, omitted } =
					made.created && hasBody
						? await startFromSource({ client, queryClient, entry: made.entry, source, blocks })
						: { entry: made.entry, failure: undefined, omitted: undefined };
				queryClient.setQueryData(entryQueries.detail(client, id, locale).queryKey, entry);
				const notices = [
					...(failure !== undefined ? [errorMessage(m, failure)] : []),
					...(slugCleared ? [m.editor.translation.slugCleared] : []),
					...(omitted?.length ? [m.editor.translation.mediaOmitted(omitted)] : []),
				];
				if (notices.length > 0)
					pushToast({ message: notices.join(" "), tone: failure !== undefined ? "danger" : "neutral" });
				void queryClient.invalidateQueries({ queryKey: entryQueries.all });
				if (mounted.current) added?.();
			} catch (error) {
				pushToast({ message: errorMessage(m, error), tone: "danger" });
				failed?.();
			}
		});

	return { pending, add };
}
