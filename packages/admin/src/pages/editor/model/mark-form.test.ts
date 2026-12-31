import type { MarkDefinition } from "@monti-cms/core";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { markForm, markSummary } from "./mark-form.ts";

const nested = z.object({ id: z.string() });
const definitions: Record<string, MarkDefinition> = {
	toggle: { type: "highlight" },
	line: { type: "tooltip", attrs: z.object({ text: z.string().min(1) }) },
	size: { type: "size", attrs: z.object({ px: z.number() }) },
	pair: { type: "color", attrs: z.object({ color: z.string().optional(), background: z.string().optional() }) },
	nested: { type: "ref", attrs: z.object({ target: nested }) },
	mixed: { type: "mention", attrs: z.object({ target: nested, name: z.string() }) },
};
const waysOf = (hasEditor: boolean) =>
	Object.fromEntries(
		Object.entries(definitions).map(([name, definition]) => {
			const { auto, canAdd, canEdit } = markForm(definition, hasEditor ? { Editor: () => null } : {});
			return [name, [auto, canAdd, canEdit]];
		}),
	);

describe("맞춤 마크를 고치는 방법", () => {
	it("회귀: 한 줄 글 하나는 `line`, 그 밖의 칸은 `fields`이고, 자동으로 채울 수 없는 마크는 새로 걸 수 없다", () => {
		expect(waysOf(false)).toEqual({
			toggle: ["none", true, false],
			line: ["line", true, true],
			size: ["fields", true, true],
			pair: ["fields", true, true],
			nested: ["none", false, false],
			mixed: ["line", false, true],
		});
	});

	it("회귀: 전용 `Editor`가 있으면 속성이 있는 어떤 마크든 걸고 고칠 수 있고, 속성 정의가 없는 마크는 그대로 켜고 끄기만 한다", () => {
		const { toggle, ...others } = waysOf(true);
		expect(toggle).toEqual(["none", true, false]);
		expect(Object.values(others).map(([, canAdd, canEdit]) => [canAdd, canEdit])).toEqual(
			Object.keys(others).map(() => [true, true]),
		);
	});

	it("회귀: 카드는 전용 `Editor`나 고칠 칸이 있는지와 관계없이 속성 정의가 있는 마크에만 뜬다", () => {
		const cardsOf = (hasEditor: boolean) =>
			Object.values(definitions).map(
				(definition) => markForm(definition, hasEditor ? { Editor: () => null } : {}).hasCard,
			);
		expect([cardsOf(false), cardsOf(true)]).toEqual([
			[false, true, true, true, true, true],
			[false, true, true, true, true, true],
		]);
	});

	it("회귀: 카드에는 칸이 하나면 값만, 여럿이면 칸마다 이름과 값을 적고, 칸이 하나도 없으면 속성을 모두 적는다", () => {
		const summary = (name: string, attrs: Record<string, unknown>) =>
			markSummary(markForm(definitions[name] as MarkDefinition), attrs);
		expect([
			summary("line", { text: "도움말", extra: "keep" }),
			summary("pair", { color: "red", background: "yellow", extra: "keep" }),
			summary("pair", { background: "yellow" }),
			summary("nested", { target: { id: "a" } }),
		]).toEqual(["도움말", "color: red · background: yellow", "background: yellow", 'target: {"id":"a"}']);
	});
});
