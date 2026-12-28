import type { Monti, MontiConfig, MontiEvent } from "@monti-cms/core";
import { vi } from "vitest";

type EventListener = Parameters<Monti["onEvent"]>[0];
type SessionResult = Awaited<ReturnType<Monti["session"]["get"]>>;

export const SIGNED_IN: SessionResult = { admin: { id: "admin-1", email: "admin@example.com" } };
export const SIGNED_OUT: SessionResult = { admin: null };

const NO_INPUT = { type: "object", properties: {} };

interface FakeSite {
	preview?: MontiConfig["preview"];
	/** `entries.get`의 결과(기본: 없는 글). */
	getEntry?: () => Promise<unknown>;
}

/** 이 폴더가 쓰는 것만 가진 `monti`: 세션 조회, `config.get`, `entries.get`, `schema.get`, 명세, 이벤트 구독. `emit`은 구독자의 동기 예외를 숨기지 않는다. */
export function fakeMonti(
	getSession: () => Promise<SessionResult> = async () => SIGNED_IN,
	{ preview, getEntry = async () => null }: FakeSite = {},
) {
	const sessionGet = vi.fn(getSession);
	const entriesGet = vi.fn((_input: unknown) => getEntry());
	const listeners = new Set<EventListener>();
	const parts = {
		session: { get: sessionGet },
		config: { get: async () => ({ name: "시험 사이트", preview }) },
		entries: { get: entriesGet },
		schema: { get: async () => ({ locales: ["ko"], collections: {} }) },
		spec: () => [
			{ name: "session.get", kind: "read", sensitive: true, input: NO_INPUT },
			{ name: "schema.get", kind: "read", input: NO_INPUT },
		],
		onEvent: (listener: EventListener) => {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
	};
	const emit = (event: MontiEvent) => Promise.all([...listeners].map((listener) => listener(event)));
	return { monti: parts as unknown as Monti, sessionGet, entriesGet, emit };
}
