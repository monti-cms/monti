import { mergeConfig } from "vitest/config";
import base from "./vitest.config.ts";

// `pnpm test:coverage`: unit · browser · storybook을 함께 돌려, 훅과 화면에서 아무 시험도 밟지 않은 분기를 찾는다. 합격선은 두지 않는다.
export default mergeConfig(base, {
	test: {
		coverage: {
			enabled: true,
			provider: "v8",
			include: ["src/**/*.{ts,tsx}"],
			exclude: ["src/**/*.test.ts", "src/**/*.stories.tsx", "src/**/story-*", "src/fixtures/**", "src/main.tsx"],
			reporter: ["text", "html", "json"],
			reportsDirectory: ".vitest/coverage",
			reportOnFailure: true,
		},
	},
});
