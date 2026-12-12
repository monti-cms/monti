import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Banner, ConfirmDialog, EmptyState, ToastProvider } from "../index.ts";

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
		expect(renderToStaticMarkup(<EmptyState title="비어 있음" />)).not.toContain("monti-empty-description");
	});
});

describe("ConfirmDialog", () => {
	it("닫혀 있으면 아무것도 그리지 않는다", () => {
		expect(
			renderToStaticMarkup(<ConfirmDialog open={false} title="지울까요?" confirmLabel="지우기" onConfirm={() => {}} />),
		).toBe("");
	});
});

describe("ToastProvider", () => {
	it("아이를 그대로 그린다", () => {
		expect(renderToStaticMarkup(<ToastProvider>안녕</ToastProvider>)).toContain("안녕");
	});
});
