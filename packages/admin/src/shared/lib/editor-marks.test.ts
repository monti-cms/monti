import { Highlighter, Pilcrow } from "lucide-react";
import { describe, expect, expectTypeOf, it } from "vitest";
import { z } from "zod";
import { type EditorMarkConfigs, type EditorMarkConfigsFor, markLook } from "./editor-marks.ts";

const marks = [{ type: "highlight" }, { type: "color" }] as const;

describe("markLook", () => {
	it("회귀: 정한 아이콘과 이름을 쓰고, 정하지 않은 것과 빈 이름은 기본 아이콘과 `type`으로 채운다", () => {
		const editorMarks: EditorMarkConfigsFor<typeof marks> = {
			highlight: { icon: Pilcrow, label: "문단 강조" },
			color: { label: " " },
		};
		expect(["highlight", "color", "tooltip"].map((type) => markLook(editorMarks, type))).toEqual([
			{ icon: Pilcrow, label: "문단 강조" },
			{ icon: Highlighter, label: "color" },
			{ icon: Highlighter, label: "tooltip" },
		]);
		expect(markLook(undefined, "color")).toEqual({ icon: Highlighter, label: "color" });
	});

	it("회귀: 객체가 물려받은 이름은 설정으로 읽지 않는다", () => {
		const inherited = Object.create({ color: { label: "물려받음" } });
		expect(markLook(inherited, "color").label).toBe("color");
		expect(markLook({}, "toString").label).toBe("toString");
	});
});

describe("EditorMarkConfigsFor", () => {
	it("회귀: `Editor`가 받을 속성을 정의에서 추론하고, 그대로 `editorMarks`에 넘길 수 있다", () => {
		const typed = [{ type: "tooltip", attrs: z.object({ text: z.string(), note: z.string().optional() }) }] as const;
		const editorMarks: EditorMarkConfigsFor<typeof typed> = {
			tooltip: {
				Editor: ({ attrs, apply }) => {
					expectTypeOf(attrs).toEqualTypeOf<{ text: string; note?: string | undefined }>();
					expectTypeOf(apply).parameter(0).toEqualTypeOf<{ text?: string; note?: string | undefined }>();
					return null;
				},
			},
		};
		const passed: EditorMarkConfigs = editorMarks;
		expect(markLook(passed, "tooltip").Editor).toBe(editorMarks.tooltip?.Editor);
	});
});
