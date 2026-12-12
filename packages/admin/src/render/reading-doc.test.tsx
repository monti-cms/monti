import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { fixturesOf } from "../fixtures/scenarios.ts";
import { ReadingDoc } from "./reading-doc.tsx";

describe("ReadingDoc", () => {
	it("fixture 본문을 render로 그리고, 그림은 미디어를 찾아 관리자 캡션을 단다", () => {
		const { entries, media } = fixturesOf("default");
		// 갖가지 블록을 다 가진 본문(제목 · 그림 · 인용 · 각주)의 글.
		const doc = entries.find((entry) => entry.body?.blocks.some((block) => block.type === "heading"))?.body;
		if (doc === undefined) throw new Error("제목 블록을 가진 본문의 글이 있어야 한다");
		const html = renderToStaticMarkup(<ReadingDoc doc={doc} media={media} idPrefix="preview-" />);
		expect(html).toContain('class="ma-reading"');
		expect(html).toMatch(/<h2 id="preview-[^"]+">들어가며<\/h2>/);
		expect(html).toContain(`src="${media[0].url}"`);
		expect(html).toContain("그림의 캡션");
		expect(html).toContain("<blockquote>");
		expect(html).toContain("data-monti-footnotes");
		expect(html).toContain("각주의 말입니다.");
	});
});
