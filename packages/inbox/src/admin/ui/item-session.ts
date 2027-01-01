import type { Doc } from "@monti-cms/core";
import { codeOf, type InboxDetail, type ItemChange } from "./client.ts";

// 상세 창에서 조각 하나를 고치는 동안의 값과 저장. 쓰기는 한 줄로 서서, 뒤의 쓰기가 늘 앞의 쓰기가 돌려준 수정 시각으로 나간다.

export interface ItemDraft {
	title: string;
	tags: readonly string[];
	body?: Doc;
}

export interface ItemState {
	draft: ItemDraft;
	/** 마지막으로 서버에 있는 것으로 확인한 값. `draft`와 같은 객체면 저장할 것이 없다. */
	saved: ItemDraft;
	saving: boolean;
	/** 창을 연 뒤 한 번이라도 저장했는지. */
	stored?: boolean;
	/** 마지막 저장이 실패한 까닭. */
	failure?: "conflict" | "error";
}

/** 적기를 멈춘 뒤 저절로 저장하기까지의 시간. */
const AUTOSAVE_DELAY = 1500;

/** 떠나기 전에 보내는 중인 저장을 기다려 주는 가장 긴 시간. 답이 없는 서버 때문에 창이 닫히지 않는 일을 막는다. */
const SETTLE_LIMIT = 2000;

function changesOf({ title, tags, body }: ItemDraft, saved: ItemDraft): Omit<ItemChange, "id"> {
	return {
		...(title !== saved.title && { title: title.trim() || null }),
		...(tags !== saved.tags && { tags: [...tags] }),
		...(body !== saved.body && { body }),
	};
}

/** 고정과 시각을 뺀 조각의 내용. 두 답이 같은 것을 담았는지 견준다. */
const contentOf = ({ title, link, body, tags, status, entries }: InboxDetail): string =>
	JSON.stringify([title, link, body, tags, status, entries]);

export function createItemSession(
	item: InboxDetail,
	update: (change: ItemChange) => Promise<InboxDetail>,
	options: {
		canAutosave?: () => boolean;
		/** 이 탭에서 이 조각에 보낸 마지막 수정의 답(카드에서 고정한 것 포함). 보내는 중이면 끝나기를 기다린다. */
		lastWrite?: () => Promise<InboxDetail | undefined>;
	} = {},
) {
	const { id, title, tags, body } = item;
	const first: ItemDraft = { title: title ?? "", tags, body };
	let state: ItemState = { draft: first, saved: first, saving: false };
	/** 서버에 있는 것으로 아는 마지막 조각. */
	let known = item;
	let queue: Promise<unknown> = Promise.resolve();
	let timer: ReturnType<typeof setTimeout> | undefined;
	let paused = false;
	let discarded = false;
	const listeners = new Set<() => void>();

	const set = (change: Partial<ItemState>) => {
		state = { ...state, ...change };
		for (const listener of listeners) listener();
	};
	const inLine = (write: () => Promise<void>): Promise<void> => {
		const done = queue.then(() => {
			if (discarded) return;
			return write();
		});
		queue = done.catch(() => {});
		return done;
	};
	/**
	 * 모달을 열기 전에 카드에서 보낸 고정이 그 뒤에 끝났으면 그 수정 시각을 이어받아, 내 고정과 부딪치지 않는다. 그 답에 모르는 내용이
	 * 섞여 있으면 다른 곳에서도 고친 것이므로 이어받지 않고 서버가 충돌로 거절하게 둔다.
	 */
	const catchUp = async () => {
		const own = await options.lastWrite?.();
		if (own && own.updated_at > known.updated_at && contentOf(own) === contentOf(known)) known = own;
	};
	const send = async (change: Omit<ItemChange, "id">) => {
		known = await update({ id, ...change, expected_updated_at: known.updated_at });
	};
	const flush = async (auto = false) => {
		clearTimeout(timer);
		if (discarded) return;
		if (auto) {
			if (paused) return;
			if (options.canAutosave && !options.canAutosave()) {
				schedule();
				return;
			}
		}
		const { draft, saved } = state;
		if (draft === saved) return;
		set({ saving: true, failure: undefined });
		try {
			await catchUp();
			if (discarded) return;
			await send(changesOf(draft, saved));
			if (!discarded) set({ saving: false, stored: true, saved: draft });
		} catch (error) {
			if (!discarded) set({ saving: false, failure: codeOf(error) === "CONFLICT" ? "conflict" : "error" });
			throw error;
		}
	};
	const save = () => inLine(() => flush(false));
	const autosave = () => inLine(() => flush(true));
	const schedule = () => {
		clearTimeout(timer);
		// 다른 곳에서 먼저 고쳤거나 버렸거나 확인 창이 열려 있으면 자동 저장을 미룬다.
		if (discarded || paused || state.failure === "conflict" || state.draft === state.saved) return;
		timer = setTimeout(() => {
			if (discarded || paused) return;
			// 슬래시 메뉴나 이탈 확인 창이 열려 있으면 닫힐 때까지 자동 저장을 미룬다.
			if (options.canAutosave && !options.canAutosave()) {
				schedule();
				return;
			}
			void autosave().catch(() => {});
		}, AUTOSAVE_DELAY);
	};
	return {
		getState: () => state,
		subscribe: (listener: () => void) => {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
		change: (change: Partial<ItemDraft>) => {
			set({ draft: { ...state.draft, ...change } });
			schedule();
		},
		/** 저장할 것이 있으면 지금 저장한다. 실패하면 거절하고, 까닭은 `failure`에 남는다. */
		save,
		/** 남은 변경을 먼저 저장하고 상태를 바꾼다. */
		setStatus: (status: "inbox" | "archived") =>
			inLine(async () => {
				await flush();
				await catchUp();
				await send({ status });
			}),
		/** 위로 고정하거나 푼다. 고치던 것은 그대로 두고 고정만 보낸다. */
		setPinned: (pinned: boolean) =>
			inLine(async () => {
				await catchUp();
				await send({ pinned });
			}),
		/** 보내는 중인 저장이 끝나기를 기다린다. 새로 저장하지는 않고, 너무 오래 걸리면 그만 기다린다. */
		settle: async () => {
			if (!state.saving) return;
			let limit: ReturnType<typeof setTimeout> | undefined;
			await Promise.race([
				queue,
				new Promise((resolve) => {
					limit = setTimeout(resolve, SETTLE_LIMIT);
				}),
			]);
			clearTimeout(limit);
		},
		/** 이탈 확인 창이 열린 동안 자동 저장을 멈춘다. */
		pause: () => {
			paused = true;
			clearTimeout(timer);
		},
		/** 이탈을 취소하면 멈췄던 자동 저장을 다시 켠다. */
		resume: () => {
			paused = false;
			schedule();
		},
		/** 변경을 버리고 닫는다. 줄에 선 저장도 모두 건너뛴다. */
		discard: () => {
			discarded = true;
			clearTimeout(timer);
		},
		/** 저절로 저장하기를 그만둔다. */
		stop: () => clearTimeout(timer),
	};
}

export type ItemSession = ReturnType<typeof createItemSession>;
