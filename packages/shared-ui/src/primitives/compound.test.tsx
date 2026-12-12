import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
	Button,
	Kbd,
	MenuItem,
	MontiEyes,
	MontiLogo,
	Popover,
	ProgressBar,
	SecretInput,
	SegmentedControl,
	SplitButton,
	StatusDot,
} from "../index.ts";

describe("SplitButton", () => {
	it("기본 실행 버튼과 이름 붙은 메뉴 버튼이 따로 선다", () => {
		const html = renderToStaticMarkup(
			<SplitButton menu={<MenuItem>템플릿으로 시작하기</MenuItem>} menuLabel="더 많은 만들기 방법">
				새 글
			</SplitButton>,
		);
		expect(html.match(/<button/g)?.length).toBe(2);
		expect(html).toContain('aria-label="더 많은 만들기 방법"');
		expect(html).toContain('aria-haspopup="menu"');
	});
});

describe("SecretInput", () => {
	it("값을 가리고 칸 안에 눌리지 않은 보기 버튼을 둔다", () => {
		const html = renderToStaticMarkup(<SecretInput defaultValue="sk-1234" />);
		expect(html).toContain('type="password"');
		expect(html).toContain('aria-label="값 보기"');
		expect(html).toContain('aria-pressed="false"');
	});

	it("ai이면 칸에 data-ai가 붙는다", () => {
		expect(renderToStaticMarkup(<SecretInput ai />)).toContain('data-ai="true"');
	});
});

describe("SegmentedControl", () => {
	it("radiogroup 안에서 고른 칸 하나만 켜진다", () => {
		const html = renderToStaticMarkup(
			<SegmentedControl
				aria-label="테마"
				defaultValue="light"
				options={[
					{ value: "system", label: "시스템" },
					{ value: "light", label: "밝게" },
					{ value: "dark", label: "어둡게" },
				]}
			/>,
		);
		expect(html).toContain('role="radiogroup"');
		expect(html.match(/aria-checked="true"/g)?.length).toBe(1);
	});
});

describe("StatusDot", () => {
	it("점과 함께 상태 단어를 쓴다", () => {
		const html = renderToStaticMarkup(<StatusDot status="changed" />);
		expect(html).toContain('data-status="changed"');
		expect(html).toContain("바뀜");
	});
});

describe("Kbd", () => {
	it("키 하나를 kbd로 감싼다", () => {
		expect(renderToStaticMarkup(<Kbd>K</Kbd>)).toMatch(/^<kbd[^>]*>K<\/kbd>$/);
	});
});

describe("ProgressBar", () => {
	it("progressbar로 서고 현재 값을 알린다", () => {
		const html = renderToStaticMarkup(<ProgressBar value={60} aria-label="올리는 중" />);
		expect(html).toContain('role="progressbar"');
		expect(html).toContain('aria-valuenow="60"');
		expect(html).toContain('aria-label="올리는 중"');
	});
});

describe("Popover", () => {
	it("닫혀 있을 때는 트리거만 서고 펼침 상태를 알린다", () => {
		const html = renderToStaticMarkup(
			<Popover trigger={<Button>링크</Button>} title="링크">
				내용
			</Popover>,
		);
		expect(html).toContain('aria-expanded="false"');
		expect(html).not.toContain("내용");
	});
});

describe("MontiLogo", () => {
	it("이름이 없으면 장식으로 숨기고, 크기마다 원본 비율의 높이로 선다", () => {
		const html = renderToStaticMarkup(<MontiLogo size="sm" />);
		expect(html).toContain('aria-hidden="true"');
		expect(html).toContain('height="20"');
		expect(html).toContain('width="33.1"');
	});

	it("이름이 있으면 img로 서고 title을 단다", () => {
		const html = renderToStaticMarkup(<MontiLogo label="Monti" />);
		expect(html).toContain('role="img"');
		expect(html).toContain("<title>Monti</title>");
	});
});

describe("MontiEyes", () => {
	it("다홍 원 위에 두 눈을 정사각으로 그린다", () => {
		const html = renderToStaticMarkup(<MontiEyes size="lg" />);
		expect(html).toContain('width="48"');
		expect(html).toContain('height="48"');
		expect(html).toContain('fill="var(--monti-brand-eye)"');
	});
});
