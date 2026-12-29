import type { AiClient } from "../../client/types.ts";
import type { AiSettings } from "../../run/types.ts";

interface SettingsSaveState {
	/** 저장 요청의 답을 기다리는 중인지. */
	saving: boolean;
	/** 마지막 저장이 받아들여졌는지. */
	saved: boolean;
	error: unknown;
	/** 보냈지만 아직 저장되지 않은 값. 실패해도 남는다. */
	input: AiSettings | null;
}

export interface SettingsSaver {
	getState(): SettingsSaveState;
	subscribe(listener: () => void): () => void;
	/** `input`을 저장하고 받은 값을 `apply`에 넘긴다. 앞선 저장이 끝나지 않았으면 보내지 않는다. */
	save(input: AiSettings, apply: (saved: AiSettings) => Promise<void>): Promise<void>;
	/** 끝난 저장의 결과를 지운다. 진행 중인 저장은 그대로 둔다. */
	clear(): void;
	/** 저장했다는 알림만 지운다. 실패한 저장은 고른 값과 함께 남아 돌아왔을 때 보인다. */
	forgetSaved(): void;
}

const IDLE: SettingsSaveState = { saving: false, saved: false, error: null, input: null };

/** 플러그인 인스턴스 하나의 AI 설정 저장. 설정 탭을 떠났다 돌아와도 잠금이 이어져, 겹친 저장이 나가거나 늦은 답이 새 값을 덮지 않는다. */
export function createSettingsSaver(client: AiClient): SettingsSaver {
	let state = IDLE;
	const listeners = new Set<() => void>();
	const set = (next: Partial<SettingsSaveState>) => {
		state = { ...IDLE, ...next };
		for (const listener of listeners) listener();
	};
	return {
		getState: () => state,
		subscribe(listener) {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
		async save(input, apply) {
			if (state.saving) return;
			set({ saving: true, input });
			try {
				await apply(await client.settings.update(input));
				set({ saved: true });
			} catch (error) {
				set({ error, input });
			}
		},
		clear() {
			if (!state.saving) set(IDLE);
		},
		forgetSaved() {
			if (state.saved) set(IDLE);
		},
	};
}
