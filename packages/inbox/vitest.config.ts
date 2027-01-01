import tailwindcss from "@tailwindcss/vite";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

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
						headless: true,
						provider: playwright(),
						instances: [{ browser: "chromium" }],
						screenshotFailures: true,
					},
				},
			},
		],
	},
});
