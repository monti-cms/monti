import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useRef, useState } from "react";
import type { EntryList, Schema } from "../../../data/types.ts";
import { entryQueries } from "../../../entities/entry/api/queries.ts";
import { titleFieldKey } from "../../../entities/entry/model/entry.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { errorMessage, useMessages } from "../../../shared/i18n/i18n.tsx";
import type { EditorToast } from "./notice-text.ts";

export interface UseRelationCreateInput {
	schema: Schema | undefined;
	/** 만드는 순간의 언어. 그때 읽도록 함수로 받는다. */
	locale: () => string;
	pushToast: (toast: Omit<EditorToast, "id">) => void;
}

/** 관계 칸의 `새로 만들기`: 제목만 채운 글을 만든다. 같은 이름은 만드는 동안 다시 받지 않고, 다른 이름은 받는다. */
export function useRelationCreate({ schema, locale, pushToast }: UseRelationCreateInput) {
	const client = useAdminClient();
	const queryClient = useQueryClient();
	const m = useMessages();
	const [names, setNames] = useState<ReadonlySet<string>>(() => new Set());
	// 같은 이름을 연달아 두 번 누르면 state가 바뀌기 전이라 ref로 막는다.
	const inFlight = useRef(new Set<string>());

	/** 만든 글의 id. 이름이 비었거나, 같은 이름을 만드는 중이거나, 실패하면 `null`이다. */
	const create = useCallback(
		async (collection: string, name: string): Promise<string | null> => {
			if (!schema) return null;
			const trimmed = name.trim();
			if (!trimmed) return null;
			const key = `${collection}:${trimmed.toLowerCase()}`;
			if (inFlight.current.has(key)) return null;
			inFlight.current.add(key);
			setNames((prev) => new Set(prev).add(key));
			try {
				const created = await client.entries.create({
					collection,
					locale: locale(),
					slug: null,
					folder_id: null,
					fields: { [titleFieldKey({ schema }, collection)]: trimmed },
				});
				queryClient.setQueryData<EntryList>(
					entryQueries.list(client, { collection, draft: true, limit: 200, offset: 0 }).queryKey,
					(prev) => (prev ? { ...prev, items: [created, ...prev.items], total: prev.total + 1 } : prev),
				);
				void queryClient.invalidateQueries({ queryKey: entryQueries.all });
				return created.id;
			} catch (error) {
				pushToast({ message: errorMessage(m, error), tone: "danger" });
				return null;
			} finally {
				inFlight.current.delete(key);
				setNames((prev) => {
					const next = new Set(prev);
					next.delete(key);
					return next;
				});
			}
		},
		[client, locale, m, pushToast, queryClient, schema],
	);

	return { creating: names.size > 0, create };
}
