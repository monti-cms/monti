import { createContext, type ReactNode, useContext, useMemo } from "react";

// 떠 있는 판이 붙을 곳. 판마다 어디에 붙을지 스스로 정하지 않고 여기서 읽는다.
// ScrollArea · WorkspaceShell이 문서에 속한 판(`Anchored`)의 층을 주고, 부품 모음 시트는 모든 판을 담을 상자를 준다.

export interface OverlayHost {
	/** 열고 닫히는 판(메뉴 · 선택 목록 · 툴팁 · 팝오버 · 대화상자)을 붙일 곳. 없으면 Base UI 기본(바깥 판이나 `body`), `null`이면 자리가 생길 때까지 기다린다. */
	container?: HTMLElement | null;
	/** 부품 모음 시트 전용: 눌러 열지 않아도 판을 열린 채로 그린다. */
	open?: true;
	/** 가장 가까운 ScrollArea 안의 층. 글과 함께 스크롤되고 함께 잘린다. */
	scrollLayer?: HTMLElement | null;
	/** 가장 가까운 ScrollArea의 스크롤 칸. 없으면 ScrollArea 밖, `null`이면 칸이 생기는 중이다. */
	viewport?: HTMLElement | null;
	/** WorkspaceShell 안의 층. 앱 화면 위, Monti 창 아래에 선다. */
	workspaceLayer?: HTMLElement | null;
}

const OverlayHostContext = createContext<OverlayHost>({});

/** 준 것만 바꾸고 나머지는 바깥 값을 이어받는다. */
export function OverlayHostProvider({ children, ...next }: OverlayHost & { children: ReactNode }) {
	const outer = useContext(OverlayHostContext);
	const { container, open, scrollLayer, viewport, workspaceLayer } = { ...outer, ...next };
	const value = useMemo(
		() => ({ container, open, scrollLayer, viewport, workspaceLayer }),
		[container, open, scrollLayer, viewport, workspaceLayer],
	);
	return <OverlayHostContext.Provider value={value}>{children}</OverlayHostContext.Provider>;
}

export function useOverlayHost(): OverlayHost {
	return useContext(OverlayHostContext);
}
