import { createContext, type ReactNode, useContext } from "react";

// 부품 모음 시트 전용 장치. 시트 안의 떠 있는 판(메뉴 · 선택 목록 · 툴팁 · 팝오버 · 대화상자)을 눌러 열지 않아도
// 열린 채로, 시트가 준 상자 안에 그리게 한다. 앱 화면에서는 쓰지 않으며 index.ts로 내보내지 않는다.

interface SheetOverlayValue {
	/** 떠 있는 판을 붙일 상자. 상자는 `contain-paint`로 고정 위치(fixed)의 기준이 된다. */
	container: HTMLElement | null;
}

const SheetOverlayContext = createContext<SheetOverlayValue | null>(null);

export function SheetOverlay({ container, children }: SheetOverlayValue & { children: ReactNode }) {
	return <SheetOverlayContext.Provider value={{ container }}>{children}</SheetOverlayContext.Provider>;
}

/** 시트 안이면 `{ open: true, container }`, 앱에서는 `null`. 떠 있는 판의 뿌리와 Portal이 읽는다. */
export function useSheetOverlay(): { open: true; container: HTMLElement | null } | null {
	const value = useContext(SheetOverlayContext);
	return value ? { open: true, container: value.container } : null;
}
