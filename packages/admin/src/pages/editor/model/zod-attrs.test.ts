import { describe, expect, it, vi } from "vitest";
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
			only(z.object({}).merge(z.object({}).catchall(id)), { extra: 1 }),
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

	it("회귀: `.catch()`와 `z.lazy()`에 붙은 `.refine()`도 검사한다", () => {
		const allowed = (value: string) => value !== "금지";
		const word = z.string().min(2, "두 글자부터");
		for (const value of [word.catch("기본").refine(allowed), z.lazy(() => word.catch("기본")).refine(allowed)]) {
			const definition = { type: "word", attrs: z.object({ value }) };
			const read = (stored: unknown) => validAttrs(definition, { value: stored });
			expect([read("금지"), read("한"), read("허용")]).toEqual([{}, {}, { value: "허용" }]);
		}
	});

	it("회귀: 저장된 값이 있으면 `.default()`와 `.prefault()`의 콜백을 부르지 않는다", () => {
		const fallback = vi.fn((): never => {
			throw new Error("부르지 않아야 한다");
		});
		const inner = z.object({ a: z.string().default(fallback), b: z.string().prefault(fallback), c: z.string() });
		for (const attrs of [inner, inner.default(fallback), inner.prefault(fallback)]) {
			const read = (c: unknown) => validAttrs({ type: "filled", attrs }, { a: "가", b: "나", c });
			expect([read("다"), read(1)]).toEqual([
				{ a: "가", b: "나", c: "다" },
				{ a: "가", b: "나" },
			]);
		}
		expect(fallback).not.toHaveBeenCalled();
	});

	it("회귀: 정의 전체를 `z.lazy()`로 감싸도 맞는 속성은 남긴다", () => {
		const inner = z.object({ value: z.string().catch("기본"), name: z.string() });
		for (const attrs of [z.lazy(() => inner), z.lazy(() => z.lazy(() => inner).optional()).readonly()]) {
			expect(validAttrs({ type: "lazy", attrs }, { value: 1, name: "몬티" })).toEqual({ name: "몬티" });
		}
	});

	it("회귀: 부를 때마다 다른 스키마를 주는 `z.lazy()`도 처음 받은 스키마 하나로 전체와 속성마다를 검사한다", () => {
		const first = z.object({ value: z.string(), name: z.string() });
		const getter = vi.fn((): z.ZodType => z.object({ value: z.string(), name: z.number() }));
		getter.mockReturnValueOnce(first);
		const definition = { type: "lazy", attrs: z.lazy(getter) };
		const read = () => validAttrs(definition, { value: 1, name: "몬티" });
		expect([read(), read()]).toEqual([{ name: "몬티" }, { name: "몬티" }]);
		expect(getter).toHaveBeenCalledOnce();
	});

	it("회귀: 속성 정의가 없으면 받은 그대로다", () => {
		expect(validAttrs({ type: "highlight" }, { extra: "keep" })).toEqual({ extra: "keep" });
	});
});
