import { describe, expect, it, vi } from "vitest";
import { createPreviewTabs } from "./preview-tabs.ts";

const fakeTab = () => ({ close: vi.fn() }) as unknown as Window;

describe("createPreviewTabs", () => {
	it("회귀: 저장이나 여는 함수가 오류를 던지면 탭을 닫고 오류를 그대로 알린다", async () => {
		const tabs = createPreviewTabs();
		const [unsaved, unopened] = [fakeTab(), fakeTab()];
		const boom = new Error("boom");
		const open = vi.fn(() => {
			throw boom;
		});
		await expect(tabs.show(unsaved, () => Promise.reject(boom), open)).rejects.toBe(boom);
		expect([open.mock.calls, vi.mocked(unsaved.close).mock.calls.length]).toEqual([[], 1]);
		await expect(tabs.show(unopened, async () => "글", open)).rejects.toBe(boom);
		expect(unopened.close).toHaveBeenCalledTimes(1);
	});

	it("회귀: 기다리는 탭은 closeAll에서 바로 닫히고, 뒤늦은 저장에는 열리지 않으며, 이미 넘긴 탭은 닫지 않는다", async () => {
		const tabs = createPreviewTabs();
		const [shown, waiting] = [fakeTab(), fakeTab()];
		const open = vi.fn();
		await tabs.show(shown, async () => "앞 글", open);
		let save = (_entry: string) => {};
		const late = tabs.show(waiting, () => new Promise<string>((resolve) => (save = resolve)), open);
		tabs.closeAll();
		const closedAtOnce = vi.mocked(waiting.close).mock.calls.length;
		save("늦은 글");
		await late;
		expect([closedAtOnce, vi.mocked(waiting.close).mock.calls.length, open.mock.calls]).toEqual([1, 1, [["앞 글"]]]);
		expect(shown.close).not.toHaveBeenCalled();
	});
});
