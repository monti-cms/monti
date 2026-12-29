import { ConfirmDialog } from "@monti-cms/ui";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { LeaveCheck, LeaveGuard, LeaveScope } from "../../../shared/lib/leave-guard.ts";

/** 저장하지 않은 변경이 있을 때 옮겨도 되는지 묻는다. `losesWork`가 참인 이동을 라우터가 물으면 확인 창을 열고 답을 돌려준다. */
export function useLeaveCheck(
	leaveGuard: LeaveGuard | undefined,
	losesWork: (scope: LeaveScope) => boolean,
): { dialog: ReactNode; confirmLeave: () => Promise<boolean> } {
	const m = useMessages();
	const [open, setOpen] = useState(false);
	const losesWorkRef = useRef(losesWork);
	losesWorkRef.current = losesWork;

	const waiting = useRef<{ promise: Promise<boolean>; resolve: (ok: boolean) => void } | null>(null);
	useEffect(() => () => waiting.current?.resolve(false), []);

	const check = useMemo<LeaveCheck>(
		() => ({
			losesWork: (scope = "leave") => losesWorkRef.current(scope),
			confirmLeave: (scope = "leave") => {
				if (!losesWorkRef.current(scope)) return Promise.resolve(true);
				if (!waiting.current) {
					let resolve: (ok: boolean) => void = () => undefined;
					const promise = new Promise<boolean>((done) => {
						resolve = done;
					});
					waiting.current = { promise, resolve };
					setOpen(true);
				}
				return waiting.current.promise;
			},
		}),
		[],
	);
	useEffect(() => (leaveGuard ? leaveGuard.watch(check) : undefined), [leaveGuard, check]);
	const confirmLeave = useCallback(() => check.confirmLeave(), [check]);

	const answer = (leave: boolean) => {
		setOpen(false);
		const pending = waiting.current;
		waiting.current = null;
		pending?.resolve(leave);
	};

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
	return { dialog, confirmLeave };
}
