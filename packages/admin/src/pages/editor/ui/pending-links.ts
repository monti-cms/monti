import { useSyncExternalStore } from "react";
import type { PendingLinks } from "../model/translation-skeleton.ts";

// 번역을 시작할 때 비워 둔 번역 블록과 그 원문 블록의 쌍. 서버에는 적지 않고, 이 탭에서 새로 고쳐도 남게 sessionStorage에 둔다.
// 저장소를 읽거나 쓰지 못하면(사생활 보호 모드 · 가득 참) 이 탭의 메모리에만 둔다.

const EMPTY: PendingLinks = Object.freeze({}) as PendingLinks;
const held = new Map<string, PendingLinks>();
const listeners = new Set<() => void>();

const keyOf = (id: string, locale: string) => `monti:pending-links:${id}:${locale}`;

const isLinks = (value: unknown): value is PendingLinks =>
	typeof value === "object" && value !== null && !Array.isArray(value);

function stored(key: string): PendingLinks {
	try {
		const raw = sessionStorage.getItem(key);
		const value: unknown = raw === null ? null : JSON.parse(raw);
		return isLinks(value) && Object.keys(value).length > 0 ? value : EMPTY;
	} catch {
		return EMPTY;
	}
}

function read(key: string): PendingLinks {
	const known = held.get(key);
	if (known) return known;
	const value = stored(key);
	held.set(key, value);
	return value;
}

function write(key: string, links: PendingLinks): void {
	const next = Object.keys(links).length > 0 ? links : EMPTY;
	held.set(key, next);
	try {
		if (next === EMPTY) sessionStorage.removeItem(key);
		else sessionStorage.setItem(key, JSON.stringify(next));
	} catch {
		// 저장소를 쓰지 못해도 이 탭의 메모리에는 남는다.
	}
	for (const listener of listeners) listener();
}

const getPendingLinks = (id: string, locale: string): PendingLinks => read(keyOf(id, locale));

export const setPendingLinks = (id: string, locale: string, links: PendingLinks): void =>
	write(keyOf(id, locale), links);

/** 번역 블록 `targetId`의 쌍을 지우고 지운 것을 돌려준다. 없으면 `undefined`다. */
export function takePendingTarget(id: string, locale: string, targetId: string): PendingLinks[string] | undefined {
	const taken = getPendingLinks(id, locale)[targetId];
	removePendingTargets(id, locale, [targetId]);
	return taken;
}

/** 지웠던 쌍을 다시 넣는다. */
export const restorePendingLinks = (id: string, locale: string, links: PendingLinks): void =>
	setPendingLinks(id, locale, { ...getPendingLinks(id, locale), ...links });

/** 번역 블록 `targetIds`의 쌍을 지운다. 지울 것이 없으면 아무것도 알리지 않는다. */
export function removePendingTargets(id: string, locale: string, targetIds: readonly string[]): void {
	const links = getPendingLinks(id, locale);
	const gone = targetIds.filter((target) => Object.hasOwn(links, target));
	if (gone.length === 0) return;
	const next = { ...links };
	for (const target of gone) delete next[target];
	setPendingLinks(id, locale, next);
}

function subscribe(listener: () => void): () => void {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

/** 글 `id`의 `locale` 번역에서 아직 잇지 않은 쌍. 번역이 아니면(`id`가 비었으면) 늘 빈 값이다. */
export function usePendingLinks(id: string, locale: string): PendingLinks {
	return useSyncExternalStore(subscribe, () => (id === "" ? EMPTY : getPendingLinks(id, locale)));
}
