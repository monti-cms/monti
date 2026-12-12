import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AiText, Card, Checkbox, Chip, Switch, Table, TableHead, TableHeader, TableRow } from "../index.ts";

describe("Card", () => {
	it("단계를 data-level과 data-monti-level로 단다", () => {
		const html = renderToStaticMarkup(<Card level={2}>a</Card>);
		expect(html).toContain('data-level="2"');
		expect(html).toContain('data-monti-level="2"');
	});

	it("기본은 단계 1이다", () => {
		expect(renderToStaticMarkup(<Card>a</Card>)).toContain('data-level="1"');
	});
});

describe("Chip", () => {
	it("ai이면 말랑별이 앞에 선다", () => {
		const html = renderToStaticMarkup(<Chip ai>값</Chip>);
		expect(html.indexOf('data-slot="ai-mark"')).toBeGreaterThan(-1);
		expect(html.indexOf('data-slot="ai-mark"')).toBeLessThan(html.indexOf("값"));
	});

	it("ai가 아니면 말랑별이 없다", () => {
		expect(renderToStaticMarkup(<Chip>값</Chip>)).not.toContain('data-slot="ai-mark"');
	});

	it("onRemove가 있으면 지우기 버튼이 선다", () => {
		expect(renderToStaticMarkup(<Chip onRemove={() => {}}>값</Chip>)).toContain('aria-label="지우기"');
	});
});

describe("AI가 바꾼 값", () => {
	it("체크박스와 스위치는 컨트롤에 data-ai를 달고 말랑별을 두지 않는다", () => {
		for (const html of [
			renderToStaticMarkup(<Checkbox label="공개" ai />),
			renderToStaticMarkup(<Switch label="공개" ai />),
		]) {
			expect(html).toContain('data-ai="true"');
			expect(html).not.toContain('data-slot="ai-mark"');
		}
	});

	it("AiText는 값 글자만 감싼다", () => {
		expect(renderToStaticMarkup(<AiText>값</AiText>)).toBe(
			'<span data-slot="ai-text" data-ai="true" class="text-ai-text">값</span>',
		);
	});
});

describe("Table", () => {
	it("fixed 레이아웃에서 비율 폭 · 열 너비 조절 손잡이 · 순서 바꾸기 속성을 단다", () => {
		const html = renderToStaticMarkup(
			<Table layout="fixed" fixedColumnsWidth={88}>
				<TableHeader>
					<TableRow>
						<TableHead
							widthPercent={40}
							onResize={() => {}}
							resizeLabel="제목 열 너비 조절"
							reorderable
							dropSide="start"
						>
							제목
						</TableHead>
					</TableRow>
				</TableHeader>
			</Table>,
		);
		expect(html).toContain('data-layout="fixed"');
		expect(html).toContain("--table-fixed-px:88px");
		expect(html).toContain("calc((100% - var(--table-fixed-px, 0px)) * 0.4)");
		expect(html).toContain('draggable="true"');
		expect(html).toContain('data-drop="start"');
		expect(html).toContain('data-slot="table-resize-handle"');
		expect(html).toContain('aria-label="제목 열 너비 조절"');
	});
});
