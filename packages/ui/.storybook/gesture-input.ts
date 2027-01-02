import { defineBrowserCommand } from "@vitest/browser-playwright";
import type { CDPSession, Page } from "playwright";

type TouchPoint = { id: number; x: number; y: number };
export type GestureInput =
	| { kind: "mouseMove"; x: number; y: number }
	| { kind: "mouseDown" | "mouseUp" | "escape" }
	| { kind: "touchMode"; enabled: boolean }
	| { kind: "reducedMotion"; value: "reduce" | "no-preference" }
	| { kind: "touch"; type: "touchStart" | "touchMove" | "touchEnd" | "touchCancel"; points: TouchPoint[] };

declare module "vitest/internal/browser" {
	interface BrowserCommands {
		gestureInput(input: GestureInput): Promise<void>;
		tapTestPopup(point: TouchPoint, href: string): Promise<string>;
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
		case "reducedMotion":
			await page.emulateMedia({ reducedMotion: input.value });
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

/** 테스트 주소만 새 탭으로 눌러 열고, 실제 외부 요청은 보내지 않는다. */
export const tapTestPopup = defineBrowserCommand<[TouchPoint, string]>(async ({ page, context }, point, href) => {
	const url = new URL(href);
	const session = sessions.get(page);
	if (!session || url.protocol !== "https:" || !url.hostname.endsWith(".test")) {
		throw new Error("터치 입력 모드의 테스트 주소가 아니다");
	}
	await context.route(href, (route) => route.fulfill({ body: "test" }));
	try {
		const [popup] = await Promise.all([
			page.waitForEvent("popup", { timeout: 5_000 }),
			(async () => {
				await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] });
				await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
			})(),
		]);
		try {
			await popup.waitForURL(href, { timeout: 5_000 });
			return popup.url();
		} finally {
			await popup.close();
		}
	} finally {
		await context.unroute(href);
	}
});
