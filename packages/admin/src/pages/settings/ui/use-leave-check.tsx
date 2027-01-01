import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import type { LeaveCheck, LeaveGuard, LeaveScope } from "../../../shared/lib/leave-guard.ts";
import { createLeaveQuestion } from "../../../shared/lib/leave-question.ts";
import { LeaveDialog } from "../../../shared/ui/leave-dialog.tsx";

/** 저장하지 않은 변경이 있을 때 옮겨도 되는지 묻는다. `losesWork`가 참인 이동을 라우터가 물으면 확인 창을 열고 답을 돌려준다. */
export function useLeaveCheck(
	leaveGuard: LeaveGuard | undefined,
	losesWork: (scope: LeaveScope) => boolean,
): { dialog: ReactNode; confirmLeave: LeaveCheck["confirmLeave"] } {
	const [open, setOpen] = useState(false);
	const losesWorkRef = useRef(losesWork);
	losesWorkRef.current = losesWork;
	const [question] = useState(() => createLeaveQuestion(setOpen));
	useEffect(() => () => question.answer(false), [question]);

	const check = useMemo<LeaveCheck>(
		() => ({
			losesWork: (scope = "leave") => losesWorkRef.current(scope),
			confirmLeave: (scope = "leave") => (losesWorkRef.current(scope) ? question.ask() : Promise.resolve(true)),
		}),
		[question],
	);
	useEffect(() => (leaveGuard ? leaveGuard.watch(check) : undefined), [leaveGuard, check]);

	return { dialog: <LeaveDialog open={open} onAnswer={question.answer} />, confirmLeave: check.confirmLeave };
}
