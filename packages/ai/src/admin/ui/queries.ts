import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { AiKeyTarget, AiSettings } from "../../run/types.ts";
import {
	aiKeyDetail,
	aiKeyLabel,
	filterAiKeys,
	type KeyService,
	type StoredKey,
	sameKeyTarget,
} from "../model/keys.ts";
import { useAi } from "./ai-context.tsx";

interface KeysResource {
	list(input: object): Promise<StoredKey[]>;
	services(input: object): Promise<KeyService[]>;
}

/** 키 고르기의 보기 하나. */
export interface AiKeyOption {
	id: string;
	label: string;
	target: AiKeyTarget;
	/** 고른 뒤 칸 아래에 끝까지 적는 글. */
	detail: string;
}

export const aiKeysKey = ["keys", "ai"] as const;
export const settingsKey = (id: string) => [...aiKeysKey, id, "settings"] as const;

/** 기본 키 · 모델. 설정 탭과 대화 화면이 같은 쿼리를 읽어, 저장하면 대화 화면도 바로 열린다. */
export function useAiSettings() {
	const { id, client } = useAi();
	return useQuery({ queryKey: settingsKey(id), queryFn: ({ signal }) => client.settings.get({ signal }) });
}

/**
 * 저장된 키 가운데 AI 공급자의 것. 키와 키 서비스를 한 쿼리로 함께 읽어, 하나라도 실패하면 오류이고 다시 시도하면 둘 다 다시 읽는다.
 * `keys`로 시작하는 키라 API 키 화면에서 고치면 함께 다시 읽는다.
 */
export function useAiKeys() {
	const { api, id } = useAi();
	const queryClient = useQueryClient();
	async function load({ signal }: { signal: AbortSignal }): Promise<AiKeyOption[]> {
		const keys = api.resource<KeysResource>("keys");
		const [stored, services] = await Promise.all([keys.list({}, { signal }), keys.services({}, { signal })]);
		signal.throwIfAborted();
		const options = filterAiKeys(stored, services).map((key) => ({
			id: key.id,
			target: { service: key.service, baseUrl: key.base_url },
			label: aiKeyLabel(key, services),
			detail: aiKeyDetail(key, services),
		}));
		// 키와 설정을 동시에 다시 읽던 도중 연결 대상이 바뀌면, 새 대상에 맞는 설정을 다시 확인한다.
		const previous = queryClient.getQueryData<AiKeyOption[]>(aiKeysKey);
		const saved = queryClient.getQueryData<AiSettings>(settingsKey(id));
		if (
			previous &&
			saved?.keyId &&
			!sameKeyTarget(
				previous.find((key) => key.id === saved.keyId)?.target,
				options.find((key) => key.id === saved.keyId)?.target,
			)
		) {
			void queryClient.invalidateQueries({ queryKey: settingsKey(id), exact: true });
		}
		return options;
	}
	return useQuery({ queryKey: aiKeysKey, queryFn: load });
}

/** 고른 키로 쓸 수 있는 모델들. 키를 바꾸면 앞선 요청은 중단되고 그 응답은 쓰지 않는다. */
export function useAiModels(key: AiKeyOption | undefined) {
	const { id, client } = useAi();
	return useQuery({
		queryKey: ["ai", id, "models", key?.id, key?.target.service, key?.target.baseUrl],
		queryFn: ({ signal }) => client.models.list({ keyId: key?.id ?? "" }, { signal }),
		enabled: key !== undefined,
	});
}

export type ChatGate = "loading" | "error" | "unset" | "ready";

/** 대화를 시작할 수 있는지: 기본 키와 모델이 모두 정해져 있어야 한다. */
export function chatGateOf({ data, isError }: { data: AiSettings | undefined; isError: boolean }): ChatGate {
	if (data === undefined) return isError ? "error" : "loading";
	return data.keyId === null || data.model === null ? "unset" : "ready";
}
