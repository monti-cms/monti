import { ConfirmDialog } from "@monti-cms/ui";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { LeaveCheck, LeaveGuard } from "../../../shared/lib/leave-guard.ts";

/**
 * 저장하지 않은 변경이 있을 때 떠나도 되는지 묻는다. `losesWork`가 참인 동안 라우터가 물으면 확인 창을 열고 답을 돌려준다.
 * `discard`는 저장을 마쳐 더 묻지 않을 때 부른다.
 */
export function useLeaveCheck(
	leaveGuard: LeaveGuard | undefined,
	losesWork: boolean,
): { dialog: ReactNode; discard: () => void } {
	const m = useMessages();
	const [open, setOpen] = useState(false);
	const losesWorkRef = useRef(losesWork);
	losesWorkRef.current = losesWork;

	const waiting = useRef<{ promise: Promise<boolean>; resolve: (ok: boolean) => void } | null>(null);
	useEffect(() => () => waiting.current?.resolve(false), []);

	const discard = useCallback(() => {
		losesWorkRef.current = false;
	}, []);

	const confirmLeave = useCallback(() => {
		if (!losesWorkRef.current) return Promise.resolve(true);
		if (!waiting.current) {
			let resolve: (ok: boolean) => void = () => undefined;
			const promise = new Promise<boolean>((done) => {
				resolve = done;
			});
			waiting.current = { promise, resolve };
			setOpen(true);
		}
		return waiting.current.promise;
	}, []);

	const answer = (leave: boolean) => {
		setOpen(false);
		if (leave) discard();
		const pending = waiting.current;
		waiting.current = null;
		pending?.resolve(leave);
	};

	const check = useMemo<LeaveCheck>(() => ({ losesWork: () => losesWorkRef.current, confirmLeave }), [confirmLeave]);
	useEffect(() => (leaveGuard ? leaveGuard.watch(check) : undefined), [leaveGuard, check]);

	const dialog = (
		<ConfirmDialog
			open={open}
			onOpenChange={(next) => {
				if (!next) answer(false);
			}}
			title={m.editor.leaveTitle}
			description={m.editor.leaveNote}
			confirmLabel={m.editor.leaveConfirm}
			cancelLabel={m.cancel}
			danger
			onConfirm={() => answer(true)}
		/>
	);
	return { dialog, discard };
}
