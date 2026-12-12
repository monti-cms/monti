import { FileText } from "lucide-react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Segmented, Sidebar, SidebarItem, SidebarSection, TopBar } from "../index.ts";

describe("Sidebar", () => {
	it("로고는 머리줄에 한 번만 선다", () => {
		const html = renderToStaticMarkup(
			<Sidebar title="Monti 블로그">
				<SidebarSection label="콘텐츠">
					<SidebarItem icon={FileText} current count={3}>
						글
					</SidebarItem>
				</SidebarSection>
			</Sidebar>,
		);
		expect(html.match(/monti-logo/g)?.length).toBe(1);
		expect(html).toContain('aria-current="page"');
		expect(html).toContain("monti-nav-count");
	});

	it("아래 폴더 항목은 아이콘이 없다", () => {
		const html = renderToStaticMarkup(
			<SidebarItem depth={1} count={4}>
				안내
			</SidebarItem>,
		);
		expect(html).not.toContain("monti-icon");
		expect(html).toContain('data-depth="1"');
	});
});

describe("TopBar", () => {
	it("고른 버전의 이름을 보인다", () => {
		const html = renderToStaticMarkup(
			<TopBar
				backLabel="글 목록"
				title="제목"
				version={{ value: "draft", options: [{ value: "draft", label: "초안" }] }}
				savedLabel="2분 전에 저장함"
				onPublish={() => {}}
			/>,
		);
		expect(html).toContain("초안");
		expect(html).toContain("2분 전에 저장함");
		expect(html).toContain("발행하기");
	});

	it("발행본(읽기 전용)에는 저장 · 발행하기를 두지 않는다", () => {
		const html = renderToStaticMarkup(<TopBar backLabel="b" title="t" />);
		expect(html).not.toContain("발행하기");
		expect(html).not.toContain("저장");
	});

	it("글 설정이 열려 있으면 눌린 상태로 표시한다", () => {
		expect(renderToStaticMarkup(<TopBar backLabel="b" title="t" settingsOpen />)).toContain('data-pressed="true"');
	});
});

describe("Segmented", () => {
	it("고른 칸만 눌린 상태다", () => {
		const html = renderToStaticMarkup(
			<Segmented
				aria-label="테마"
				value="a"
				options={[
					{ value: "a", label: "가" },
					{ value: "b", label: "나" },
				]}
			/>,
		);
		expect(html.match(/data-pressed/g)?.length).toBe(1);
	});
});
