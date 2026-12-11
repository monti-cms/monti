// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { markup } from "../test/dom.ts";
import { Box, Grid, Inline, Stack } from "./layout.tsx";

describe("배치 부품", () => {
	it("Box는 배치 토큰을 쓰고 className/style 속성을 버린다", () => {
		const bypass = { className: "outside", style: { color: "red" } } as object;
		const html = markup(
			<Box padding={16} background="tool" border="all" radius="lg" {...bypass} aria-label="상자">
				내용
			</Box>,
		);
		expect(html).toContain('data-padding="16"');
		expect(html).toContain('data-background="tool"');
		expect(html).toContain('aria-label="상자"');
		expect(html).not.toMatch(/outside|style=/);
	});

	it("Stack, Inline, Grid는 의미 있는 배치 선택지만 드러낸다", () => {
		expect(
			markup(
				<Stack direction="row" gap={8} align="center">
					행
				</Stack>,
			),
		).toContain('data-direction="row" data-gap="8" data-align="center"');
		expect(markup(<Inline gap={4}>인라인</Inline>)).toContain('data-direction="row"');
		expect(
			markup(
				<Grid columns="tiles" dense responsive={false}>
					타일
				</Grid>,
			),
		).toContain('data-columns="tiles" data-gap="12" data-dense="true" data-align="stretch"');
	});
});
