import type { AdminPluginContext } from "@monti-cms/admin";
import type { Block, Doc } from "@monti-cms/core";
import { expect, test } from "vitest";
import { blockKey, diffRevision } from "./diff.ts";

const collectionSchema: NonNullable<AdminPluginContext["collectionSchema"]> = {
	label: "글",
	body: true,
	fields: {
		title: { type: "text", label: "제목" },
		summary: { type: "text", label: "요약" },
		pinned: { type: "boolean", label: "고정" },
	},
};
const text = (id: string, type: string, value: string): Block => ({
	id,
	type,
	content: [{ type: "text", text: value }],
});
const cell = (value: string) => [{ type: "text", text: value }];

const revisionBody: Doc = {
	blocks: [
		text("h", "heading", "옛 머리말"),
		{
			id: "p",
			type: "paragraph",
			content: [
				{ type: "text", text: "첫 " },
				{ type: "footnoteRef", id: "n1" },
				{ type: "text", text: "줄" },
				{ type: "hardBreak" },
				{ type: "text", text: "둘째 줄" },
			],
		},
		{
			id: "l",
			type: "bulletList",
			children: [{ id: "li", type: "listItem", children: [text("lp", "paragraph", "항목")] }],
		},
		text("c", "codeBlock", "const a = 1;\n  \nrun(a);"),
		{ id: "i", type: "image", attrs: { mediaId: "m1", caption: "그림 설명", alt: "대체 글" } },
		{ id: "f", type: "file", attrs: { mediaId: "m2", label: "안내.pdf" } },
		{ id: "t", type: "table", attrs: { rows: [[cell("이름"), cell("값")], "깨진 줄", [cell("a"), cell("1")]] } },
		{ id: "d", type: "divider" },
		{ id: "x", type: "image", attrs: { mediaId: "m3", caption: 3 } },
	],
};
const revisionLines = [
	"옛 머리말",
	"첫 줄",
	"둘째 줄",
	"항목",
	"const a = 1;",
	"run(a);",
	"그림 설명",
	"안내.pdf",
	"이름 | 값",
	"a | 1",
];

test("REV-ADM-16 현재 초안과 선택한 이력의 슬러그와 필드와 본문 차이를 계산한다", () => {
	const draft = {
		slug: "new-slug",
		fields: { title: "새 제목", summary: "같은 요약", pinned: true, added: "새 값" },
		body: { blocks: [text("h", "heading", "새 머리말")] },
	};
	const revision = {
		slug: "old-slug",
		fields: { title: "옛 제목", summary: "같은 요약", legacy: "지운 값" },
		body: revisionBody,
	};
	const diff = diffRevision({ draft, revision, collectionSchema });
	// REV-ADM-16.1
	expect(diff.slug).toEqual({ current: "new-slug", revision: "old-slug", changed: true });
	// REV-ADM-16.1
	expect(diff.fields).toEqual([
		{ key: "title", label: "제목", current: "새 제목", revision: "옛 제목", changed: true },
		{ key: "summary", label: "요약", current: "같은 요약", revision: "같은 요약", changed: false },
		{ key: "pinned", label: "고정", current: true, revision: undefined, changed: true },
		{ key: "legacy", label: "legacy", current: undefined, revision: "지운 값", changed: true },
		{ key: "added", label: "added", current: "새 값", revision: undefined, changed: true },
	]);
	// REV-ADM-16.1
	expect(diffRevision({ draft, revision, collectionSchema: undefined }).fields.map(({ label }) => label)).toEqual([
		"title",
		"summary",
		"legacy",
		"pinned",
		"added",
	]);
	// REV-ADM-16.2
	expect(diff.body).toEqual({ changed: true, currentLines: ["새 머리말"], revisionLines });
	// REV-ADM-16.3
	expect(diff.hasChanges).toBe(true);

	// 서버를 거치며 달라지는 것(키 차례 · 빈 칸 · 블록 id)은 차이가 아니다.
	const same = {
		slug: "old-slug",
		fields: {
			legacy: "지운 값",
			summary: "같은 요약",
			title: "옛 제목",
			pinned: "",
			added: [] as string[],
			gone: null,
		},
		body: {
			blocks: revisionBody.blocks.map((block) => ({
				children: block.children?.map((child) => ({ ...child, id: `다른-${child.id}` })),
				content: block.content,
				attrs: block.attrs && Object.fromEntries(Object.entries(block.attrs).reverse()),
				type: block.type,
				id: `다른-${block.id}`,
			})),
		},
	};
	const none = diffRevision({ draft: same, revision, collectionSchema });
	// REV-ADM-16.3
	expect([none.slug.changed, none.fields.some(({ changed }) => changed), none.body.changed, none.hasChanges]).toEqual([
		false,
		false,
		false,
		false,
	]);
	const only = (change: Partial<typeof same>) =>
		diffRevision({ draft: { ...same, ...change }, revision, collectionSchema }).hasChanges;
	// REV-ADM-16.3
	expect([
		only({ slug: "new-slug" }),
		only({ fields: { ...same.fields, title: "새 제목" } }),
		only({ fields: { ...same.fields, added: ["태그"] } }),
		only({ body: { blocks: [] } }),
	]).toEqual([true, true, true, true]);
	// 이력에 본문이 없으면 복원해도 지금 본문이 남으므로 견줄 것이 없다. 초안에만 없으면 달라진 것이다.
	const bodies = (current: Doc | undefined, past: Doc | undefined) =>
		diffRevision({ draft: { ...same, body: current }, revision: { ...revision, body: past }, collectionSchema }).body;
	// REV-ADM-16.2
	expect(bodies(same.body, undefined)).toEqual({ changed: false, currentLines: revisionLines, revisionLines: [] });
	// REV-ADM-16.2
	expect(bodies(undefined, revisionBody)).toEqual({ changed: true, currentLines: [], revisionLines });
	// 글자가 같아도 서식 · 속성 · 자식의 차례가 다르면 달라진 블록이다.
	const bold: Block = {
		id: "p",
		type: "paragraph",
		content: [{ type: "text", text: "글", marks: [{ type: "bold" }] }],
	};
	const keys = [
		text("p", "paragraph", "글"),
		text("q", "heading", "글"),
		bold,
		{ ...bold, attrs: { align: "center" } },
	];
	// REV-ADM-16.2
	expect(new Set(keys.map(blockKey)).size).toBe(4);
	// REV-ADM-16.2
	expect(blockKey({ id: "a", type: "divider", attrs: {}, content: [], children: [] })).toBe(
		blockKey({ id: "b", type: "divider" }),
	);
});
