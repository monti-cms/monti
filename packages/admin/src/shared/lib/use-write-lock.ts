import { useCallback, useMemo, useRef, useState, useSyncExternalStore } from "react";

export interface WriteLock {
	/** 쓰기가 진행 중인지. 버튼을 끄는 데 쓴다. */
	pending: boolean;
	/** 잠겨 있지 않으면 `task`를 잠근 채 실행하고 `true`를, 잠겨 있으면 실행하지 않고 `false`를 돌려준다. */
	run: (task: () => Promise<void>) => Promise<boolean>;
}

interface ScopedLockEntry {
	busy: boolean;
	listeners: Set<() => void>;
}

const scopedLocks = new WeakMap<object, Map<string, ScopedLockEntry>>();

function entryFor(scope: object, key: string): ScopedLockEntry {
	let byKey = scopedLocks.get(scope);
	if (!byKey) {
		byKey = new Map();
		scopedLocks.set(scope, byKey);
	}
	let entry = byKey.get(key);
	if (!entry) {
		entry = { busy: false, listeners: new Set() };
		byKey.set(key, entry);
	}
	return entry;
}

function notifyEntry(entry: ScopedLockEntry): void {
	for (const listener of entry.listeners) listener();
}

/** 쓰기 요청의 중복 클릭을 막는 잠금. 같은 프레임 안의 연타는 state가 아니라 ref로 막는다. */
export function useWriteLock(): WriteLock {
	const busyRef = useRef(false);
	const [pending, setPending] = useState(false);
	const run = useCallback(async (task: () => Promise<void>) => {
		if (busyRef.current) return false;
		busyRef.current = true;
		setPending(true);
		try {
			await task();
			return true;
		} finally {
			busyRef.current = false;
			setPending(false);
		}
	}, []);
	return useMemo(() => ({ pending, run }), [pending, run]);
}

/**
 * `scope`(예: `QueryClient`)와 `key` 단위로 공유되는 쓰기 잠금.
 * 요청 진행 중 탭을 떠났다 다시 돌아와 컴포넌트가 재마운트되어도 잠금 상태가 유지된다.
 */
export function useScopedWriteLock(scope: object, key: string): WriteLock {
	const subscribe = useCallback(
		(listener: () => void) => {
			const entry = entryFor(scope, key);
			entry.listeners.add(listener);
			return () => {
				entry.listeners.delete(listener);
			};
		},
		[scope, key],
	);
	const getSnapshot = useCallback(() => entryFor(scope, key).busy, [scope, key]);
	const pending = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
	const run = useCallback(
		async (task: () => Promise<void>) => {
			const entry = entryFor(scope, key);
			if (entry.busy) return false;
			entry.busy = true;
			notifyEntry(entry);
			try {
				await task();
				return true;
			} finally {
				entry.busy = false;
				notifyEntry(entry);
			}
		},
		[scope, key],
	);
	return useMemo(() => ({ pending, run }), [pending, run]);
}
