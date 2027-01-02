import tailwindcss from "@tailwindcss/vite";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";
import { gestureInput, tapTestPopup } from "../ui/.storybook/gesture-input.ts";

export default defineConfig({
	test: {
		projects: [
			{
				test: {
					name: "unit",
					environment: "node",
					include: ["src/**/*.test.ts", "tests/**/*.test.ts"],
					exclude: ["src/**/*.browser.test.*"],
					passWithNoTests: true,
					testTimeout: 15_000,
				},
			},
			{
				plugins: [tailwindcss()],
				test: {
					name: "browser",
					include: ["src/**/*.browser.test.{ts,tsx}"],
					passWithNoTests: true,
					browser: {
						enabled: true,
						commands: { gestureInput, tapTestPopup },
						headless: true,
						// 여닫는 애니메이션 도중에 재거나 눌러 흔들리지 않게 움직임 줄이기를 켠다.
						provider: playwright({ contextOptions: { reducedMotion: "reduce" } }),
						instances: [{ browser: "chromium" }],
						screenshotFailures: true,
					},
				},
			},
		],
	},
});
