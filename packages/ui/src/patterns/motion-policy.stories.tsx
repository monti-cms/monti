import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, screen, waitFor } from "storybook/test";
import { renderedInput, sendGesture } from "../../.storybook/gesture-client.ts";
import { Button, Menu, MenuItem, Popover } from "../foundation.ts";
import { ChatItem, ChatMessage, ChatThread } from "./chat-thread.tsx";
import { FloatingDock } from "./page-shell.tsx";
import { ToolApprovalCard } from "./tool-approval-card.tsx";
import {
	Trace,
	TraceCollapsible,
	TraceCollapsibleContent,
	TraceCollapsibleTrigger,
	TraceLine,
	TraceTitle,
} from "./trace.tsx";

const meta = { title: "Patterns/MotionPolicy" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

function MovingParts() {
	const [offset, setOffset] = useState(false);
	return (
		<div className="grid w-180 grid-cols-2 gap-4">
			<div data-motion-part="dock" className="relative h-80">
				<Button onClick={() => setOffset((value) => !value)}>도크 위치</Button>
				<FloatingDock offsetFloatingBar={offset}>
					<div className="w-40 rounded-block bg-block p-3">도크</div>
				</FloatingDock>
			</div>
			<div className="flex flex-col gap-3">
				<div data-motion-part="trace">
					<Trace summary="작업 묶음" defaultOpen>
						<TraceLine>
							<TraceTitle>작업 상세</TraceTitle>
						</TraceLine>
					</Trace>
				</div>
				<div data-motion-part="detail">
					<TraceCollapsible defaultOpen>
						<TraceCollapsibleTrigger>
							<TraceLine>
								<TraceTitle>도구 줄</TraceTitle>
							</TraceLine>
						</TraceCollapsibleTrigger>
						<TraceCollapsibleContent>도구 상세</TraceCollapsibleContent>
					</TraceCollapsible>
				</div>
				<div data-motion-part="approval">
					<ToolApprovalCard title="승인 결과" target="대상" status="approved">
						승인한 내용
					</ToolApprovalCard>
				</div>
			</div>
			<div data-motion-part="chat" className="col-span-2 h-64">
				<ChatThread>
					{Array.from({ length: 20 }, (_, index) => `지난 대화 ${index + 1}`).map((message) => (
						<ChatItem key={message} messageId={message}>
							<ChatMessage from="assistant">{message}</ChatMessage>
						</ChatItem>
					))}
				</ChatThread>
			</div>
		</div>
	);
}

/** 실제 상태 변화로 발생한 공간 이동·크기·펼침 트랜지션을 관찰한다. 색 피드백이나 무관한 애니메이션은 대상이 아니다. */
const spatial = new Set(["bottom", "height", "translate", "scale", "rotate", "transform", "opacity"]);

export const ReducedMotion: Story = {
	name: "동작 줄이기는 도크·펼침·스크롤 단추의 실제 트랜지션을 끈다",
	render: () => <MovingParts />,
	play: async ({ canvas, canvasElement, userEvent }) => {
		if (import.meta.env.MODE !== "test") return;
		const { userEvent: nativeInput } = await import("vitest/browser");
		const parts = [...canvasElement.querySelectorAll<HTMLElement>("[data-motion-part]")];
		const events = new Set<string>();
		const record = (event: TransitionEvent) => {
			const part = (event.target as HTMLElement).closest<HTMLElement>("[data-motion-part]")?.dataset.motionPart;
			if (part && spatial.has(event.propertyName)) events.add(part);
		};
		canvasElement.addEventListener("transitionrun", record);
		const viewport = canvasElement.querySelector<HTMLElement>('[data-slot="message-scroller-viewport"]') as HTMLElement;
		const scrollButton = canvasElement.querySelector<HTMLElement>(
			'[data-slot="message-scroller-button"]',
		) as HTMLElement;
		const dock = canvasElement.querySelector<HTMLElement>('[data-slot="workspace-floating"]') as HTMLElement;
		const toggles = ["작업 묶음", "도구 줄", /승인 결과/].map((name) => canvas.getByRole("button", { name }));
		try {
			for (const preference of ["no-preference", "reduce"] as const) {
				await sendGesture({ kind: "reducedMotion", value: preference });
				await renderedInput();
				expect(matchMedia("(prefers-reduced-motion: reduce)").matches).toBe(preference === "reduce");
				await waitFor(() => expect(viewport.scrollHeight).toBeGreaterThan(viewport.clientHeight));
				events.clear();
				await userEvent.click(canvas.getByRole("button", { name: "도크 위치" }));
				for (const toggle of toggles) await userEvent.click(toggle);
				// 실제 스크롤 의사를 전달해야 MessageScroller가 자동 따라가기 상태를 풀고 버튼을 드러낸다.
				viewport.focus({ preventScroll: true });
				await nativeInput.keyboard(preference === "reduce" ? "{End}" : "{Home}");
				await waitFor(() =>
					expect(scrollButton.getAttribute("data-active")).toBe(preference === "reduce" ? "false" : "true"),
				);
				await renderedInput();
				const reduced = preference === "reduce";
				expect(dock.hasAttribute("data-offset-floating-bar")).toBe(!reduced);
				expect(toggles.map((toggle) => toggle.getAttribute("aria-expanded"))).toEqual(
					reduced ? ["true", "true", "false"] : ["false", "false", "true"],
				);
				if (reduced) {
					expect([...events]).toEqual([]);
					expect(
						parts
							.flatMap((part) => part.getAnimations({ subtree: true }))
							.filter((animation) => animation instanceof CSSTransition && spatial.has(animation.transitionProperty)),
					).toEqual([]);
				} else {
					await waitFor(() => expect([...events].sort()).toEqual(["approval", "chat", "detail", "dock", "trace"]));
				}
			}
		} finally {
			canvasElement.removeEventListener("transitionrun", record);
			await sendGesture({ kind: "reducedMotion", value: "reduce" });
		}
	},
};

export const PopupMotion: Story = {
	name: "앵커 팝업은 일반 모드에서만 모션을 실행한다",
	render: () => (
		<div className="flex gap-4">
			<Menu trigger={<Button>메뉴 열기</Button>}>
				<MenuItem>복제</MenuItem>
			</Menu>
			<Popover title="주소" trigger={<Button>팝오버 열기</Button>}>
				주소 입력
			</Popover>
		</div>
	),
	play: async ({ canvas, userEvent }) => {
		if (import.meta.env.MODE !== "test") return;
		try {
			for (const preference of ["no-preference", "reduce"] as const) {
				await sendGesture({ kind: "reducedMotion", value: preference });
				await renderedInput();
				for (const label of ["메뉴 열기", "팝오버 열기"]) {
					await userEvent.click(canvas.getByRole("button", { name: label }));
					const popup =
						label === "메뉴 열기"
							? await screen.findByRole("menu")
							: await screen.findByRole("dialog", { name: "주소" });
					const style = getComputedStyle(popup);
					expect({ name: style.animationName, duration: style.animationDuration }).toEqual(
						preference === "reduce" ? { name: "none", duration: "0s" } : { name: "enter", duration: "0.1s" },
					);
					await userEvent.keyboard("{Escape}");
					await waitFor(() => expect(popup.hasAttribute("data-open")).toBe(false));
				}
			}
		} finally {
			await sendGesture({ kind: "reducedMotion", value: "reduce" });
		}
	},
};
