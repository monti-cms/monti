import { defineBrowserCommand } from "@vitest/browser-playwright";
import type { CDPSession, Page } from "playwright";

type TouchPoint = { id: number; x: number; y: number };
type GestureInput =
	| { kind: "mouseMove"; x: number; y: number }
	| { kind: "mouseDown" | "mouseUp" | "escape" }
	| { kind: "touchMode"; enabled: boolean }
	| { kind: "touch"; type: "touchStart" | "touchMove" | "touchEnd" | "touchCancel"; points: TouchPoint[] };

declare module "vitest/internal/browser" {
	interface BrowserCommands {
		gestureInput(input: GestureInput): Promise<void>;
	}
}

const sessions = new WeakMap<Page, CDPSession>();

/** 실제 입력만 전달하는 테스트 전용 명령. 브라우저 임의 실행 권한은 열지 않는다. */
export const gestureInput = defineBrowserCommand<[GestureInput]>(async ({ page, context }, input) => {
	switch (input.kind) {
		case "mouseMove":
			await page.mouse.move(input.x, input.y);
			return;
		case "mouseDown":
			await page.mouse.down();
			return;
		case "mouseUp":
			await page.mouse.up();
			return;
		case "escape":
			await page.keyboard.press("Escape");
			return;
		case "touchMode": {
			if (input.enabled) {
				const session = await context.newCDPSession(page);
				await session.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 2 });
				sessions.set(page, session);
			} else {
				const session = sessions.get(page);
				if (session) {
					await session.send("Emulation.setTouchEmulationEnabled", { enabled: false });
					await session.detach();
					sessions.delete(page);
				}
			}
			return;
		}
		case "touch": {
			const session = sessions.get(page);
			if (!session || !["touchStart", "touchMove", "touchEnd", "touchCancel"].includes(input.type)) {
				throw new Error("터치 입력 모드가 아니다");
			}
			await session.send("Input.dispatchTouchEvent", { type: input.type, touchPoints: input.points });
			return;
		}
		default:
			throw new Error("지원하지 않는 입력이다");
	}
});
