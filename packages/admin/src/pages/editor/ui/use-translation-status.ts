import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import type { Entry } from "../../../data/types.ts";
import { entryQueries } from "../../../entities/entry/api/queries.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { errorMessage, useMessages } from "../../../shared/i18n/i18n.tsx";
import { isDirty } from "../model/editor-session.ts";
import { type StatusChange, withConfirmed } from "../model/translation-model.ts";
import type { EditorSession } from "./editor-session.ts";
import type { EditorToast } from "./notice-text.ts";

interface UseTranslationStatusInput {
	/** 지금 연 번역 작업본. 원문 언어이거나 번역을 쓰지 않는 글이면 없다. */
	translation: Entry | null;
	session: EditorSession | null;
	pushToast: (toast: Omit<EditorToast, "id">) => void;
}

/** 번역 글의 원문과 확인 상태를 읽고, 확인한 것을 하나씩 적는다. 어느 쪽을 읽지 못해도 번역 편집은 막지 않는다. */
export function useTranslationStatus({ translation, session, pushToast }: UseTranslationStatusInput) {
	const client = useAdminClient();
	const queryClient = useQueryClient();
	const m = useMessages();
	const { id = "", locale = "", source_locale = "" } = translation ?? {};
	const enabled = translation !== null;
	const statusOptions = entryQueries.translationStatus(client, id, locale);
	const sourceQuery = useQuery({ ...entryQueries.detail(client, id, source_locale), enabled, retry: false });
	const statusQuery = useQuery({ ...statusOptions, enabled, retry: false });
	// 같은 항목을 연달아 두 번 누르면 state가 바뀌기 전이라 ref로 막는다. 다른 항목은 바로 받는다.
	const inFlight = useRef(new Set<string>());

	/** 원문 확인 하나를 적는다. `saveFirst`면 저장하지 않은 번역을 먼저 저장하고, 저장하지 못하면 적지 않는다. */
	async function confirm(key: string, change: StatusChange, { saveFirst = false } = {}): Promise<void> {
		if (!session || inFlight.current.has(key)) return;
		inFlight.current.add(key);
		try {
			if (saveFirst && isDirty(session.getState()) && !(await session.save())) return;
			const answer = await client.translationStatus.update({ id, locale, ...change });
			// 이 확인보다 먼저 떠난 조회가 나중에 와서 덮지 않게 하고, 다시 읽어 서버와 맞춘다.
			await queryClient.cancelQueries({ queryKey: statusOptions.queryKey });
			queryClient.setQueryData(statusOptions.queryKey, (held) => held && withConfirmed(held, answer, change));
			void queryClient.invalidateQueries({ queryKey: statusOptions.queryKey });
			void queryClient.invalidateQueries({ queryKey: entryQueries.translationCounts(client, id).queryKey });
		} catch (error) {
			pushToast({ message: errorMessage(m, error), tone: "danger" });
		} finally {
			inFlight.current.delete(key);
		}
	}

	return {
		source: enabled ? sourceQuery.data : undefined,
		status: enabled ? statusQuery.data : undefined,
		failed: enabled && (sourceQuery.isLoadingError || statusQuery.isLoadingError),
		retry: () => {
			if (sourceQuery.isLoadingError) void sourceQuery.refetch();
			if (statusQuery.isLoadingError) void statusQuery.refetch();
		},
		confirmField: (key: string) => void confirm(`field:${key}`, { fields: { [key]: true } }),
		/** 블록의 기록을 바꾼다. `null`이면 기록을 지운다. */
		confirmBlock: (blockId: string, record: { link: string } | { exclude: true } | null) =>
			void confirm(
				`block:${blockId}`,
				{ blocks: { [blockId]: record } },
				{ saveFirst: record !== null && "link" in record },
			),
	};
}
