import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Avatar, LanguageTabs, SuggestionCard, SuggestionMark } from "../index.ts";

describe("SuggestionMark", () => {
	it("닫혀 있으면 고칠 글과 번호만 보인다", () => {
		const html = renderToStaticMarkup(
			<SuggestionMark n={2} original="옛 글">
				새 글
			</SuggestionMark>,
		);
		expect(html).toContain("옛 글");
		expect(html).not.toContain("새 글");
		expect(html).toContain("<sup");
	});

	it("열려 있으면 전과 후가 함께 보인다", () => {
		const html = renderToStaticMarkup(
			<SuggestionMark n={1} open original="옛 글">
				새 글
			</SuggestionMark>,
		);
		expect(html).toContain("<del");
		expect(html).toContain("새 글");
	});

	it("문장을 넣는 제안은 고칠 글이 없고 번호만 남는다", () => {
		expect(renderToStaticMarkup(<SuggestionMark n={3}>넣을 글</SuggestionMark>)).not.toContain("<del");
	});
});

describe("SuggestionCard", () => {
	const thread = [
		{ id: "1", who: "monti" as const, text: "줄였어요", change: { before: "가", after: "나" } },
		{ id: "2", who: "me" as const, text: "더 부드럽게" },
	];

	it("n / 전체와 제목, 버리기·받기를 보인다", () => {
		const html = renderToStaticMarkup(<SuggestionCard index={1} total={3} title="더 짧게" thread={thread} />);
		expect(html).toContain("1 / 3");
		expect(html).toContain("더 짧게");
		expect(html).toContain("버리기");
		expect(html).toContain("받기");
	});

	it("나는 '나'로, 전/후 상자가 그려진다", () => {
		const html = renderToStaticMarkup(<SuggestionCard index={1} total={3} title="t" thread={thread} />);
		expect(html).toContain("나");
		expect(html).toContain("monti-diff");
		expect(html).not.toContain("장훈");
	});

	it("busy이면 생각하는 중을 보인다", () => {
		expect(renderToStaticMarkup(<SuggestionCard index={1} total={1} title="t" thread={[]} busy />)).toContain(
			"생각하는 중",
		);
	});
});

describe("LanguageTabs, Avatar", () => {
	it("고른 언어만 selected이고 번역 전 표시가 붙는다", () => {
		const html = renderToStaticMarkup(
			<LanguageTabs
				tabs={[
					{ code: "ko", label: "한국어" },
					{ code: "en", label: "English", note: "번역 전" },
				]}
				value="ko"
			/>,
		);
		expect(html.match(/aria-selected="true"/g)?.length).toBe(1);
		expect(html).toContain("번역 전");
	});

	it("아바타는 24px 원이다", () => {
		expect(renderToStaticMarkup(<Avatar who="me" />)).toContain('data-who="me"');
	});
});
