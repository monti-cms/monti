// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { markup, mount } from "../test/dom.ts";
import { EntryStatus } from "./entry-status.tsx";
import { LocaleCodes } from "./locale-codes.tsx";
import { SearchBox } from "./search-box.tsx";

let cleanup: (() => void) | undefined;
afterEach(() => {
	cleanup?.();
	cleanup = undefined;
});

describe("글 상태와 언어 칸", () => {
	it("EntryStatus는 상태와 조용함을 data 속성으로, 표시는 꾸밈으로 낸다", () => {
		const html = markup(
			<EntryStatus status="changed" quiet>
				바뀜
			</EntryStatus>,
		);
		expect(html).toContain('data-status="changed"');
		expect(html).toContain("data-quiet");
		expect(html).toContain('aria-hidden="true"');
		expect(markup(<EntryStatus status="draft" />)).not.toContain("mt-entry-status-name");
	});

	it("LocaleCodes는 재기 전 가장 짧은 꼴을 적고, 화면 읽기에는 늘 이름을 준다", () => {
		const html = markup(
			<LocaleCodes codes={[{ code: "ko" }, { code: "en", changed: true }]} names="한국어, 영어(바뀜)" />,
		);
		expect(html).toContain("KO +1");
		expect(html).toContain('<span class="mt-sr-only">한국어, 영어(바뀜)</span>');
	});

	it("SearchBox의 찾을 곳 칩은 '전체'여도 서고, 폴더 안에서는 폴더와 고른 곳을 말한다", () => {
		const targets = [
			{ value: "all", label: "전체" },
			{ value: "title", label: "제목" },
		];
		const top = mount(
			<SearchBox value="" onValueChange={() => {}} label="찾기" targets={targets} pickerLabel="찾을 곳" />,
		);
		expect(top.container.querySelector(".mt-search-picker")?.getAttribute("aria-label")).toBe("전체, 찾을 곳");
		top.unmount();
		const inside = mount(
			<SearchBox
				value=""
				onValueChange={() => {}}
				label="찾기"
				targets={targets}
				target="title"
				scopes={[{ value: "here", label: "시리즈 원고" }]}
			/>,
		);
		cleanup = inside.unmount;
		expect(inside.container.querySelector(".mt-search-picker")?.textContent).toBe("시리즈 원고 · 제목");
		expect(
			mount(<SearchBox value="" onValueChange={() => {}} label="찾기" />).container.querySelector(".mt-search-picker"),
		).toBeNull();
	});
});
