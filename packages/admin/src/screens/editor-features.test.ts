import type { Block } from "@monti-cms/core";
import { describe, expect, it } from "vitest";
import {
	mediaUsesOf,
	mutateBlockListInTree,
	titleFieldKey,
	updateBlockInTree,
	validateEntryForPublish,
} from "../app/demo.tsx";
import { fixturesOf } from "../fixtures/scenarios.ts";
import { activeMarksInRange, blockKindOf, toggleInlineMark, withBlockKind } from "./editor-toolbar.tsx";
import { BLOCK_TOOL_IDS, countDocChars, createBlock, FORMAT_TOOL_IDS, resolveTools } from "./editor-tools.ts";
import { blankTranslation, initialTranslation, translationSummary } from "./editor-translation.tsx";

describe("에디터 서식 · 블록 도구", () => {
	it("선택 구간에 마크를 켜고 끄며 이웃한 같은 서식 조각을 합친다", () => {
		const base = [{ type: "text" as const, text: "강을 따라 4km 이어집니다." }];
		const bolded = toggleInlineMark(base, 6, 9, { type: "bold" });
		expect(bolded).toEqual([
			{ type: "text", text: "강을 따라 " },
			{ type: "text", text: "4km", marks: [{ type: "bold" }] },
			{ type: "text", text: " 이어집니다." },
		]);
		expect(activeMarksInRange(bolded, 6, 9).types.has("bold")).toBe(true);

		const unbolded = toggleInlineMark(bolded, 6, 9, { type: "bold" });
		expect(unbolded).toEqual([{ type: "text", text: "강을 따라 4km 이어집니다." }]);
	});

	it("링크 마크를 달고 href를 읽어 온 뒤 풀 수 있다", () => {
		const base = [{ type: "text" as const, text: "Monti 문서" }];
		const linked = toggleInlineMark(base, 0, 5, { type: "link", href: "https://monti.dev" }, "set");
		const active = activeMarksInRange(linked, 0, 5);
		expect(active.types.has("link")).toBe(true);
		expect(active.href).toBe("https://monti.dev");

		const removed = toggleInlineMark(linked, 0, 5, { type: "link" }, "remove");
		expect(activeMarksInRange(removed, 0, 5).types.has("link")).toBe(false);
	});

	it("문단과 제목 단계 사이를 오간다", () => {
		const p: Block = { id: "b1", type: "paragraph", content: [{ type: "text", text: "제목" }] };
		const h2 = withBlockKind(p, "h2");
		expect(blockKindOf(h2)).toBe("h2");
		expect(h2.attrs?.level).toBe(2);
		const back = withBlockKind(h2, "paragraph");
		expect(blockKindOf(back)).toBe("paragraph");
		expect(back.attrs).toBeUndefined();
	});

	it("저장된 도구 순서와 숨김 설정을 기본 목록에 맞춰 정리한다", () => {
		const format = resolveTools(FORMAT_TOOL_IDS, { order: ["ai", "bold"], hidden: ["underline"] });
		expect(format.ordered.slice(0, 2)).toEqual(["ai", "bold"]);
		expect(format.visible).not.toContain("underline");
		expect(format.visible).toContain("italic");

		const slash = resolveTools(BLOCK_TOOL_IDS, { order: ["codeBlock"], hidden: ["divider"] });
		expect(slash.ordered[0]).toBe("codeBlock");
		expect(slash.visible).not.toContain("divider");
	});

	it("블록 생성과 문서 글자 수 세기가 중첩 블록까지 계산한다", () => {
		const list = createBlock("bulletList", "항목 하나");
		const p = createBlock("paragraph", "본문");
		expect(list.type).toBe("bulletList");
		expect(countDocChars([list, p])).toBe("항목 하나".length + "본문".length);
	});

	it("원문이 바뀐 글의 번역본은 변경(changed)과 전/후 비교를 갖고, 새 번역은 흐린 블록을 할 일로 센다", () => {
		const fixtures = fixturesOf("default");
		const changed = fixtures.entries.find((entry) => entry.locales[entry.source_locale] === "changed" && entry.body);
		expect(changed).toBeDefined();
		if (!changed) return;
		const tr = initialTranslation(changed, "en");
		const trSummary = translationSummary(tr);
		expect(trSummary.changedCount).toBeGreaterThan(0);
		expect(Object.values(tr.blocks).some((meta) => meta.state === "changed" && Boolean(meta.beforeText))).toBe(true);

		const blank = blankTranslation(changed);
		const blankSummary = translationSummary(blank);
		expect(blank.titleUntranslated).toBe(true);
		expect(blankSummary.undecidedCount).toBeGreaterThan(0);
	});

	it("컬렉션별 제목 필드 키(title vs name)와 중첩 블록 트리 갱신이 정확히 동작한다", () => {
		const fixtures = fixturesOf("default");
		expect(titleFieldKey(fixtures, "posts")).toBe("title");
		expect(titleFieldKey(fixtures, "tags")).toBe("name");
		expect(titleFieldKey(fixtures, "people")).toBe("name");

		const nested: Block[] = [
			{
				id: "list-1",
				type: "bulletList",
				children: [{ id: "li-1", type: "listItem", content: [{ type: "text", text: "이전" }] }],
			},
		];
		const updated = updateBlockInTree(nested, "li-1", (block) => ({
			...block,
			content: [{ type: "text", text: "이후" }],
		}));
		expect(updated[0]?.children?.[0]?.content?.[0]).toEqual({ type: "text", text: "이후" });

		const split = mutateBlockListInTree(nested, "li-1", (list, idx) => [
			...list.slice(0, idx + 1),
			{ id: "li-2", type: "listItem", content: [{ type: "text", text: "새 항목" }] },
			...list.slice(idx + 1),
		]);
		expect(split.changed).toBe(true);
		expect(split.blocks[0]?.children?.length).toBe(2);

		const bodyMedia = fixtures.media.find((file) => file.filename === "screenshot-editor.png");
		if (bodyMedia) expect(mediaUsesOf(fixtures, bodyMedia.id).length).toBeGreaterThan(0);

		const firstPost = fixtures.entries.find((e) => e.collection === "posts");
		if (firstPost) {
			expect(validateEntryForPublish(fixtures, { ...firstPost, fields: { ...firstPost.fields, title: "" } })).toBe(
				"title",
			);
		}
	});
});
