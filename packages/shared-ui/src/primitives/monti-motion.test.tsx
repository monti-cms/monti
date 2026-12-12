import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MontiMotion, ThinkingIndicator } from "../index.ts";

describe("MontiMotion", () => {
	it("서버에서는 멈춘 로고를 그리고 Lottie를 싣지 않는다", () => {
		const html = renderToStaticMarkup(<MontiMotion state="idle" label="Monti" />);
		expect(html).toContain('data-monti-brand="logo"');
		expect(html).toContain('aria-label="Monti"');
		expect(html).not.toContain("<g clip-path");
	});

	it("eyes는 멈춘 눈을 그린다", () => {
		expect(renderToStaticMarkup(<MontiMotion variant="eyes" state="thinking" />)).toContain('data-monti-brand="eyes"');
	});
});

describe("ThinkingIndicator", () => {
	it("글자가 없으면 생각하는 중이 화면 읽기 프로그램에만 읽힌다", () => {
		const html = renderToStaticMarkup(<ThinkingIndicator />);
		expect(html).toMatch(/^<output/);
		expect(html).toContain('<span class="sr-only">생각하는 중</span>');
	});
});
