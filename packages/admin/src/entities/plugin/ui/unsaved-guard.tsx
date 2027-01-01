import {
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import { createRoot } from "react-dom/client";
import { I18nProvider, type Language, useLanguage } from "../../../shared/i18n/i18n.tsx";
import type { LeaveGuard } from "../../../shared/lib/leave-guard.ts";
import { createLeaveQuestion, type LeaveQuestion } from "../../../shared/lib/leave-question.ts";
import { LeaveDialog } from "../../../shared/ui/leave-dialog.tsx";

// 플러그인 화면의 저장하지 않은 변경 보호. 화면을 옮길 때와 플러그인이 직접 물을 때 같은 확인 창 하나를 쓴다.

/** 저장하지 않은 변경을 가진 곳들과, 그것을 버려도 되는지 묻는 창 하나. */
interface UnsavedWork {
	/** 변경을 가진 곳을 더한다. 돌려준 함수로 빼면, 변경이 더 남지 않은 창은 `false`로 닫힌다. */
	watch: (isDirty: () => boolean) => () => void;
	isDirty: () => boolean;
	/** 변경 하나가 저장되었음을 알린다. 더 남은 변경이 없으면 물을 까닭도 없으므로 열린 창은 `true`로 닫힌다. */
	settle: () => void;
	/** 버려도 되는지 묻는다. 변경을 가진 곳이 이미 사라졌으면 `false`다. */
	confirm: () => Promise<boolean>;
}

function createUnsavedWork(question: LeaveQuestion): UnsavedWork {
	const places = new Set<() => boolean>();
	let discarded = false;
	const hasChanges = () => [...places].some((place) => place());
	const isDirty = () => !discarded && hasChanges();
	return {
		watch: (place) => {
			places.add(place);
			return () => {
				places.delete(place);
				if (!hasChanges()) question.answer(false);
			};
		},
		isDirty,
		settle: () => {
			if (!hasChanges()) question.answer(true);
		},
		confirm: async () => {
			if (!isDirty()) return true;
			const leave = await question.ask();
			if (leave) {
				discarded = true;
				setTimeout(() => {
					discarded = false;
				}, 0);
			}
			return leave;
		},
	};
}

const UnsavedWorkContext = createContext<UnsavedWork | null>(null);

/** 플러그인 페이지 하나의 변경을 라우터의 이탈 확인(`leaveGuard`)에 잇고 확인 창을 그린다. */
export function UnsavedGuardProvider({ leaveGuard, children }: { leaveGuard?: LeaveGuard; children: ReactNode }) {
	const [open, setOpen] = useState(false);
	const [{ question, work }] = useState(() => {
		const created = createLeaveQuestion(setOpen);
		return { question: created, work: createUnsavedWork(created) };
	});
	useEffect(() => leaveGuard?.watch({ losesWork: work.isDirty, confirmLeave: work.confirm }), [leaveGuard, work]);
	return (
		<UnsavedWorkContext value={work}>
			{children}
			<LeaveDialog open={open} onAnswer={question.answer} />
		</UnsavedWorkContext>
	);
}

/** 확인 창을 그려 줄 `UnsavedGuardProvider`가 없는 곳(도구 · 설정 탭, 팝업, 홀로 띄운 화면)에서 창을 문서에 직접 띄우는 물음. */
function createStandaloneQuestion(languageOf: () => Language): LeaveQuestion {
	let close = () => {};
	const question = createLeaveQuestion((open) => {
		if (!open) return close();
		const host = document.body.appendChild(document.createElement("div"));
		const root = createRoot(host);
		root.render(
			<I18nProvider language={languageOf()}>
				<LeaveDialog open onAnswer={question.answer} />
			</I18nProvider>,
		);
		// 화면이 내려가는 중에도 닫힌다. React가 그리는 동안에는 다른 뿌리를 바로 내릴 수 없어 한 박자 미룬다.
		close = () =>
			queueMicrotask(() => {
				root.unmount();
				host.remove();
			});
	});
	return question;
}

/**
 * 플러그인 페이지의 저장하지 않은 변경(`dirty`)을 지킨다. 켜져 있는 동안 다른 화면으로 옮기거나 창을 닫으려 하면 관리자가 먼저 묻는다. 같은
 * 페이지에서 쿼리만 바뀌는 이동은 묻지 않으므로, 페이지 안에서 다른 항목을 열 때는 `confirmDiscard`로 직접 묻는다.
 *
 * `confirmDiscard()`는 `dirty`가 거짓이면 바로 `true`다. 참이면 확인 창을 열어 `나가기`는 `true`, 취소나 화면이 사라지는 것은 `false`다.
 * 창이 열린 사이 저장이 끝나 `dirty`가 거짓이 되면 창이 저절로 닫히고 `true`다.
 * 사이드바 페이지 밖(도구 · 설정 탭, 팝업)에서는 `confirmDiscard`만 동작하고 화면 이동은 막지 않는다.
 */
export function useUnsavedGuard(dirty: boolean): { confirmDiscard: () => Promise<boolean> } {
	const language = useLanguage();
	const latest = useRef({ dirty, language });
	latest.current = { dirty, language };
	const [standalone] = useState(() => createUnsavedWork(createStandaloneQuestion(() => latest.current.language)));
	const work = useContext(UnsavedWorkContext) ?? standalone;
	useLayoutEffect(() => work.watch(() => latest.current.dirty), [work]);
	useEffect(() => {
		if (!dirty) work.settle();
	}, [dirty, work]);
	const confirmDiscard = useCallback(() => (latest.current.dirty ? work.confirm() : Promise.resolve(true)), [work]);
	return { confirmDiscard };
}
