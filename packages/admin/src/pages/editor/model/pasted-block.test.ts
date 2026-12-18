import { describe, expect, it } from "vitest";
import { isPastableBlock, pastedBlockAttrs } from "./pasted-block.ts";

const MEDIA_ID = "00000003-0000-4000-8000-000000000001";
const callout = (extra: Record<string, unknown>) => ({ id: "call", type: "callout", ...extra });

/** `depth`단계로 겹친 블록. */
const nested = (depth: number): unknown =>
	callout(depth > 1 ? { children: [{ ...(nested(depth - 1) as object), id: `d-${depth}` }] } : {});

describe("붙여넣은 블록 데이터 검사", () => {
	it("속성에서 UUID가 아닌 미디어 id만 빼고 나머지는 남긴다", () => {
		expect([
			pastedBlockAttrs({ mediaId: MEDIA_ID, alt: "강가" }),
			pastedBlockAttrs({ mediaId: "../../etc", alt: "강가" }),
			pastedBlockAttrs({ mediaIds: [MEDIA_ID, "x"], mediaId: 3 }),
			pastedBlockAttrs("글"),
			pastedBlockAttrs([MEDIA_ID]),
			pastedBlockAttrs(null),
		]).toEqual([{ mediaId: MEDIA_ID, alt: "강가" }, { alt: "강가" }, null, null, null, null]);
	});

	it("저장할 수 있는 원형 보존 블록만 받는다", () => {
		const link = (href: unknown) => [{ type: "text", text: "글", marks: [{ type: "link", href }] }];
		const pastable = [
			callout({}),
			callout({ attrs: { tone: "info", mediaId: MEDIA_ID } }),
			callout({ content: link("https://x.dev") }),
			nested(32),
		];
		const rejected = [
			null,
			"callout",
			{ id: "call" },
			{ type: "callout" },
			{ id: "call", type: "" },
			{ id: "call", type: "call out" },
			{ id: "", type: "callout" },
			callout({ attrs: "info" }),
			callout({ attrs: { mediaId: "shot-1" } }),
			callout({ content: "글" }),
			callout({ content: [{ type: "video" }] }),
			callout({ content: [{ type: "text", text: "글", marks: "bold" }] }),
			callout({ content: link("javascript:alert(1)") }),
			callout({ content: link(" https://x.dev") }),
			callout({ children: [callout({ type: "" })] }),
			nested(33),
		];
		expect([pastable.map((raw) => isPastableBlock(raw)), rejected.filter((raw) => isPastableBlock(raw))]).toEqual([
			[true, true, true, true],
			[],
		]);
	});

	it("안쪽 문단에 주소가 없는 링크가 있는 원형 보존 블록은 받고, 같은 링크에 위험한 주소가 있으면 거른다", () => {
		const withLink = (mark: Record<string, unknown>) =>
			callout({ children: [{ id: "p-1", type: "paragraph", content: [{ type: "text", text: "글", marks: [mark] }] }] });
		expect([
			isPastableBlock(withLink({ type: "link", entryId: "e-1" })),
			isPastableBlock(withLink({ type: "link", entryId: "e-1", href: "javascript:x" })),
		]).toEqual([true, false]);
	});

	it("회귀: 올바른 것이 섞여 있어도 하나라도 저장할 수 없으면 블록을 받지 않는다", () => {
		const safe = { type: "link", href: "https://x.dev" };
		const marked = (...marks: unknown[]) => ({ type: "text", text: "글", marks });
		const mixed = [
			callout({ attrs: { tone: "info", mediaId: "shot-1" } }),
			callout({ content: [marked(safe, { type: "link", href: "javascript:alert(1)" })] }),
			callout({ content: [marked(safe), { type: "video" }] }),
			callout({ children: [callout({}), callout({ type: "" })] }),
		];
		expect(mixed.map((raw) => isPastableBlock(raw))).toEqual(mixed.map(() => false));
		// 링크가 아닌 사이트 마크의 `href`는 주소로 검사하지 않는다.
		expect(isPastableBlock(callout({ content: [marked({ type: "note", href: "메모 1" })] }))).toBe(true);
	});
});
