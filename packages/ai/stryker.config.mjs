// @ts-check
import { createStrykerConfig } from "../../stryker.base.mjs";

export default createStrykerConfig("ai", {
	mutate: [
		"src/**/*.ts",
		"!src/**/*.test.ts",
		"!src/**/__test__/**",
		"!src/**/types.ts",
		"!src/admin/index.ts",
		"!src/admin/messages.ts",
		"!src/admin/store/**",
		"!src/admin/ui/**",
	],
	vitest: { configFile: "vitest.unit.config.ts" },
});
