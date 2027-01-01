import { expect, it } from "vitest";
import {
	captureParagraphs,
	extractLinkUrl,
	isSafeExternalUrl,
	mediaBlockForUpload,
	parseOmniInput,
} from "./capture.ts";
import { buildInboxListInput, nextInboxOffset } from "./list.ts";

it("INB-ADM-25 캡처 입력 · 외부 URL · 목록 요청 · 다음 오프셋 · 업로드 블록을 계산한다", () => {
	const unsafe = [
		"javascript:alert(1)",
		"javascript:alert('https://example.com')",
		"data:text/html,hi",
		"ftp://example.com",
		"see http://example.com",
		"http:example.com",
		"https://",
		"https://exa\u0000mple.com/",
		"https://example.com/\u0007",
		"일반 메모",
		"",
		null,
	];
	// INB-ADM-25.1
	expect(unsafe.map(isSafeExternalUrl)).toEqual(unsafe.map(() => false));
	// INB-ADM-25.1
	expect(["http://example.com", "https://example.com/a?b=1#c", "HTTPS://EXAMPLE.COM"].map(isSafeExternalUrl)).toEqual([
		true,
		true,
		true,
	]);
	// INB-ADM-25.1
	expect(
		[
			"  https://example.com/a  ",
			"https://example.com/a 읽어 보기",
			"javascript:alert(1)",
			"data:text/html,hi",
			" 일반 메모 ",
			"   ",
		].map(parseOmniInput),
	).toEqual([
		{ kind: "link", url: "https://example.com/a" },
		{ kind: "memo", text: "https://example.com/a 읽어 보기" },
		{ kind: "memo", text: "javascript:alert(1)" },
		{ kind: "memo", text: "data:text/html,hi" },
		{ kind: "memo", text: "일반 메모" },
		{ kind: "empty" },
	]);
	// INB-ADM-25.1
	expect([extractLinkUrl("https://example.com/a\n코멘트 줄"), extractLinkUrl("javascript:alert(1)\n메모")]).toEqual([
		"https://example.com/a",
		null,
	]);
	const url = "https://example.com/a";
	// INB-ADM-25.4
	expect(captureParagraphs(` 앞 메모 \n\n${url}\n뒷 메모`, url)).toEqual([
		{ id: expect.any(String), type: "paragraph", content: [{ type: "text", text: "앞 메모" }] },
		{
			id: expect.any(String),
			type: "paragraph",
			content: [{ type: "text", text: url, marks: [{ type: "link", href: url }] }],
		},
		{ id: expect.any(String), type: "paragraph", content: [{ type: "text", text: "뒷 메모" }] },
	]);

	const page = { limit: 20, offset: 40 };
	// INB-ADM-25.2
	expect(buildInboxListInput({ status: "inbox", search: "   ", ...page })).toStrictEqual({ status: "inbox", ...page });
	// INB-ADM-25.2
	expect(
		buildInboxListInput({ status: "archived", tags: ["설계", "AI"], search: ` ${"가".repeat(205)} `, ...page }),
	).toStrictEqual({ status: "archived", tags: ["설계", "AI"], search: "가".repeat(200), ...page });
	const pageOf = (count: number, total: number) => ({ items: Array.from({ length: count }), total });
	// INB-ADM-25.2
	expect([
		nextInboxOffset([pageOf(20, 45)]),
		nextInboxOffset([pageOf(20, 45), pageOf(20, 45)]),
		nextInboxOffset([pageOf(20, 45), pageOf(20, 45), pageOf(5, 45)]),
		nextInboxOffset([pageOf(20, 45), pageOf(0, 45)]),
	]).toEqual([20, 40, undefined, undefined]);

	const id = expect.any(String);
	// INB-ADM-25.3
	expect([
		mediaBlockForUpload({ id: "m1", mime_type: "image/png" }),
		mediaBlockForUpload({ id: "m2", mime_type: "application/pdf" }),
		mediaBlockForUpload({ id: "m3", mime_type: "application/image/png" }),
	]).toEqual([
		{ id, type: "image", attrs: { mediaId: "m1" } },
		{ id, type: "file", attrs: { mediaId: "m2" } },
		{ id, type: "file", attrs: { mediaId: "m3" } },
	]);
});
