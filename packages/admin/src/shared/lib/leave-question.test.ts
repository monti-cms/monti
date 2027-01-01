import { describe, expect, it, vi } from "vitest";
import { createLeaveQuestion } from "./leave-question.ts";

describe("createLeaveQuestion", () => {
	it("열린 확인 창을 공유해 대기 중인 모든 호출에 같은 답을 돌려주고 닫은 뒤 다시 열 수 있다", async () => {
		const shown: boolean[] = [];
		const question = createLeaveQuestion((open) => shown.push(open));

		// 대기 중인 물음이 없으면 답을 무시한다.
		question.answer(true);
		expect(shown).toEqual([]);

		const first = question.ask();
		const second = question.ask();
		expect(shown).toEqual([true]);

		question.answer(false);
		expect(await Promise.all([first, second])).toEqual([false, false]);
		expect(shown).toEqual([true, false]);

		const third = question.ask();
		question.answer(true);
		expect(await third).toBe(true);
		expect(shown).toEqual([true, false, true, false]);
	});

	it("같은 답을 두 번 보내도 닫기 콜백은 한 번만 호출된다", async () => {
		const show = vi.fn();
		const question = createLeaveQuestion(show);
		const pending = question.ask();
		question.answer(true);
		question.answer(false);
		expect(await pending).toBe(true);
		expect(show.mock.calls).toEqual([[true], [false]]);
	});
});
