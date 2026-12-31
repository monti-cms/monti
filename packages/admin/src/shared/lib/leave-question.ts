/** 나가도 되는지 묻는 창 하나. 열려 있는 동안 물은 곳들은 모두 그 창의 답을 함께 받는다. */
export interface LeaveQuestion {
	/** 창을 열고 답을 기다린다. 이미 열려 있으면 그 답을 함께 기다린다. */
	ask: () => Promise<boolean>;
	/** 창을 닫고 기다리던 모두에게 답한다. 기다리는 곳이 없으면 아무것도 하지 않는다. */
	answer: (leave: boolean) => void;
}

/** `show`로 창을 여닫는 물음을 만든다. */
export function createLeaveQuestion(show: (open: boolean) => void): LeaveQuestion {
	let waiting: { promise: Promise<boolean>; resolve: (leave: boolean) => void } | null = null;
	return {
		ask: () => {
			if (waiting === null) {
				let resolve: (leave: boolean) => void = () => undefined;
				const promise = new Promise<boolean>((done) => {
					resolve = done;
				});
				waiting = { promise, resolve };
				show(true);
			}
			return waiting.promise;
		},
		answer: (leave) => {
			if (waiting === null) return;
			const { resolve } = waiting;
			waiting = null;
			show(false);
			resolve(leave);
		},
	};
}
