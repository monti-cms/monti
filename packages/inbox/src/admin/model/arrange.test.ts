import { expect, it } from "vitest";
import type { PromoteWarning } from "../../types.ts";
import { canShowEntryReferences } from "./context.ts";
import { findRootFolderByName } from "./folder.ts";
import { blocksForInsert, copyTextOf } from "./insert.ts";
import { togglePickedId } from "./pick.ts";
import { formatPromoteWarning } from "./warning.ts";

it("INB-ADM-26 다중 선택 토글 · 조각 삽입 블록 변환 · 루트 폴더 찾기 · 경고 문구 · 자료 표시 조건을 계산한다", () => {
	const ids = ["a", "b", "c"];
	// INB-ADM-26.1
	expect([togglePickedId(ids, "d"), togglePickedId(ids, "b"), togglePickedId([], "a")]).toEqual([
		["a", "b", "c", "d"],
		["a", "c"],
		["a"],
	]);
	const safeBlocks = blocksForInsert({
		title: "제목",
		link: {
			url: "https://example.com/post",
			title: "원문 제목",
			description: null,
			image: null,
			site_name: "example.com",
		},
		body: { blocks: [{ id: "old-id", type: "paragraph", content: [{ type: "text", text: "메모 본문" }] }] },
	});
	// INB-ADM-26.1
	expect(safeBlocks).toEqual([
		{
			id: expect.any(String),
			type: "paragraph",
			content: [{ type: "text", text: "원문 제목", marks: [{ type: "link", href: "https://example.com/post" }] }],
		},
		{ id: expect.any(String), type: "paragraph", content: [{ type: "text", text: "메모 본문" }] },
	]);
	// INB-ADM-26.1
	expect(safeBlocks[1]?.id).not.toBe("old-id");
	const footnoteBlocks = blocksForInsert({
		title: null,
		link: null,
		body: {
			blocks: [
				{
					id: "p1",
					type: "paragraph",
					content: [
						{ type: "text", text: "각주" },
						{ type: "footnoteRef", id: "fn1" },
					],
				},
				{
					id: "t1",
					type: "table",
					attrs: {
						rows: [
							[
								[{ type: "text", text: "금액" }],
								[
									{ type: "text", text: "300원" },
									{ type: "footnoteRef", id: "fn1" },
								],
							],
						],
					},
				},
				{ id: "fn1", type: "footnote", content: [{ type: "text", text: "설명" }] },
			],
		},
	});
	const refSpan = footnoteBlocks[0]?.content?.[1];
	const tableCellRef = (footnoteBlocks[1]?.attrs?.rows as { type: string; id?: string }[][][])?.[0]?.[1]?.[1];
	const fnId = footnoteBlocks[2]?.id;
	// INB-ADM-26.1
	expect([
		refSpan?.type === "footnoteRef" && refSpan.id === fnId && refSpan.id !== "fn1",
		tableCellRef?.type === "footnoteRef" && tableCellRef.id === fnId,
	]).toEqual([true, true]);
	// INB-ADM-26.1
	expect(
		copyTextOf({
			title: "표 조각",
			link: null,
			body: { blocks: footnoteBlocks },
		}),
	).toBe("표 조각\n각주\n금액\t300원\n설명");
	const unsafeBlocks = blocksForInsert({
		title: "수상한 링크",
		link: { url: "javascript:alert(1)", title: "위험", description: null, image: null, site_name: null },
		body: null,
	});
	// INB-ADM-26.1
	expect(unsafeBlocks).toEqual([
		{ id: expect.any(String), type: "paragraph", content: [{ type: "text", text: "수상한 링크" }] },
	]);
	// INB-ADM-26.1
	expect(
		copyTextOf({
			title: "제목",
			link: { url: "https://example.com/post", title: "원문", description: null, image: null, site_name: null },
			excerpt: "본문 요약",
		}),
	).toBe("제목\nhttps://example.com/post\n본문 요약");

	const linkTo = (href: string) => ({ type: "text" as const, text: href, marks: [{ type: "link", href }] });
	const link = {
		url: "https://example.com/post",
		title: "원문",
		description: null,
		image: null,
		site_name: null,
	};
	const inParagraph = { blocks: [{ id: "p", type: "paragraph", content: [linkTo(link.url)] }] };
	const inTable = { blocks: [{ id: "t", type: "table", attrs: { rows: [[[linkTo(link.url)]]] } }] };
	const elsewhere = { blocks: [{ id: "p", type: "paragraph", content: [linkTo("https://example.com/post-2")] }] };
	// INB-ADM-26.4
	expect(
		[inParagraph, inTable, elsewhere].map((body) =>
			blocksForInsert({ title: null, link, body }).map(({ type }) => type),
		),
	).toEqual([["paragraph"], ["table"], ["paragraph", "paragraph"]]);
	// INB-ADM-26.4
	expect([inParagraph, elsewhere].map((body) => copyTextOf({ title: null, link, body }))).toEqual([
		"https://example.com/post",
		"https://example.com/post\nhttps://example.com/post-2",
	]);

	const folder = (id: string, name: string, parent_id: string | null) => ({ id, name, parent_id });
	const loose = folder("loose", "Inbox", null);
	const exact = folder("exact", "inbox", null);
	const nested = folder("nested", "inbox", "loose");
	// INB-ADM-26.2
	expect([
		findRootFolderByName([nested, loose, exact], "inbox"),
		findRootFolderByName([nested, loose], "inbox"),
		findRootFolderByName([nested, folder("other", "자료", null)], "inbox"),
	]).toEqual([exact, loose, undefined]);

	const warnings: PromoteWarning[] = [
		{ kind: "dropped_body" },
		{ kind: "dropped_reference", item_id: "a", path: "body", refId: "m1" },
		{ kind: "incompatible_body", item_id: "a", issues: [] },
	];
	// INB-ADM-26.3
	expect(warnings.map((warning) => formatPromoteWarning(warning, "ko"))).toEqual([
		"본문이 없는 컬렉션이라 본문을 뺐어요",
		"휴지통에 있는 파일을 뺐어요",
		"본문 형식이 맞지 않아 뺐어요",
	]);
	// INB-ADM-26.3
	expect(warnings.map((warning) => formatPromoteWarning(warning, "en"))).toEqual([
		"Body left out: this collection has none",
		"A file in the trash was left out",
		"Body left out: unsupported format",
	]);
	const saved = { screen: "editor", collection: "posts", entryId: "e1" } as const;
	// INB-ADM-26.3
	expect([
		canShowEntryReferences(saved),
		canShowEntryReferences({ ...saved, entryId: "new" }),
		canShowEntryReferences({ ...saved, entryId: undefined }),
		canShowEntryReferences({ ...saved, collection: undefined }),
		canShowEntryReferences({ ...saved, screen: "list" }),
	]).toEqual([true, false, false, false, false]);
});
