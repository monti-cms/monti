import { useQueryClient } from "@tanstack/react-query";
import type { In, Schema } from "../../../data/types.ts";
import { schemaQueries } from "../../../entities/schema/api/queries.ts";
import { isSameActiveSession, sessionEpochOf } from "../../../entities/session/api/queries.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { useScopedWriteLock } from "../../../shared/lib/use-write-lock.ts";
import { reportSettingsWriteError } from "./settings-load-error.tsx";
import { useMountedRef } from "./use-mounted-ref.ts";

type SchemaUpdate = In<"schema", "update">;

interface SchemaWriteHandlers {
	/** 서버가 받아들였다. 캐시에 새 스키마를 넣은 바로 뒤, 화면이 아직 서 있을 때만 부른다. */
	onSaved?: (updated: Schema) => void;
	/** 다른 수정이 먼저 저장되어 거절됐고 최신 스키마를 다시 읽었다. 화면이 아직 서 있을 때만 부른다. */
	onConflict?: (latest: Schema) => void;
	/** 화면 안 오류 안내를 바꾼다. 새로 저장을 시작하면 `null`로 지운다. */
	onError: (message: string | null) => void;
}

const isConflict = (error: unknown): boolean => (error as { code?: unknown } | null)?.code === "CONFLICT";

/**
 * 언어 탭과 컬렉션 탭이 함께 쓰는 스키마 저장. 세션 단위 잠금 하나로 겹친 쓰기를 막고, `CONFLICT`면 다시 보내지 않고 최신 스키마만
 * 다시 읽는다. 기다리는 동안 세션이 바뀌었으면 캐시도 화면도 건드리지 않는다.
 */
export function useSchemaWrite(onNotify: (message: string) => void) {
	const client = useAdminClient();
	const queryClient = useQueryClient();
	const m = useMessages();
	const lock = useScopedWriteLock(queryClient, "settings.schema");
	const mountedRef = useMountedRef();
	const query = schemaQueries.get(client);

	/** 응답을 다 처리하면 풀리는 약속을 돌려준다. 다른 쓰기가 진행 중이면 보내지 않고 바로 풀린다. */
	const write = async (update: SchemaUpdate, { onSaved, onConflict, onError }: SchemaWriteHandlers): Promise<void> => {
		const epochAtStart = sessionEpochOf(queryClient);
		const isStale = () => !isSameActiveSession(queryClient, epochAtStart);

		const reload = async () => {
			// 저장보다 먼저 떠난 조회가 옛 스키마로 덮지 않게 멈추고 새로 읽는다.
			await queryClient.cancelQueries({ queryKey: schemaQueries.all });
			if (isStale()) return;
			const latest = await queryClient.fetchQuery({ ...query, staleTime: 0 });
			if (!isStale() && mountedRef.current) onConflict?.(latest);
		};

		await lock.run(async () => {
			if (mountedRef.current) onError(null);
			try {
				const updated = await client.schema.update(update);
				if (isStale()) return;
				queryClient.setQueryData(query.queryKey, updated);
				if (mountedRef.current) onSaved?.(updated);
				await queryClient.invalidateQueries({ queryKey: schemaQueries.all });
				if (isStale()) return;
				onNotify(m.settings.saved);
			} catch (error) {
				// 다시 읽지 못해도 충돌 안내는 그대로 띄운다.
				if (isConflict(error) && !isStale()) await reload().catch(() => undefined);
				reportSettingsWriteError({
					queryClient,
					epochAtStart,
					mounted: mountedRef.current,
					error,
					messages: m,
					onBanner: onError,
					onNotify,
				});
			}
		});
	};

	return { pending: lock.pending, write };
}
