import { defineConfig } from "vitest/config";

// Stryker의 Vitest 러너는 프로젝트를 고를 수 없어, 브라우저 프로젝트가 없는 이 설정을 따로 읽는다. `vitest.config.ts`의 `unit`과 같다.
export default defineConfig({
	test: {
		name: "unit",
		environment: "node",
		include: ["src/**/*.test.ts", "tests/**/*.test.ts"],
		exclude: ["src/**/*.browser.test.*"],
		passWithNoTests: true,
		testTimeout: 15_000,
	},
});
