import type { Monti, MontiEvent } from "@monti-cms/core";
import { vi } from "vitest";

type EventListener = Parameters<Monti["onEvent"]>[0];
type SessionResult = Awaited<ReturnType<Monti["session"]["get"]>>;

const SIGNED_IN: SessionResult = { admin: { id: "admin-1", email: "admin@example.com" } };
export const SIGNED_OUT: SessionResult = { admin: null };

const NO_INPUT = { type: "object", properties: {} };

/** 이 폴더가 쓰는 것만 가진 `monti`: 세션 조회, `schema.get`, 명세, 이벤트 구독. `emit`은 구독자의 동기 예외를 숨기지 않는다. */
export function fakeMonti(getSession: () => Promise<SessionResult> = async () => SIGNED_IN) {
	const sessionGet = vi.fn(getSession);
	const listeners = new Set<EventListener>();
	const parts = {
		session: { get: sessionGet },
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
	return { monti: parts as unknown as Monti, sessionGet, emit };
}
