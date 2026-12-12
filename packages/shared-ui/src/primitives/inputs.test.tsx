import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Button, Field, Input, Select, Textarea } from "../index.ts";

describe("Button", () => {
	it("기본은 보통 크기의 보조 버튼이다", () => {
		const html = renderToStaticMarkup(<Button>저장</Button>);
		expect(html).toContain('data-variant="secondary"');
		expect(html).toContain('data-size="md"');
		expect(html).toContain('type="button"');
	});

	it("loading이면 돌고 있는 표시가 서고 눌리지 않는다", () => {
		const html = renderToStaticMarkup(<Button loading>저장</Button>);
		expect(html).toContain('data-slot="spinner"');
		expect(html).toContain('disabled=""');
		expect(html).toContain('aria-busy="true"');
	});

	it("아이콘만 있는 버튼은 표시를 단다", () => {
		expect(renderToStaticMarkup(<Button iconOnly aria-label="설정" />)).toContain('data-icon-only="true"');
	});
});

describe("Input, Textarea", () => {
	it("ai이면 data-ai가 붙는다", () => {
		expect(renderToStaticMarkup(<Input ai defaultValue="a" />)).toContain('data-ai="true"');
		expect(renderToStaticMarkup(<Textarea ai />)).toContain('data-ai="true"');
	});

	it("ai가 아니면 붙지 않는다", () => {
		expect(renderToStaticMarkup(<Input defaultValue="a" />)).not.toContain('data-ai="true"');
	});
});

describe("Field", () => {
	it("오류가 있으면 도움말 대신 오류 문구를 보인다", () => {
		const html = renderToStaticMarkup(
			<Field label="주소" help="도움말" error="이미 있음">
				<Input />
			</Field>,
		);
		expect(html).toContain("이미 있음");
		expect(html).not.toContain("도움말");
	});
});

describe("Select", () => {
	it("고른 값의 라벨을 접힌 칸에 보인다", () => {
		const html = renderToStaticMarkup(<Select options={[{ value: "ko", label: "한국어" }]} defaultValue="ko" />);
		expect(html).toContain("한국어");
	});

	it("값이 없으면 안내 문구를 보인다", () => {
		const html = renderToStaticMarkup(<Select options={[]} placeholder="고르기" />);
		expect(html).toContain("고르기");
	});
});
