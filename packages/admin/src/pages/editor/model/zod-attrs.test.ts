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

	it("회귀: `.catch()`가 가린 깨진 값은 다른 속성이 맞든 맞지 않든 빠지고, `.catch()`가 있어도 맞는 값은 그대로다", () => {
		const target = z.object({ id: z.string() }).catch({ id: "fallback" });
		const caught = { type: "mention", attrs: z.object({ target, name: z.string() }) };
		const read = ({ target }: { target?: { id: string } }) => (target ? target.id.trim() : "없음");
		const [whole, byKey, fine] = [
			validAttrs(caught, { target: {}, name: "몬티" }),
			validAttrs(caught, { target: {}, name: 1 }),
			validAttrs(caught, { target: { id: "a" }, name: "몬티", extra: "keep" }),
		];
		expect([whole, byKey, fine]).toEqual([{ name: "몬티" }, {}, { target: { id: "a" }, name: "몬티", extra: "keep" }]);
		expect([whole, byKey, fine].map(read)).toEqual(["없음", "없음", "a"]);
	});

	it("회귀: 안쪽 깊이, 정의 전체, 스스로를 담는 정의의 `.catch()`도 깨진 값을 가리지 않는다", () => {
		const id = z.string().catch("fallback");
		const tree = z.object({
			id,
			get children() {
				return z.array(tree).optional();
			},
		});
		const lazy: z.ZodType = z.lazy(() => z.object({ id, next: lazy.optional() }));
		const only = (attrs: z.ZodType, value: unknown) =>
			validAttrs({ type: "deep", attrs: z.object({ value: attrs }) }, { value });
		const broken = [
			only(z.array(z.object({ id })).optional(), [{ id: 1 }]),
			only(z.union([z.string(), z.object({ id })]), { id: 1 }),
			only(z.record(z.string(), id), { a: 1 }),
			only(tree, { id: "a", children: [{ id: 1 }] }),
			only(lazy, { id: "a", next: { id: 1 } }),
			validAttrs({ type: "whole", attrs: z.object({ value: z.string() }).catch({ value: "" }) }, { value: 1 }),
		];
		expect(broken).toEqual(broken.map(() => ({})));
		const nested = { id: "a", children: [{ id: "b" }] };
		expect(only(tree, nested)).toEqual({ value: nested });
	});

	it("회귀: `Editor`가 받을 타입은 저장하는 값의 타입이므로 `.transform()`이나 `.default()`를 거친 값으로 바꾸지 않는다", () => {
		const attrs = z.object({ size: z.string().transform(Number), tone: z.string().default("a"), name: z.string() });
		const type = "size";
		expect([validAttrs({ type, attrs }, { size: "3", name: "b" }), validAttrs({ type, attrs }, { size: "3" })]).toEqual(
			[{ size: "3", name: "b" }, { size: "3" }],
		);
	});

	it("회귀: 속성 정의가 없으면 받은 그대로다", () => {
		expect(validAttrs({ type: "highlight" }, { extra: "keep" })).toEqual({ extra: "keep" });
	});
});
