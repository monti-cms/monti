// 편집·설정 화면을 떠나도 되는지를 라우터가 화면에 묻는 약속. 묻는 창은 화면의 확인 창 하나다.

/** 이동의 넓이. `leave`는 화면을 떠나고, `within`은 같은 화면 안에서 자리만 옮긴다(설정의 탭 · 컬렉션 · 필드). */
export type LeaveScope = "leave" | "within";

export interface LeaveCheck {
	/** 지금 옮기면 잃는 것이 있는가. 떠났거나 버린 세션이면 거짓. 넓이를 생략하면 `leave`다. */
	losesWork: (scope?: LeaveScope) => boolean;
	/** 잃는 것이 있으면 확인 창을 열고 고른 답을 돌려준다. `나가기`면 세션을 버린다. 창이 열려 있으면 그 창의 답을 함께 기다린다. */
	confirmLeave: (scope?: LeaveScope) => Promise<boolean>;
}

/** 화면이 자기를 등록하는 곳. 돌려준 함수로 등록을 푼다. */
export interface LeaveGuard {
	watch: (check: LeaveCheck) => () => void;
}
