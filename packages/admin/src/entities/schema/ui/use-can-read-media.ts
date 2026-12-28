import { useQuery } from "@tanstack/react-query";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { configQueries } from "../api/queries.ts";

/**
 * 미디어를 읽어도 되는지. 저장소가 없는 사이트의 서버는 미디어 조회를 거절하므로 `false`다. 설정을 읽는 동안에는 `undefined`이고,
 * 설정을 읽지 못했으면 알 수 없으니 읽어 본다.
 */
export function useCanReadMedia(): boolean | undefined {
	const config = useQuery(configQueries.get(useAdminClient()));
	return config.data ? config.data.storage !== undefined : config.isError || undefined;
}
