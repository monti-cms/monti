import type { EventListener, MontiEvent } from "./types";

/**
 * 커밋된 쓰기와 성공한 외부 효과의 구독자 목록. `emit`은 각 구독자를 독립 호출하고 완료를 기다리지 않으며, 한 구독자의
 * 동기 예외나 실패 Promise가 쓰기 결과나 다른 구독자에게 영향을 주지 않는다. `flushEvents`는 진행 중인 모든 구독자
 * Promise(연쇄 이벤트 포함)가 끝날 때까지 기다리고 오류를 던지지 않는다. 구독자마다 이벤트의 사본을 받으므로, 한 구독자가
 * 값을 고쳐도 호출자의 반환값과 다른 구독자가 받는 값은 그대로다.
 */
export function createEvents() {
	const listeners = new Set<EventListener>();
	const pending = new Set<Promise<void>>();

	function onEvent(listener: EventListener): () => void {
		listeners.add(listener);
		return function off() {
			listeners.delete(listener);
		};
	}

	function emit(event: MontiEvent): void {
		for (const listener of [...listeners]) notify(pending, listener, event);
	}

	async function flushEvents(): Promise<void> {
		while (pending.size > 0) await Promise.all([...pending]);
	}

	return { onEvent, emit, flushEvents };
}

function notify(pending: Set<Promise<void>>, listener: EventListener, event: MontiEvent): void {
	try {
		const settled: Promise<void> = Promise.resolve(listener(structuredClone(event)))
			.catch(ignore)
			.finally(() => {
				pending.delete(settled);
			});
		pending.add(settled);
	} catch {
		// The subscriber's own error: the core publishes and is done.
	}
}

function ignore(): void {}
