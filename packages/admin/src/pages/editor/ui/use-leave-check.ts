import { useEffect, useMemo, useRef, useState } from "react";
import { isDirty } from "../model/editor-session.ts";
import type { EditorSession } from "./editor-session.ts";
import type { LeaveCheck } from "./leave-guard.ts";

/**
 * 이 편집기의 나가기 확인. 라우터와 `글 목록` 단추가 같은 창 하나로 묻는다.
 * 창이 어떻게 닫히든(취소 · Esc · 나가기 · 화면이 사라짐) 기다리는 답을 푼다.
 * 묻는 이유(`unsaved`)는 창을 열 때 한 번 정한다. 창이 떠 있는 동안 자동 저장이 끝나도, 닫히는 동안에도 바뀌지 않는다.
 */
export function useLeaveCheck(session: EditorSession | null) {
	const [open, setOpen] = useState(false);
	const [unsaved, setUnsaved] = useState(false);
	const waiting = useRef<{ promise: Promise<boolean>; resolve: (leave: boolean) => void } | null>(null);
	useEffect(() => () => waiting.current?.resolve(false), []);

	const check = useMemo<LeaveCheck | null>(() => {
		if (!session) return null;
		return {
			losesWork: () => session.losesWork(),
			confirmLeave: () => {
				if (!session.losesWork()) return Promise.resolve(true);
				if (!waiting.current) {
					let resolve: (leave: boolean) => void = () => undefined;
					const promise = new Promise<boolean>((done) => {
						resolve = done;
					});
					waiting.current = { promise, resolve };
					setUnsaved(isDirty(session.getState()));
					setOpen(true);
				}
				return waiting.current.promise;
			},
		};
	}, [session]);

	const answer = (leave: boolean) => {
		setOpen(false);
		if (leave) session?.discard();
		const pending = waiting.current;
		waiting.current = null;
		pending?.resolve(leave);
	};
	return { check, answer, open, unsaved };
}
