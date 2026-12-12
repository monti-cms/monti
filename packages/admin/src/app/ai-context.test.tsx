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

	it("⌘J · Ctrl+J로 여닫고, 닫았다 열어도 대화와 승인 대기 수가 남는다", () => {
		const root = mount();
		const pending = dock?.pending;
		expect(pending).toBeGreaterThan(0);
		act(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "j", metaKey: true })));
		expect(dock?.open).toBe(true);
		act(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "J", ctrlKey: true })));
		expect(dock?.open).toBe(false);
		expect(dock?.pending).toBe(pending);
		const id = dock?.turns.find((turn) => turn.answer === "pending")?.id ?? "";
		act(() => dock?.answer(id, "approved"));
		expect(dock?.pending).toBe(0);
		act(() => root.unmount());
	});
});
