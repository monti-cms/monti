// @ts-check
import { createStrykerConfig } from "../../stryker.base.mjs";

export default createStrykerConfig("render", {
	mutate: ["src/**/*.{ts,tsx}", "!src/**/*.test.{ts,tsx}", "!src/**/__test__/**", "!src/**/types.ts"],
});
