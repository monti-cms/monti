import { skipToken, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { AiClientError } from "../../client/error.ts";
import type { AiKeyTarget, AiSettings } from "../../run/types.ts";
import { sameKeyTarget } from "../model/keys.ts";
import { useAi } from "./ai-context.tsx";
import { type AiKeyOption, aiKeysKey, settingsKey } from "./queries.ts";

export type ReviewedSettings = AiSettings & { expectedKeyTarget?: AiKeyTarget };

interface SettingsSaveState {
	/** 저장 요청의 답을 기다리는 중인지. */
	saving: boolean;
	/** 마지막 저장이 받아들여졌는지. */
	saved: boolean;
	error: unknown;
	/** 보냈지만 아직 저장되지 않은 값. 실패해도 남는다. */
	input: ReviewedSettings | null;
}

const IDLE: SettingsSaveState = { saving: false, saved: false, error: null, input: null };

/**
 * AI 설정 저장. 설정 탭을 떠났다 돌아와도 잠금과 실패한 값이 이어진다.
 *
 * 상태를 쿼리 캐시에 둔다. 호스트는 세션이 끝나면 보호된 캐시를 비우므로 저장 상태도 그 세션과 함께 사라지고, 늦게 온 답은
 * 제 상태가 사라진 것을 보고 버려져 다음 세션이 읽은 설정을 덮지 않는다.
 */
export function useSettingsSave() {
	const { id, client } = useAi();
	const queryClient = useQueryClient();
	const cache = queryClient.getQueryCache();
	const queryKey = ["ai", id, "settings-save"];
	const { data: status = IDLE } = useQuery({
		queryKey,
		// 서버에서 읽는 값이 아니라 이 화면이 써넣는 값이다. 호스트가 쿼리를 모두 다시 불러도 진행 중인 저장을 덮지 않는다.
		queryFn: skipToken,
		initialData: IDLE,
		// 답을 오래 기다리는 동안 탭을 떠나 있어도 잠금이 풀리지 않는다.
		gcTime: Number.POSITIVE_INFINITY,
	});
	const find = () => cache.find<SettingsSaveState>({ queryKey });

	/** 끝난 저장의 결과를 지운다. 진행 중인 저장은 그대로 둔다. */
	function clear(): void {
		const entry = find();
		if (!entry?.state.data?.saving) entry?.setData(IDLE);
	}

	/** `input`을 저장한다. 앞선 저장이 끝나지 않았으면 보내지 않는다. */
	async function save(input: ReviewedSettings): Promise<void> {
		const entry = find();
		if (entry === undefined || entry.state.data?.saving) return;
		const isCurrent = () => find() === entry;
		entry.setData({ ...IDLE, saving: true, input });
		try {
			const saved = await client.settings.update(input);
			if (!isCurrent()) return;
			// 이미 키의 연결 대상이 바뀌었다면 새 대상에서 조회한 설정을 옛 저장 응답으로 덮지 않는다.
			const keys = queryClient.getQueryData<AiKeyOption[]>(aiKeysKey);
			const target = keys?.find((key) => key.id === input.keyId)?.target;
			if (keys && input.expectedKeyTarget && !sameKeyTarget(input.expectedKeyTarget, target)) {
				await queryClient.invalidateQueries({ queryKey: settingsKey(id), exact: true });
			} else {
				// 저장보다 먼저 떠난 조회가 옛 설정으로 덮지 않게 멈춘다.
				await queryClient.cancelQueries({ queryKey: settingsKey(id) });
				if (!isCurrent()) return;
				queryClient.setQueryData(settingsKey(id), saved);
			}
			if (!isCurrent()) return;
			entry.setData({ ...IDLE, saved: true });
		} catch (error) {
			if (isCurrent()) {
				entry.setData({ ...IDLE, error, input });
				if (error instanceof AiClientError && error.code === "CONFLICT")
					void queryClient.invalidateQueries({ queryKey: aiKeysKey });
			}
		}
	}

	// 탭을 떠나면 저장했다는 알림만 지운다. 실패한 저장은 고른 값과 함께 남아 돌아왔을 때 보인다.
	useEffect(
		() => () => {
			const entry = cache.find<SettingsSaveState>({ queryKey: ["ai", id, "settings-save"] });
			if (entry?.state.data?.saved) entry.setData(IDLE);
		},
		[cache, id],
	);

	return { status, save, clear };
}
