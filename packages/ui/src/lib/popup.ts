/** 열고 닫히는 떠 있는 판의 공통 자리. `fixed`라 앵커가 화면 밖으로 나가도 문서를 늘리지 않고, 창 끝에서 8px 떨어진다. */
export const POPUP_POSITIONER = { positionMethod: "fixed", collisionPadding: 8 } as const;

/** 메뉴 판의 폭. 사람이 지은 긴 이름이 판을 화면만큼 넓히지 못하게 320px에서 막는다. */
export const MENU_WIDTH = "min-w-48 max-w-[min(20rem,var(--available-width))]";

/** 항목이 늘어나는 판(메뉴 · 선택 목록)의 높이와 스크롤. 키보드로 끝 항목에 가도 판의 안쪽 여백(6px)이 남는다. */
export const MENU_SCROLL =
	"max-h-[min(24rem,var(--available-height))] scroll-py-1.5 overflow-y-auto overflow-x-hidden overscroll-contain";
