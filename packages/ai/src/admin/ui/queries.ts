import { useQuery } from "@tanstack/react-query";
import type { AiSettings } from "../../run/types.ts";
import { filterAiKeys } from "../model/keys.ts";
import { useAi } from "./ai-context.tsx";

export interface StoredKey {
	id: string;
	service: string;
	name: string;
	last4: string;
}

interface KeysResource {
	list(input: object): Promise<StoredKey[]>;
}

const settingsKey = (id: string) => ["ai", id, "settings"] as const;

/** 기본 키 · 모델. 설정 탭과 대화 화면이 같은 쿼리를 읽어, 저장하면 대화 화면도 바로 열린다. */
export function useAiSettings() {
	const { id, client } = useAi();
	const query = useQuery({ queryKey: settingsKey(id), queryFn: ({ signal }) => client.settings.get({ signal }) });
	return { ...query, queryKey: settingsKey(id) };
}

/** 저장된 키 가운데 AI 공급자의 것. `keys`로 시작하는 키라 API 키 화면에서 고치면 함께 다시 읽는다. */
export function useAiKeys() {
	const { api } = useAi();
	return useQuery({
		queryKey: ["keys", "ai"],
		queryFn: ({ signal }) => api.resource<KeysResource>("keys").list({}, { signal }),
		select: (keys) => filterAiKeys(keys),
	});
}

/** 고른 키로 쓸 수 있는 모델들. 키를 바꾸면 앞선 요청은 중단되고 그 응답은 쓰지 않는다. */
export function useAiModels(keyId: string | null) {
	const { id, client } = useAi();
	return useQuery({
		queryKey: ["ai", id, "models", keyId],
		queryFn: ({ signal }) => client.models.list({ keyId: keyId ?? "" }, { signal }),
		enabled: keyId !== null,
	});
}

export type ChatGate = "loading" | "error" | "unset" | "ready";

/** 대화를 시작할 수 있는지: 기본 키와 모델이 모두 정해져 있어야 한다. */
export function chatGateOf({ data, isError }: { data: AiSettings | undefined; isError: boolean }): ChatGate {
	if (data === undefined) return isError ? "error" : "loading";
	return data.keyId === null || data.model === null ? "unset" : "ready";
}
