import { useQueryClient } from "@tanstack/react-query";
import { configQueries, schemaQueries } from "../../../entities/schema/api/queries.ts";
import { isSameActiveSession, sessionEpochOf } from "../../../entities/session/api/queries.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { errorMessage, useMessages } from "../../../shared/i18n/i18n.tsx";
import { useScopedWriteLock } from "../../../shared/lib/use-write-lock.ts";
import { type RebasedDraft, rebaseDraft, type SettingsDraft } from "../model/settings-draft.ts";
import { schemaUpdateOf } from "../model/settings-save.ts";
import { useMountedRef } from "./use-mounted-ref.ts";

interface SaveHandlers {
	/** 스키마가 저장되어 초안에서 치워도 된다. */
	onSchemaSaved: () => void;
	/** 사이트 이름이 저장되어 초안에서 치워도 된다. */
	onNameSaved: () => void;
	/** 다른 수정이 먼저 저장되어, 최신 스키마 위에 초안을 다시 얹었다. */
	onRebased: (rebased: RebasedDraft) => void;
	onError: (message: string) => void;
}

const isConflict = (error: unknown): boolean => (error as { code?: unknown } | null)?.code === "CONFLICT";

/**
 * 마무리한 초안을 서버에 보낸다: 바뀐 스키마를 한 번에, 이어서 사이트 이름을. `CONFLICT`면 다시 보내지 않고 최신 스키마만 다시 읽는다.
 * 기다리는 동안 세션이 바뀌었으면 남은 저장도 하지 않고 캐시도 화면도 건드리지 않는다. 처리기는 화면이 아직 서 있을 때만 부른다.
 */
export function useSettingsSave(onNotify: (message: string) => void) {
	const client = useAdminClient();
	const queryClient = useQueryClient();
	const m = useMessages();
	const lock = useScopedWriteLock(queryClient, "settings.save");
	const mountedRef = useMountedRef();

	const send = async (draft: SettingsDraft, handlers: SaveHandlers): Promise<void> => {
		const epochAtStart = sessionEpochOf(queryClient);
		const isStale = () => !isSameActiveSession(queryClient, epochAtStart);
		const refreshes: Promise<void>[] = [];

		const rebase = async (): Promise<string | undefined> => {
			// 저장보다 먼저 떠난 조회가 옛 스키마로 덮지 않게 멈추고 새로 읽는다.
			await queryClient.cancelQueries({ queryKey: schemaQueries.all });
			if (isStale()) return;
			const latest = await queryClient.fetchQuery({ ...schemaQueries.get(client), staleTime: 0 });
			if (isStale() || !mountedRef.current) return;
			const rebased = rebaseDraft(draft, latest);
			handlers.onRebased(rebased);
			return rebased.keptSource && m.settings.languages.sourceKept(rebased.keptSource);
		};

		const saveSchema = async () => {
			const update = schemaUpdateOf(draft);
			if (update === undefined) return;
			const updated = await client.schema.update(update);
			if (isStale()) return;
			queryClient.setQueryData(schemaQueries.get(client).queryKey, updated);
			if (mountedRef.current) handlers.onSchemaSaved();
			refreshes.push(queryClient.invalidateQueries({ queryKey: schemaQueries.all }));
		};

		const saveName = async () => {
			const name = draft.siteName?.mine;
			if (name === undefined) return;
			await client.config.update({ name });
			if (isStale()) return;
			queryClient.setQueryData(configQueries.get(client).queryKey, (prev) => (prev ? { ...prev, name } : prev));
			if (mountedRef.current) handlers.onNameSaved();
			refreshes.push(queryClient.invalidateQueries({ queryKey: configQueries.all }));
		};

		const fail = (error: unknown, note?: string) => {
			if (isStale()) return;
			const message = [errorMessage(m, error), note].filter(Boolean).join(" ");
			if (mountedRef.current) handlers.onError(message);
			else onNotify(message);
		};

		try {
			await saveSchema();
		} catch (error) {
			// 다시 읽지 못해도 충돌 안내는 그대로 띄운다.
			const note = isConflict(error) && !isStale() ? await rebase().catch(() => undefined) : undefined;
			return fail(error, note);
		}
		if (isStale()) return;
		try {
			await saveName();
		} catch (error) {
			return fail(error);
		}
		await Promise.all(refreshes);
		if (!isStale()) onNotify(m.settings.saved);
	};

	return {
		pending: lock.pending,
		/** 다른 저장이 진행 중이면 보내지 않는다. */
		send: (draft: SettingsDraft, handlers: SaveHandlers) => void lock.run(() => send(draft, handlers)),
	};
}
