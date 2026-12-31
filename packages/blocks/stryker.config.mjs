// @ts-check
import { createStrykerConfig } from "../../stryker.base.mjs";

export default createStrykerConfig("blocks", {
	mutate: [
		"src/**/*.ts",
		"!src/**/*.test.ts",
		"!src/**/__test__/**",
		"!src/**/types.ts",
		"!src/react/index.ts",
		"!src/react/ui/**",
	],
	vitest: { configFile: "vitest.unit.config.ts" },
});
