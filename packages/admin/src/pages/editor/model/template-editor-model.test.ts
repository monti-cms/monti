import { describe, expect, it } from "vitest";
import type { Doc } from "../../../data/types.ts";
import {
	blankTemplateDoc,
	diffTemplateConflict,
	isTemplateDirty,
	NEW_TEMPLATE,
	templateBodyCollections,
	templateConflictKind,
} from "./template-editor-model.ts";

const DOC_A: Doc = { blocks: [{ id: "b1", type: "paragraph", content: [{ type: "text", text: "첫 단락" }] }] };
const DOC_B: Doc = { blocks: [{ id: "b1", type: "paragraph", content: [{ type: "text", text: "바뀐 단락" }] }] };

describe("템플릿 편집기 순수 계산", () => {
	it("ADM-TPL-14 템플릿 이름이나 본문이 원래와 달라졌는지 판정한다", () => {
		const base = { name: "공지 틀", content: DOC_A };
		// ADM-TPL-14.1
		expect(isTemplateDirty(base, { name: "공지 틀", content: structuredClone(DOC_A) })).toBe(false);
		// ADM-TPL-14.2
		expect([
			isTemplateDirty(base, { name: "월간 공지 틀", content: DOC_A }),
			isTemplateDirty(base, { name: "공지 틀", content: DOC_B }),
		]).toEqual([true, true]);
	});

	it("ADM-TPL-15 수정 시각 비교로 이름 중복 충돌과 다른 곳의 먼저 저장 충돌을 가른다", () => {
		const expected = "2026-12-26T00:00:00.000Z";
		// ADM-TPL-15.1
		expect(templateConflictKind(expected, { updated_at: "2026-12-26T00:00:00.000Z" })).toBe("duplicate");
		// ADM-TPL-15.2
		expect(templateConflictKind(expected, { updated_at: "2026-12-26T00:00:01.000Z" })).toBe("stale");
	});

	it("충돌 비교와 본문 컬렉션 추출이 안정적으로 동작한다", () => {
		expect(NEW_TEMPLATE).toBe("new");
		expect(blankTemplateDoc()).toEqual({ blocks: [{ id: "tpl-1", type: "paragraph", content: [] }] });
		expect(templateBodyCollections(undefined)).toEqual([]);
		expect(
			templateBodyCollections({
				locales: ["ko"],
				collections: {
					posts: { label: "글", body: true, fields: {} },
					tags: { label: "태그", body: false, fields: {} },
				},
			}),
		).toEqual(["posts"]);
		const latest = {
			id: "t1",
			collection: "posts",
			name: "다른 탭 수정본",
			content: DOC_A,
			created_at: "2026-12-25T00:00:00.000Z",
			updated_at: "2026-12-26T00:00:01.000Z",
		};
		expect(diffTemplateConflict({ name: " 내 수정본 ", content: DOC_B }, latest)).toEqual({
			nameChanged: true,
			mineName: "내 수정본",
			latestName: "다른 탭 수정본",
			bodyChanged: true,
			mineBodyLines: ["바뀐 단락"],
			latestBodyLines: ["첫 단락"],
		});
		expect(diffTemplateConflict({ name: " 다른 탭 수정본 ", content: DOC_A }, latest)).toMatchObject({
			nameChanged: false,
			bodyChanged: false,
		});
	});
});
