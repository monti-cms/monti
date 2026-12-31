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

/** 보낼 원문 확인 하나. */
interface Confirmation {
	change: StatusChange;
	saveFirst: boolean;
	/** 적혔는지 알린다. */
	settle: (written: boolean) => void;
}

/** 번역 글의 원문과 확인 상태를 읽고, 확인한 것을 하나씩 적는다. 어느 쪽을 읽지 못해도 번역 편집은 막지 않는다. */
export function useTranslationStatus({ translation, session, pushToast }: UseTranslationStatusInput) {
	const client = useAdminClient();
	const queryClient = useQueryClient();
	const m = useMessages();
	const { id = "", locale = "", source_locale = "" } = translation ?? {};
	const enabled = translation !== null;
	const statusOptions = entryQueries.translationStatus(client, id, locale);
	const sourceOptions = entryQueries.detail(client, id, source_locale);
	const sourceQuery = useQuery({ ...sourceOptions, enabled, retry: false });
	const statusQuery = useQuery({ ...statusOptions, enabled, retry: false });
	// 항목마다 보내는 중인 확인과 그다음에 보낼 확인. 연달아 누르면 state가 바뀌기 전이라 ref로 둔다. 다른 항목은 바로 받는다.
	const lanes = useRef(new Map<string, [Confirmation, Confirmation?]>());

	/** 원문과 확인 상태, 목록의 `원문 바뀜` 표시를 다시 읽는다. 확인은 서버의 지금 원문에 적히므로, 보고 있던 원문이 옛것일 수 있다. */
	const reread = () => {
		for (const { queryKey } of [sourceOptions, statusOptions, entryQueries.translationCounts(client, id)]) {
			void queryClient.invalidateQueries({ queryKey, exact: true });
		}
		void queryClient.invalidateQueries({ queryKey: [...entryQueries.all, "outdatedCounts"] });
	};

	/** 확인 하나를 보내고 적혔는지 돌려준다. 줄에 서 있는 동안 글을 버리고 나갔으면 저장도 확인도 보내지 않는다. */
	async function send({ change, saveFirst }: Confirmation): Promise<boolean> {
		if (!session || session.isDiscarded()) return false;
		try {
			if (saveFirst && isDirty(session.getState()) && !(await session.save())) return false;
			const answer = await client.translationStatus.update({ id, locale, ...change });
			// 이 확인보다 먼저 떠난 조회가 나중에 와서 덮지 않게 하고, 다시 읽어 서버와 맞춘다.
			await queryClient.cancelQueries({ queryKey: statusOptions.queryKey });
			queryClient.setQueryData(statusOptions.queryKey, (held) => held && withConfirmed(held, answer, change));
			reread();
			return true;
		} catch (error) {
			reread();
			pushToast({ message: errorMessage(m, error), tone: "danger" });
			return false;
		}
	}

	/**
	 * 원문 확인 하나를 적는다. `saveFirst`면 저장하지 않은 번역을 먼저 저장하고, 저장하지 못하면 적지 않는다. 같은 항목을 보내는 중이면
	 * 똑같은 확인은 버리고, 다른 확인은 마지막 것 하나만 이어서 보낸다. 적혔는지를 돌려준다.
	 */
	const confirm = (key: string, change: StatusChange, { saveFirst = false } = {}) =>
		new Promise<boolean>((settle) => {
			const next: Confirmation = { change, saveFirst, settle };
			const lane = lanes.current.get(key);
			if (!lane) return void drain(key, next);
			const latest = lane[1] ?? lane[0];
			if (JSON.stringify(latest.change) === JSON.stringify(change)) return settle(false);
			lane[1]?.settle(false);
			lane[1] = next;
		});

	async function drain(key: string, first: Confirmation) {
		let current: Confirmation | undefined = first;
		while (current) {
			const lane: [Confirmation, Confirmation?] = [current];
			lanes.current.set(key, lane);
			current.settle(await send(current));
			current = lane[1];
		}
		lanes.current.delete(key);
	}

	return {
		/** 지금까지 읽은 확인 상태. 화면이 다시 그려지기 전에도 맞다. */
		readStatus: () => (enabled ? queryClient.getQueryData(statusOptions.queryKey) : undefined),
		/** 확인 상태를 읽을 때까지 기다린다. 읽지 못해도 끝난다. */
		waitForStatus: async () => {
			if (enabled) await queryClient.ensureQueryData({ ...statusOptions, retry: false }).catch(() => undefined);
		},
		source: enabled ? sourceQuery.data : undefined,
		status: enabled ? statusQuery.data : undefined,
		failed: enabled && (sourceQuery.isLoadingError || statusQuery.isLoadingError),
		retry: () => {
			if (sourceQuery.isLoadingError) void sourceQuery.refetch();
			if (statusQuery.isLoadingError) void statusQuery.refetch();
		},
		confirmField: (key: string) => void confirm(`field:${key}`, { fields: { [key]: true } }),
		/** 블록의 기록을 바꾸고 적혔는지 돌려준다. `null`이면 기록을 지운다. `saveFirst`가 참이면 초안을 먼저 저장한다. */
		confirmBlock: (
			blockId: string,
			record: { link: string } | { exclude: true } | null,
			options?: { saveFirst?: boolean },
		) =>
			confirm(
				`block:${blockId}`,
				{ blocks: { [blockId]: record } },
				{ saveFirst: options?.saveFirst ?? (record !== null && "link" in record) },
			),
		/** 여러 블록의 기록을 한 번에 바꾼다. 같은 블록들을 연달아 보내면 앞의 것이 끝날 때까지 받지 않는다. */
		confirmBlocks: (blocks: NonNullable<StatusChange["blocks"]>, options?: { saveFirst?: boolean }) =>
			void confirm(
				`blocks:${Object.keys(blocks).toSorted().join(",")}`,
				{ blocks },
				{ saveFirst: options?.saveFirst ?? false },
			),
	};
}
