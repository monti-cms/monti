// @ts-check
import { createStrykerConfig } from "../../stryker.base.mjs";

export default createStrykerConfig("blocks", {
	mutate: [
		"src/**/*.ts",
		"!src/**/*.test.ts",
		"!src/**/__test__/**",
		"!src/**/types.ts",
		"!src/chart/index.ts",
		"!src/code/index.ts",
		"!src/react/index.ts",
		"!src/react/ui/**",
		"!src/admin/**",
	],
	vitest: { configFile: "vitest.unit.config.ts" },
});
