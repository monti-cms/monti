import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
	Banner,
	BulkActionBar,
	ConfirmDialog,
	EmptyState,
	FloatingPanel,
	LocaleBadge,
	SearchInput,
	Sidebar,
	SidebarGroup,
	SidebarItem,
	Toast,
} from "./index.ts";

describe("Banner", () => {
	it("오류는 alert로, 안내는 status로 선다", () => {
		expect(renderToStaticMarkup(<Banner tone="error">실패</Banner>)).toContain('role="alert"');
		expect(renderToStaticMarkup(<Banner>안내</Banner>)).toContain('role="status"');
	});
});

describe("EmptyState", () => {
	it("제목, 설명, 버튼을 단계 1 카드에 담는다", () => {
		const html = renderToStaticMarkup(
			<EmptyState title="글이 없어요" description="첫 글을 써 보세요" action={<b>쓰기</b>} />,
		);
		expect(html).toContain('data-level="1"');
		expect(html).toContain("글이 없어요");
		expect(html).toContain("첫 글을 써 보세요");
		expect(html).toContain("쓰기");
	});

	it("설명이 없으면 설명 줄을 만들지 않는다", () => {
		expect(renderToStaticMarkup(<EmptyState title="비어 있음" />)).not.toContain('data-slot="empty-description"');
	});
});

describe("ConfirmDialog", () => {
	it("닫혀 있으면 아무것도 그리지 않는다", () => {
		expect(
			renderToStaticMarkup(<ConfirmDialog open={false} title="지울까요?" confirmLabel="지우기" onConfirm={() => {}} />),
		).toBe("");
	});
});

describe("Toast", () => {
	it("떠 있는 면(단계 2)으로 서고 조용히 알린다", () => {
		const html = renderToStaticMarkup(<Toast>저장했어요</Toast>);
		expect(html).toContain('role="status"');
		expect(html).toContain('aria-live="polite"');
		expect(html).toContain('data-monti-level="2"');
	});
});

describe("Sidebar", () => {
	it("단계 1 패널에 로고, 접기 버튼, 지금 보는 항목을 표시한다", () => {
		const html = renderToStaticMarkup(
			<Sidebar siteName="Monti 블로그" onToggle={() => {}} footer={<span>테마</span>}>
				<SidebarGroup label="콘텐츠">
					<SidebarItem active count={26}>
						글
					</SidebarItem>
					<SidebarItem depth={1}>안내</SidebarItem>
				</SidebarGroup>
			</Sidebar>,
		);
		expect(html).toContain('data-monti-level="1"');
		expect(html).toContain('data-monti-brand="logo"');
		expect(html).toContain('aria-label="사이드바 접기"');
		expect(html.match(/aria-current="page"/g)?.length).toBe(1);
		expect(html).toContain('data-depth="1"');
		expect(html).toContain("테마");
	});
});

describe("SearchInput", () => {
	it("값이 있을 때만 지우기 버튼이 선다", () => {
		const props = { onValueChange: () => {}, placeholder: "글 찾기" };
		expect(renderToStaticMarkup(<SearchInput {...props} value="" />)).not.toContain('aria-label="지우기"');
		expect(renderToStaticMarkup(<SearchInput {...props} value="api" />)).toContain('aria-label="지우기"');
	});

	it("고르기 칸을 칸 안에 함께 둔다", () => {
		const html = renderToStaticMarkup(<SearchInput value="" onValueChange={() => {}} filters={<b>전체</b>} />);
		expect(html).toContain("<b>전체</b>");
	});
});

describe("BulkActionBar", () => {
	it("고른 수와 선택 해제를 단계 2 막대에 담는다", () => {
		const html = renderToStaticMarkup(
			<BulkActionBar count={3} onClear={() => {}}>
				<button type="button">발행</button>
			</BulkActionBar>,
		);
		expect(html).toContain('data-monti-level="2"');
		expect(html).toContain("3개 선택");
		expect(html).toContain("선택 해제");
	});

	it("고른 것이 없으면 숨는다", () => {
		expect(
			renderToStaticMarkup(
				<BulkActionBar count={0} onClear={() => {}}>
					발행
				</BulkActionBar>,
			),
		).toBe("");
	});
});

describe("LocaleBadge", () => {
	it("고친 언어에 상태와 읽히는 낱말을 붙인다", () => {
		const html = renderToStaticMarkup(<LocaleBadge locales={[{ code: "ko", status: "changed" }, { code: "ja" }]} />);
		expect(html.match(/data-status="changed"/g)?.length).toBe(1);
		expect(html).toContain("바뀜");
		expect(html).toContain("ja");
	});

	it("max를 넘는 언어는 +N으로 줄인다", () => {
		const html = renderToStaticMarkup(
			<LocaleBadge max={2} locales={[{ code: "KO" }, { code: "EN" }, { code: "JA" }]} />,
		);
		expect(html).toContain("+1");
		expect(html).not.toContain("JA");
	});
});

describe("FloatingPanel", () => {
	it("제목도 버튼도 없으면 머리 줄 없이 본문만 선다", () => {
		const html = renderToStaticMarkup(<FloatingPanel>본문</FloatingPanel>);
		expect(html).toContain('data-slot="floating-panel-body"');
		expect(html).not.toContain('data-slot="floating-panel-header"');
	});

	it("onClose가 있으면 닫기 버튼이 선다", () => {
		expect(renderToStaticMarkup(<FloatingPanel onClose={() => {}}>본문</FloatingPanel>)).toContain('aria-label="닫기"');
	});
});
