/** 사이트가 준 함수를 부른다. 오류를 던지거나 거절된 Promise를 돌려줘도 부른 화면은 그대로다. */
export function runIsolated(run: () => unknown): void {
	try {
		Promise.resolve(run()).catch(() => {});
	} catch {
		// 사이트의 코드가 낸 오류다. 편집기가 멈추지 않게 여기서 그친다.
	}
}
