// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { Settings } from "../icons.ts";
import { markup } from "../test/dom.ts";
import { ErrorBox } from "./error-box.tsx";
import { ErrorNote } from "./error-note.tsx";
import { Icon } from "./icon.tsx";
import { Heading, Text } from "./text.tsx";

describe("글자와 아이콘 부품", () => {
	it("Text는 바깥 역할을 따르고 의미 색과 자르기를 드러낸다", () => {
		const html = markup(
			<Text variant="caption" tone="muted">
				<Text>상속 글자</Text>
				<Text truncate>spring-long-value</Text>
			</Text>,
		);
		expect(html).toContain('data-variant="caption" data-tone="muted"');
		expect(html).toContain('title="spring-long-value"');
	});

	it("Heading은 제목 요소를 쓰고 Icon은 이름이 있을 때만 읽힌다", () => {
		expect(
			markup(
				<Heading as="h1" variant="page">
					제목
				</Heading>,
			),
		).toContain("<h1");
		expect(markup(<Icon icon={Settings} />)).toContain('aria-hidden="true"');
		expect(markup(<Icon icon={Settings} label="설정" />)).toContain('aria-label="설정" role="img"');
	});

	it("오류 부품은 경고로 알린다", () => {
		expect(markup(<ErrorBox>오류</ErrorBox>)).toContain('role="alert"');
		expect(markup(<ErrorNote title="실패">원인</ErrorNote>)).toContain('class="mt-error-note" role="alert"');
	});
});
