// 편집기를 떠나도 되는지를 라우터가 편집기에 묻는 약속. 묻는 창은 편집기의 창 하나다.

export interface LeaveCheck {
	/** 지금 나가면 잃는 것이 있는가. 떠났거나 버린 세션이면 거짓. */
	losesWork: () => boolean;
	/** 잃는 것이 있으면 편집기의 확인 창을 열고 고른 답을 돌려준다. `나가기`면 세션을 버린다. 창이 열려 있으면 그 창의 답을 함께 기다린다. */
	confirmLeave: () => Promise<boolean>;
}

/** 편집기가 자기를 등록하는 곳. 돌려준 함수로 등록을 푼다. */
export interface LeaveGuard {
	watch: (check: LeaveCheck) => () => void;
}
