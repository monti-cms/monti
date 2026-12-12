import type { Block } from "@monti-cms/core";
import { describe, expect, it } from "vitest";
import { fixturesOf } from "../../../fixtures/scenarios.ts";
import { blocksUseMedia, mediaUsesOf } from "./uses.ts";

const fixtures = fixturesOf("default");
const post = fixtures.entries.find((entry) => entry.collection === "posts");
const file = fixtures.media[0];
if (post === undefined || file === undefined) throw new Error("기본 시나리오에 글과 파일이 있어야 한다");

describe("미디어를 쓰는 글", () => {
	it("자식 블록 안의 그림 블록까지 본다", () => {
		const blocks: Block[] = [
			{ id: "q", type: "quote", children: [{ id: "img", type: "image", attrs: { mediaId: "m-1" } }] },
		];
		expect(blocksUseMedia(blocks, "m-1")).toBe(true);
		expect(blocksUseMedia(blocks, "m-2")).toBe(false);
		expect(blocksUseMedia(undefined, "m-1")).toBe(false);
	});

	it("미디어 필드 값 · 본문 그림 · 처음부터 가진 사용 기록을 모두 쓰는 곳으로 센다", () => {
		const base = { ...fixtures, media: [{ ...file, uses: [] }] };
		const field = { ...post, fields: { ...post.fields, cover: file.id }, body: { blocks: [] } };
		expect(mediaUsesOf({ ...base, entries: [field] }, file.id)).toEqual([field]);

		const body = { ...post, fields: {}, body: { blocks: [{ id: "i", type: "image", attrs: { mediaId: file.id } }] } };
		expect(mediaUsesOf({ ...base, entries: [body] }, file.id)).toEqual([body]);

		const unused = { ...post, fields: {}, body: { blocks: [] } };
		expect(mediaUsesOf({ ...base, entries: [unused] }, file.id)).toEqual([]);
		const recorded = {
			...base,
			media: [{ ...file, uses: [{ source_kind: "entry" as const, source_id: post.id, field_path: "x" }] }],
		};
		expect(mediaUsesOf({ ...recorded, entries: [unused] }, file.id)).toEqual([unused]);
	});
});
