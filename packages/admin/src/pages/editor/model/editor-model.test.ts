import { describe, expect, it } from "vitest";
import type { Collection, Doc } from "../../../data/types.ts";
import { changeConditionalOption } from "../../../entities/field/model/field-value.ts";
import { isSafeUrl } from "../../../shared/lib/safe-url.ts";
import { docToTiptap, tiptapToDoc } from "./doc-adapter.ts";
import { diffConflict, type EditorDraft, isDraftDirty, isSafeHref, validateForPublish } from "./editor-model.ts";
import { slugFromTitle } from "./slug.ts";
import type { TiptapDoc } from "./tiptap-json.ts";

describe("pages/editor 순수 모델", () => {
	it("ADM-EDT-31 Monti Doc과 TipTap JSON을 왕복 변환해도 지원 블록, 마크, 기존 블록 id가 유지된다", () => {
		const source: Doc = {
			blocks: [
				{ id: "h-1", type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "머리말" }] },
				{
					id: "p-1",
					type: "paragraph",
					content: [
						{ type: "text", text: "굵게", marks: [{ type: "bold" }] },
						{ type: "text", text: "기울임", marks: [{ type: "italic" }] },
						{ type: "text", text: "밑줄", marks: [{ type: "underline" }] },
						{ type: "text", text: "취소선", marks: [{ type: "strike" }] },
						{ type: "text", text: "코드", marks: [{ type: "code" }] },
						{ type: "text", text: "링크", marks: [{ type: "link", href: "https://example.dev" }] },
					],
				},
				{
					id: "ul-1",
					type: "bulletList",
					children: [
						{
							id: "li-1",
							type: "listItem",
							children: [{ id: "lip-1", type: "paragraph", content: [{ type: "text", text: "항목" }] }],
						},
					],
				},
				{
					id: "ol-1",
					type: "orderedList",
					attrs: { start: 3 },
					children: [
						{
							id: "oli-1",
							type: "listItem",
							children: [{ id: "olip-1", type: "paragraph", content: [{ type: "text", text: "하나" }] }],
						},
					],
				},
				{
					id: "q-1",
					type: "quote",
					children: [{ id: "qp-1", type: "paragraph", content: [{ type: "text", text: "인용" }] }],
				},
				{ id: "cb-1", type: "codeBlock", attrs: { language: "ts" }, content: [{ type: "text", text: "const x = 1;" }] },
				{ id: "hr-1", type: "divider" },
			],
		};
		const tiptap = docToTiptap(source);
		const withAdded: TiptapDoc = {
			type: "doc",
			content: [...tiptap.content, { type: "paragraph", content: [{ type: "text", text: "새 문단" }] }],
		};
		const roundTripped = tiptapToDoc(withAdded);
		// ADM-EDT-31.1
		expect(roundTripped.blocks.slice(0, source.blocks.length)).toEqual(source.blocks);
		const added = roundTripped.blocks[source.blocks.length];
		const existingIds = new Set([
			"h-1",
			"p-1",
			"ul-1",
			"li-1",
			"lip-1",
			"ol-1",
			"oli-1",
			"olip-1",
			"q-1",
			"qp-1",
			"cb-1",
			"hr-1",
		]);
		const withCustom: Doc = {
			blocks: [
				{
					id: "b-1",
					type: "heading",
					attrs: { level: 4, align: "center" },
					content: [
						{
							type: "text",
							text: "맞춤+링크",
							marks: [
								{ type: "highlight", color: "yellow" },
								{ type: "link", href: "https://example.dev", target: "_blank" },
							],
						},
						{ type: "text", text: "코드굵게", marks: [{ type: "code" }, { type: "bold" }] },
					],
				},
				{ id: "b-2", type: "paragraph", attrs: { note: true }, content: [{ type: "text", text: "둘째" }] },
			],
		};
		const prepended: TiptapDoc = {
			type: "doc",
			content: [
				{ type: "paragraph", content: [{ type: "text", text: "맨 위 새 문단" }] },
				...docToTiptap(withCustom).content,
			],
		};
		const prependedDoc = tiptapToDoc(prepended);
		// ADM-EDT-31.2
		expect({
			addedFresh: Boolean(added?.id && !existingIds.has(added.id)),
			prependedFresh: prependedDoc.blocks[0]?.id !== "b-1" && prependedDoc.blocks[0]?.id !== "b-2",
			preserved: prependedDoc.blocks.slice(1),
		}).toEqual({
			addedFresh: true,
			prependedFresh: true,
			preserved: withCustom.blocks,
		});
	});

	it("ADM-EDT-32 직접 편집하지 않는 블록, 인라인, 마크도 왕복 변환에서 손실 없이 보존한다", () => {
		const source: Doc = {
			blocks: [
				{
					id: "p-inline",
					type: "paragraph",
					content: [
						{ type: "text", text: "첫 줄" },
						{ type: "hardBreak" },
						{ type: "text", text: "위첨자", marks: [{ type: "sup" }] },
						{ type: "text", text: "아래첨자", marks: [{ type: "sub" }] },
						{ type: "footnoteRef", id: "fn-1" },
					],
				},
				{
					id: "p-link",
					type: "paragraph",
					content: [{ type: "text", text: "사이트 글", marks: [{ type: "link", entryId: "e-1" }] }],
				},
				{
					id: "chk-1",
					type: "checklist",
					children: [
						{
							id: "chk-item-1",
							type: "listItem",
							attrs: { checked: true },
							children: [{ id: "chk-p-1", type: "paragraph", content: [{ type: "text", text: "완료" }] }],
						},
					],
				},
				{ id: "img-1", type: "image", attrs: { mediaId: "00000003-0000-4000-8000-000000000001", alt: "표지" } },
				{
					id: "tbl-1",
					type: "table",
					attrs: { header: true, rows: [[[{ type: "text", text: "열" }]]] },
				},
				{ id: "file-1", type: "file", attrs: { mediaId: "00000003-0000-4000-8000-000000000002", name: "a.pdf" } },
				{ id: "fn-1", type: "footnote", content: [{ type: "text", text: "각주 내용" }] },
				{ id: "custom-1", type: "callout", attrs: { tone: "info" }, content: [{ type: "text", text: "안내" }] },
			],
		};
		const roundTripped = tiptapToDoc(docToTiptap(source));
		// ADM-EDT-32.1
		expect(roundTripped.blocks.slice(2)).toEqual(source.blocks.slice(2));
		// ADM-EDT-32.2
		expect(roundTripped.blocks[0]).toEqual(source.blocks[0]);
		// ADM-EDT-32.3
		expect(roundTripped.blocks[1]).toEqual(source.blocks[1]);
	});

	it("ADM-EDT-33 발행 전 검증이 슬러그, 필수 필드, 조건부 필수 하위 필드의 누락을 찾아낸다", () => {
		const collection: Collection = {
			label: "글",
			body: true,
			fields: {
				title: { type: "text", label: "제목", required: true },
				count: { type: "number", label: "수량", required: true },
				featured: { type: "boolean", label: "고정", required: true },
				source: {
					type: "conditional",
					label: "출처",
					required: true,
					options: {
						external: {
							fields: { url: { type: "text", label: "URL", required: true } },
						},
					},
				},
			},
		};
		const missingSlug = validateForPublish(collection, {
			slug: "   ",
			fields: {
				title: "글",
				count: 0,
				featured: false,
				source: { option: "external", fields: { url: "https://a.dev" } },
			},
		});
		// ADM-EDT-33.1
		expect(missingSlug).toEqual(["slug"]);

		const missingFields = validateForPublish(collection, {
			slug: "ok",
			fields: { title: "", source: { option: "external", fields: { url: "" } } },
		});
		// ADM-EDT-33.2
		expect(missingFields).toEqual(["title", "count", "featured", "source.url"]);

		const complete = validateForPublish(collection, {
			slug: "ok",
			fields: {
				title: "글",
				count: 0,
				featured: false,
				source: { option: "external", fields: { url: "https://a.dev" } },
			},
		});
		// ADM-EDT-33.3
		expect(complete).toEqual([]);
	});

	it("ADM-EDT-34 충돌 비교 모델이 내 수정본과 최신본의 달라진 슬러그, 필드, 본문 차이를 계산한다", () => {
		const collection: Collection = {
			label: "글",
			body: true,
			fields: {
				title: { type: "text", label: "제목" },
				summary: { type: "text", label: "요약" },
			},
		};
		const mine: EditorDraft = {
			slug: "same-slug",
			fields: { title: "내 제목", summary: "같은 요약" },
			body: { blocks: [{ id: "b1", type: "paragraph", content: [{ type: "text", text: "내 본문" }] }] },
		};
		const latest: EditorDraft = {
			slug: "same-slug",
			fields: { title: "최신 제목", summary: "같은 요약" },
			body: { blocks: [{ id: "b1", type: "paragraph", content: [{ type: "text", text: "최신 본문" }] }] },
		};
		const diff = diffConflict(mine, latest, collection);
		// ADM-EDT-34.1
		expect({ slugChanged: diff.slugChanged, fields: diff.fields }).toEqual({
			slugChanged: false,
			fields: [{ key: "title", mine: "내 제목", latest: "최신 제목" }],
		});
		// ADM-EDT-34.2
		expect({ bodyChanged: diff.bodyChanged, mine: diff.mineBodyLines, latest: diff.latestBodyLines }).toEqual({
			bodyChanged: true,
			mine: ["내 본문"],
			latest: ["최신 본문"],
		});

		const rich = (cells: [string, string], quantity: string, caption: string): EditorDraft => ({
			slug: "same-slug",
			fields: {},
			body: {
				blocks: [
					{ id: "p", type: "paragraph", content: [{ type: "text", text: "같은 문단" }] },
					{
						id: "q",
						type: "quote",
						children: [
							{
								id: "t",
								type: "table",
								attrs: {
									rows: [cells, ["상자", quantity]].map((row) =>
										row.map((text) => (text ? [{ type: "text", text }] : [])),
									),
								},
							},
							{ id: "i", type: "image", attrs: { caption } },
						],
					},
				],
			},
		});
		const original = rich(["가", ""], "3개", "내 설명");
		const comparisons = [
			[original, rich(["", "가"], "9개", "내 설명")],
			[original, rich(["가", ""], "3개", "최신 설명")],
			[rich(["—", "가 | 나"], "3개", "내 설명"), rich(["", "가 | 나"], "3개", "내 설명")],
		].map(([before, next]) => {
			const changed = diffConflict(before, next, collection);
			return { bodyChanged: changed.bodyChanged, mine: changed.mineBodyLines, latest: changed.latestBodyLines };
		});
		// ADM-EDT-34.3
		expect(comparisons).toEqual([
			{
				bodyChanged: true,
				mine: ["같은 문단", "가 | —", "상자 | 3개", "내 설명"],
				latest: ["같은 문단", "— | 가", "상자 | 9개", "내 설명"],
			},
			{
				bodyChanged: true,
				mine: ["같은 문단", "가 | —", "상자 | 3개", "내 설명"],
				latest: ["같은 문단", "가 | —", "상자 | 3개", "최신 설명"],
			},
			{
				bodyChanged: true,
				mine: ["같은 문단", '"—" | "가 | 나"', "상자 | 3개", "내 설명"],
				latest: ["같은 문단", '— | "가 | 나"', "상자 | 3개", "내 설명"],
			},
		]);
	});

	it("ADM-EDT-35 미저장 변경 판정이 기준 스냅샷과 현재 편집 상태의 차이를 정확히 판별한다", () => {
		const base: EditorDraft = {
			slug: "hello",
			fields: { title: "안녕", summary: "요약" },
			body: { blocks: [{ id: "b1", type: "paragraph", content: [{ type: "text", text: "본문" }] }] },
		};
		const reverted: EditorDraft = structuredClone(base);
		reverted.fields.title = "임시";
		reverted.fields.title = "안녕";
		// ADM-EDT-35.1
		expect([isDraftDirty(base, structuredClone(base)), isDraftDirty(base, reverted)]).toEqual([false, false]);

		const changedSlug = { ...structuredClone(base), slug: "hello-2" };
		const changedField = { ...structuredClone(base), fields: { ...base.fields, title: "변경" } };
		const changedBody: EditorDraft = {
			...structuredClone(base),
			body: { blocks: [{ id: "b1", type: "paragraph", content: [{ type: "text", text: "고친 본문" }] }] },
		};
		// ADM-EDT-35.2
		expect([
			isDraftDirty(base, changedSlug),
			isDraftDirty(base, changedField),
			isDraftDirty(base, changedBody),
		]).toEqual([true, true, true]);
	});

	it("ADM-EDT-36 링크 주소 검증이 안전한 스킴만 허용하고 위험한 주소와 제어 문자를 거절한다", () => {
		const safe = ["https://example.dev", "http://example.dev", "mailto:a@b.dev", "/docs/start", "#top"];
		// ADM-EDT-36.1
		expect(safe.map(isSafeHref)).toEqual([true, true, true, true, true]);

		const unsafe = ["javascript:alert(1)", "data:text/html,x", "//evil.dev", "/\\evil.dev", "/a\tb", ""];
		const sanitized = tiptapToDoc({
			type: "doc",
			content: [
				{
					type: "paragraph",
					content: [
						{
							type: "text",
							text: "위험",
							marks: [
								{ type: "link", attrs: { href: "//evil.dev" } },
								{ type: "montiRawMark", attrs: { raw: { type: "link", href: "javascript:alert(1)" } } },
							],
						},
					],
				},
			],
		});
		// ADM-EDT-36.2
		expect({ flags: unsafe.map(isSafeHref), content: sanitized.blocks[0]?.content }).toEqual({
			flags: [false, false, false, false, false, false],
			content: [{ type: "text", text: "위험" }],
		});
	});

	it("ADM-EDT-37 조건부 필드 분기를 바꾸거나 비우면 이전 분기 하위 값이 남지 않는다", () => {
		const switched = changeConditionalOption("internal");
		// ADM-EDT-37.1
		expect(switched).toEqual({ option: "internal", fields: {} });
		const cleared = changeConditionalOption(null);
		// ADM-EDT-37.2
		expect(cleared).toBeUndefined();
	});

	it("ADM-EDT-38 빈 문서나 중복 블록 id가 들어와도 유효한 Monti Doc으로 정규화한다", () => {
		const empty = tiptapToDoc({ type: "doc", content: [] });
		// ADM-EDT-38.1
		expect(empty.blocks.length === 1 && empty.blocks[0]?.type === "paragraph" && empty.blocks[0].id.length > 0).toBe(
			true,
		);

		const duplicated = tiptapToDoc({
			type: "doc",
			content: [
				{ type: "paragraph", attrs: { blockId: "dup-1" }, content: [{ type: "text", text: "첫째" }] },
				{ type: "paragraph", attrs: { blockId: "dup-1" }, content: [{ type: "text", text: "둘째" }] },
			],
		});
		// ADM-EDT-38.2
		expect(
			duplicated.blocks[0]?.id === "dup-1" && duplicated.blocks[1]?.id !== "dup-1" && Boolean(duplicated.blocks[1]?.id),
		).toBe(true);
	});

	it("ADM-EDT-41 제목을 주소로 바꾸는 함수가 한글 로마자 변환과 영문·숫자·하이픈 정규화를 수행한다", () => {
		// ADM-EDT-41.1
		expect(["제주 여행", "Hello, Monti CMS 2026!"].map(slugFromTitle)).toEqual([
			"jeju-yeohaeng",
			"hello-monti-cms-2026",
		]);
		// ADM-EDT-41.2
		expect(slugFromTitle("   ---   ")).toBeNull();
	});

	it("회귀: 필드 값의 객체 키 차례만 다르면 고친 것이 아니다", () => {
		const draft = (source: unknown): EditorDraft => ({ slug: "a", fields: { source } });
		const mine = draft({ option: "external", fields: { url: "https://a.dev", label: "가" } });
		const server = draft({ fields: { label: "가", url: "https://a.dev" }, option: "external" });
		expect(isDraftDirty(mine, server)).toBe(false);
	});

	it("회귀: 최신본의 주소가 내 것과 다르면 충돌 비교에 주소 차이가 나온다", () => {
		const collection: Collection = { label: "글", body: false, fields: {} };
		const diff = diffConflict({ slug: "mine", fields: {} }, { slug: "latest", fields: {} }, collection);
		expect(diff).toMatchObject({ slugChanged: true, mineSlug: "mine", latestSlug: "latest" });
	});

	it("회귀: 필수 칸은 null과 빈 목록도 비어 있는 것으로 보고, 고른 값이 있는 목록은 채워진 것으로 본다", () => {
		const collection = {
			label: "글",
			fields: {
				tags: { type: "relation", to: "tags", many: true, required: true },
				cover: { type: "media", required: true },
				source: { type: "conditional", options: { link: { fields: { url: { type: "text", required: true } } } } },
			},
		} as unknown as Collection;
		const missing = (fields: EditorDraft["fields"]) => validateForPublish(collection, { slug: "a", fields });
		expect(missing({ tags: [], cover: null })).toEqual(["tags", "cover"]);
		expect(missing({ tags: ["t-1"], cover: "m-1" })).toEqual([]);
		expect(missing({ tags: ["t-1"], cover: "m-1", source: { option: "link" } })).toEqual(["source.url"]);
		expect(missing({ tags: ["t-1"], cover: "m-1", source: { option: "지운 분기", fields: {} } })).toEqual(["source"]);
		expect(validateForPublish(collection, { slug: null, fields: { tags: ["t-1"], cover: "m-1" } })).toEqual(["slug"]);
	});

	it("회귀: 목록의 차례가 바뀌거나 값이 나뉘면 고친 것이고, 값이 없는 칸은 없는 것과 같다", () => {
		const dirty = (a: unknown, b: unknown) =>
			isDraftDirty({ slug: "a", fields: { x: a } }, { slug: "a", fields: { x: b } });
		expect([
			dirty(["a", "b"], ["b", "a"]),
			dirty(["a", "b"], ["ab"]),
			dirty(null, "null"),
			dirty(null, undefined),
		]).toEqual([true, true, true, true]);
		expect([dirty(new Date(1), new Date(2)), dirty(new Date(1), new Date(1))]).toEqual([true, false]);
		expect(isDraftDirty({ slug: "a", fields: {} }, { slug: "a", fields: { x: undefined } })).toBe(false);
	});

	it("회귀: 제어 문자가 하나라도 있는 주소는 거절한다", () => {
		expect(["/a\u001fb", "/a\u0000", "/a\u007f", "https://x.dev/\n"].map(isSafeUrl)).toEqual([
			false,
			false,
			false,
			false,
		]);
	});
});
