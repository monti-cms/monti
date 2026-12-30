import { describe, expect, it } from "vitest";
import { z } from "zod";
import { validAttrs } from "./zod-attrs.ts";

const mention = {
	type: "mention",
	attrs: z
		.object({ target: z.object({ id: z.string() }), name: z.string(), tone: z.enum(["a", "b"]).optional() })
		.refine(({ name }) => name !== "금지"),
};

describe("정의에 맞는 속성만 고르기", () => {
	it("회귀: 정의에 맞으면 스키마에 없는 속성까지 받은 그대로이고, 맞지 않으면 맞는 속성만 남긴다", () => {
		const target = { id: "a" };
		const fine = { target, name: "몬티", extra: "keep" };
		expect(validAttrs(mention, fine)).toBe(fine);
		expect([
			validAttrs(mention, { target: {}, name: "몬티", tone: "b" }),
			validAttrs(mention, { target, tone: "없는 값" }),
			validAttrs(mention, { target, name: "금지" }),
			validAttrs({ type: "union", attrs: z.union([mention.attrs, z.object({ url: z.string() })]) }, { target: {} }),
		]).toEqual([{ name: "몬티", tone: "b" }, { target }, { target, name: "금지" }, {}]);
	});

	it("회귀: 속성 정의가 없으면 받은 그대로다", () => {
		expect(validAttrs({ type: "highlight" }, { extra: "keep" })).toEqual({ extra: "keep" });
	});
});
