import { createContext, type ReactNode, useContext, useEffect, useMemo, useRef } from "react";
import { type Notice, useNotice } from "./use-notice.ts";

export interface AppNoticeActions {
	/** 앱 틀(`AdminFrame`) 레벨에 잠깐 뜨는 완료·오류 토스트를 표시한다. 라우트가 바뀌어도 유지된다. */
	show: (message: string) => void;
	/** 표시 중인 앱 레벨 토스트를 즉시 닫는다(로그아웃·로그인 화면 전환 시 잔류 방지). */
	dismiss: () => void;
}

const AppNoticeContext = createContext<AppNoticeActions | null>(null);
const AppNoticeValueContext = createContext<Notice<never> | null>(null);

/** 앱 전체에서 공유하는 알림 공급자. 정상 경로와 오류 안내 경로(`RootNotFound`) 사이를 이동해도 진행 중이던 쓰기 결과 토스트가 유지된다. */
export function AppNoticeProvider({ children }: { children: ReactNode }) {
	const state = useNotice<never>({ plainMs: 3500, undoMs: 5000 });
	const mountedRef = useRef(true);
	useEffect(() => {
		mountedRef.current = true;
		return () => {
			mountedRef.current = false;
		};
	}, []);
	const actions = useMemo<AppNoticeActions>(
		() => ({
			show: (message) => {
				if (mountedRef.current) state.show(message);
			},
			dismiss: () => {
				if (mountedRef.current) state.dismiss();
			},
		}),
		[state.dismiss, state.show],
	);
	return (
		<AppNoticeContext value={actions}>
			<AppNoticeValueContext value={state.notice}>{children}</AppNoticeValueContext>
		</AppNoticeContext>
	);
}

/** 앱 레벨 알림 표시 함수. `AppNoticeProvider` 밖(단독 화면 스토리 등)에서는 `null`을 돌려준다. */
export function useOptionalAppNotice(): AppNoticeActions | null {
	return useContext(AppNoticeContext);
}

/** 현재 표시 중인 앱 레벨 알림. */
export function useAppNoticeValue(): Notice<never> | null {
	return useContext(AppNoticeValueContext);
}
