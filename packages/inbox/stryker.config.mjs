// @ts-check
import { createStrykerConfig } from "../../stryker.base.mjs";

export default createStrykerConfig("inbox", {
	mutate: ["src/**/*.ts", "!src/**/*.test.ts", "!src/**/__test__/**", "!src/**/types.ts"],
});
