import path from "node:path";
import { fileURLToPath } from "node:url";
import { storybookTest } from "@storybook/addon-vitest/vitest-plugin";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";
import { gestureInput } from "../ui/.storybook/gesture-input.ts";

const dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
	test: {
		projects: [
			{
				test: {
					name: "unit",
					environment: "node",
					include: ["src/**/*.test.ts"],
					exclude: ["src/**/*.browser.test.ts"],
				},
			},
			{
				test: {
					name: "browser",
					include: ["src/**/*.browser.test.ts"],
					browser: {
						enabled: true,
						headless: true,
						// 여닫는 애니메이션 도중에 재거나 눌러 흔들리지 않게 움직임 줄이기를 켠다.
						provider: playwright({ contextOptions: { reducedMotion: "reduce" } }),
						instances: [{ browser: "chromium" }],
					},
				},
			},
			{
				extends: true,
				plugins: [
					storybookTest({
						configDir: path.join(dirname, ".storybook"),
						storybookUrl: "http://localhost:6008",
					}),
				],
				test: {
					name: "storybook",
					// Storybook 플러그인은 이 값을 주지 않으면 파일 쓰기를 끈다. 그러면 실패 스크린샷이 저장되지 않는다.
					// 시험 서버는 localhost에서만 열리므로 Vitest 기본값으로 되돌린다(실행 권한 allowExec는 꺼 둔 채로).
					api: { allowWrite: true },
					browser: {
						enabled: true,
						commands: { gestureInput },
						headless: true,
						// 여닫는 애니메이션 도중에 재거나 눌러 흔들리지 않게 움직임 줄이기를 켠다.
						provider: playwright({ contextOptions: { reducedMotion: "reduce" } }),
						instances: [{ browser: "chromium" }],
						// Storybook 플러그인은 이 값이 비어 있으면 false로 바꾼다. 실패한 스토리의 스크린샷은
						// `.vitest/attachments/failure-screenshots/`에 남고, CI가 실패 때 산출물로 올린다.
						screenshotFailures: true,
					},
				},
			},
		],
	},
});
