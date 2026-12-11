// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { markup, mount } from "../test/dom.ts";
import { TabLink, TabLinks, Tabs, TabsContent, TabsList, TabsTrigger } from "./tabs.tsx";

let cleanup: (() => void) | undefined;
afterEach(() => {
	cleanup?.();
	cleanup = undefined;
});

describe("Tabs", () => {
	it("Base UI tab selection wires trigger to its panel", () => {
		const view = mount(
			<Tabs defaultValue="ko">
				<TabsList aria-label="언어">
					<TabsTrigger value="ko">한국어</TabsTrigger>
					<TabsTrigger value="en">English</TabsTrigger>
				</TabsList>
				<TabsContent value="ko">본문</TabsContent>
				<TabsContent value="en">English body</TabsContent>
			</Tabs>,
		);
		cleanup = view.unmount;
		const ko = view.container.querySelector('[role="tab"]');
		const panel = view.container.querySelector('[role="tabpanel"]');
		expect(ko?.getAttribute("aria-selected")).toBe("true");
		expect(ko?.getAttribute("aria-controls")).toBe(panel?.id);
	});

	it("counts and change dots carry their accessible meaning", () => {
		const html = markup(
			<Tabs defaultValue="all">
				<TabsList aria-label="전달">
					<TabsTrigger value="all" count={3} countLabel="실패 3개" countTone="warning">
						실패
					</TabsTrigger>
					<TabsTrigger value="ai" dot="proposal" dotLabel="어시스턴트 제안">
						요약
					</TabsTrigger>
				</TabsList>
			</Tabs>,
		);
		expect(html).toContain('data-toolbar-label="실패"');
		expect(html).toContain('<span class="mt-sr-only">실패 3개</span>');
		expect(html).toContain('data-tone="warning"');
		expect(html).toContain('<span class="mt-sr-only">어시스턴트 제안</span>');
	});

	it("page links mark the current destination and do not forward styling props", () => {
		const html = markup(
			<TabLinks>
				<TabLink href="/keys" current>
					API 키
				</TabLink>
			</TabLinks>,
		);
		expect(html).toContain('aria-current="page"');
		const bypass = { className: "outside", style: { color: "red" } } as object;
		expect(
			markup(
				<TabLinks {...bypass}>
					<TabLink href="/">설정</TabLink>
				</TabLinks>,
			),
		).not.toMatch(/outside|style=/);
	});

	it("들여쓰기(inset)는 bar 목록에만 붙고 line과 toolbar의 첫 탭은 시작선에 선다", () => {
		const css = readFileSync(join(import.meta.dirname, "tabs.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
		const insetSelectors = [...css.matchAll(/([^{}]+)\{[^}]*padding-inline/g)]
			.flatMap((match) => (match[1] ?? "").split(","))
			.map((selector) => selector.trim())
			.filter((selector) => selector.includes("data-inset"));
		expect(insetSelectors.length).toBeGreaterThan(0);
		for (const selector of insetSelectors) expect(selector).toContain('[data-variant="bar"]');
		expect(
			markup(
				<Tabs>
					<TabsList aria-label="보기" />
				</Tabs>,
			),
		).toContain('data-inset="panel"');
	});
});
