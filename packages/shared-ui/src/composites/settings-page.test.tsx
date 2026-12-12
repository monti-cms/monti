import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SettingsGroup, SettingsPage } from "../index.ts";

const tabs = [
	{ value: "site", label: "사이트", content: <SettingsGroup title="이름">내용</SettingsGroup> },
	{ value: "languages", label: "언어", content: "언어 내용" },
];
const page = (changeCount: number) => (
	<SettingsPage title="설정" tabs={tabs} value="site" onValueChange={() => {}} changeCount={changeCount} />
);

describe("SettingsPage", () => {
	it("탭 이름을 모두 보이고 고른 탭의 내용을 보인다", () => {
		const html = renderToStaticMarkup(page(0));
		expect(html).toContain("사이트");
		expect(html).toContain("언어");
		expect(html).toContain("이름");
	});

	it("바뀐 곳이 없으면 되돌리기와 저장이 잠긴다", () => {
		const html = renderToStaticMarkup(page(0));
		expect(html.match(/ disabled=""/g)?.length).toBe(2);
		expect(html).not.toContain("변경 사항");
	});

	it("바뀐 곳이 있으면 수를 보이고 저장이 열린다", () => {
		const html = renderToStaticMarkup(page(2));
		expect(html).toContain("변경 사항 2");
		expect(html).not.toContain(' disabled=""');
	});
});
