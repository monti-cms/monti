/** id마다 `action`을 차례로 부른다. 실패해도 멈추지 않고, 성공한 id와 첫 실패의 오류를 함께 돌려준다. */
export async function runPerEntry(ids: readonly string[], action: (id: string) => Promise<unknown>) {
	let fail = 0;
	let firstError: unknown;
	const succeeded: string[] = [];
	for (const id of ids) {
		try {
			await action(id);
			succeeded.push(id);
		} catch (error) {
			if (fail === 0) firstError = error;
			fail += 1;
		}
	}
	return { ok: succeeded.length, fail, succeeded, firstError };
}
