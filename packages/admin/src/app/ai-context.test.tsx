import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { conversationOf } from "../fixtures/conversation.ts";
import { AiDockProvider, useAiDock } from "./ai-context.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let dock: ReturnType<typeof useAiDock> | undefined;
function Probe() {
	dock = useAiDock();
	return null;
}

function mount() {
	const host = document.createElement("div");
	const root = createRoot(host);
	act(() =>
		root.render(
			<AiDockProvider script={conversationOf("default")}>
				<Probe />
			</AiDockProvider>,
		),
	);
	return root;
}

afterEach(() => {
	vi.useRealTimers();
	dock = undefined;
});

describe("AiDockProvider", () => {
	it("보낸 말은 곧바로 서고, 생각하는 동안을 지나 대본의 답이 붙는다", () => {
		vi.useFakeTimers();
		const root = mount();
		const before = dock?.turns.length ?? 0;
		act(() => dock?.send("초안 글 모아 줘"));
		expect(dock?.turns.at(-1)).toMatchObject({ from: "user", text: "초안 글 모아 줘" });
		expect(dock?.thinking).toBe(true);
		act(() => vi.runAllTimers());
		expect(dock?.thinking).toBe(false);
		expect(dock?.turns).toHaveLength(before + 2);
		expect(dock?.turns.at(-1)).toMatchObject({ from: "assistant", answer: "pending" });
		act(() => root.unmount());
	});

	it("⌘J · Ctrl+J로 여닫고, 닫았다 열어도 대화와 결정을 기다리는 수가 남는다", () => {
		const root = mount();
		const pending = dock?.pending;
		expect(pending).toBeGreaterThan(0);
		act(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "j", metaKey: true })));
		expect(dock?.open).toBe(true);
		act(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "J", ctrlKey: true })));
		expect(dock?.open).toBe(false);
		expect(dock?.pending).toBe(pending);
		for (const proposal of dock?.proposals ?? []) act(() => dock?.settle(proposal.id, "accepted"));
		expect(dock?.pending).toBe(0);
		act(() => root.unmount());
	});

	it("생각 중 추가 입력은 대기열에 쌓이고, 멈추면 대기열도 함께 비워지며 선택 승인 id를 유지한다", () => {
		vi.useFakeTimers();
		const root = mount();
		act(() => dock?.send("첫 질문"));
		expect(dock?.thinking).toBe(true);
		act(() => dock?.send("대기열 질문"));
		expect(dock?.queued).toBe("대기열 질문");
		act(() => dock?.stop());
		expect(dock?.thinking).toBe(false);
		expect(dock?.queued).toBeNull();

		act(() => dock?.send("승인 테스트"));
		act(() => vi.runAllTimers());
		const turn = dock?.turns.at(-1);
		expect(turn?.approvals?.length).toBeGreaterThan(0);
		const firstId = turn?.approvals?.[0]?.id;
		if (turn && firstId) {
			act(() => dock?.answer(turn.id, "approved", [firstId]));
			expect(dock?.turns.at(-1)?.approvedIds).toEqual([firstId]);
		}
		act(() => root.unmount());
	});
});
