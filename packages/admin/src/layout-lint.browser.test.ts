import { afterEach, describe, expect, it } from "vitest";
import { analyzeLayout, assertLayoutClean } from "../.storybook/layout-lint.ts";

let root: HTMLDivElement | null = null;

function mount(html: string): HTMLDivElement {
	root = document.createElement("div");
	root.innerHTML = html;
	document.body.appendChild(root);
	return root;
}

afterEach(() => {
	root?.remove();
	root = null;
});

describe("런타임 레이아웃 린트 (Chromium)", () => {
	it("정상 레이아웃과 말줄임표·의도적 스크롤 컨테이너는 통과한다", () => {
		const el = mount(`
			<div style="width: 300px; padding: 16px; font-family: sans-serif; font-size: 14px; line-height: 1.5;">
				<p style="margin: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; width: 120px;">
					아주아주아주아주아주긴제목텍스트가말줄임표로처리된다
				</p>
				<div style="width: 120px; overflow-x: auto; white-space: nowrap;">
					<span style="display: inline-block; width: 320px;">스크롤 영역</span>
				</div>
			</div>
		`);
		expect(analyzeLayout(el)).toEqual([]);
	});

	it("의도치 않은 가로 넘침과 세로 잘림을 탐지한다", () => {
		const el = mount(`
			<div style="width: 120px; padding: 8px;">
				<div style="width: 100px; white-space: nowrap;">
					<span style="display: inline-block; width: 240px;">넘치는텍스트</span>
				</div>
				<div style="width: 100px; height: 20px; overflow: hidden; line-height: 20px;">
					첫째 줄<br/>둘째 줄<br/>셋째 줄
				</div>
			</div>
		`);
		const issues = analyzeLayout(el);
		expect(issues.some((i) => i.type === "horizontal-overflow")).toBe(true);
		expect(issues.some((i) => i.type === "vertical-clip")).toBe(true);
	});

	it("페이지 레이아웃은 4px 그리드를 강제하고, data-slot 내부만 2px·동심원 보정을 허용한다", () => {
		const uiAllowed = mount(`
			<div style="padding: 16px;">
				<div data-slot="segmented-control" style="padding: 3px;">
					<span data-slot="button" style="padding: 6px 10px;">항목</span>
				</div>
			</div>
		`);
		expect(analyzeLayout(uiAllowed)).toEqual([]);

		root?.remove();
		const pageViolation = mount(`<div style="padding: 10px;">페이지 여백</div>`);
		const issues = analyzeLayout(pageViolation);
		expect(issues.some((i) => i.type === "off-grid-spacing" && i.message.includes("4px"))).toBe(true);
	});

	it("클릭 영역 검사는 ::after 확장 히트 영역을 인정하고 24px 미만만 잡는다", () => {
		const styleEl = document.createElement("style");
		styleEl.textContent = `
			.hit-btn { position: relative; width: 16px; height: 16px; padding: 0; border: 0; }
			.hit-btn::after { content: ""; position: absolute; inset: -6px; }
			.tiny-btn { width: 16px; height: 16px; padding: 0; border: 0; }
		`;
		const el = mount(`<button class="hit-btn" aria-label="확장됨"></button>`);
		el.appendChild(styleEl);
		expect(analyzeLayout(el)).toEqual([]);

		root?.remove();
		const elBad = mount(`<button class="tiny-btn" aria-label="작음"></button>`);
		elBad.appendChild(styleEl.cloneNode(true));
		const issues = analyzeLayout(elBad);
		expect(issues.some((i) => i.type === "small-touch-target")).toBe(true);
	});

	it("그리드 이탈 여백 · 좁은 행간 · 글자 크기 난립을 탐지한다", () => {
		const el = mount(`
			<div style="padding: 13px; width: 200px; font-family: sans-serif;">
				<p style="font-size: 16px; line-height: 1.0;">
					여러 줄로 감겨서 읽혀야 하는 긴 본문 문장인데 행간이 너무 좁아서 줄끼리 겹쳐 보인다.
				</p>
				<span style="font-size: 11px;">a</span>
				<span style="font-size: 12px;">b</span>
				<span style="font-size: 13px;">c</span>
				<span style="font-size: 14px;">d</span>
				<span style="font-size: 15px;">e</span>
				<span style="font-size: 18px;">f</span>
			</div>
		`);
		const issues = analyzeLayout(el);
		expect(issues.some((i) => i.type === "off-grid-spacing")).toBe(true);
		expect(issues.some((i) => i.type === "tight-line-height")).toBe(true);
		expect(issues.some((i) => i.type === "font-size-variance")).toBe(true);
		expect(() => assertLayoutClean(el)).toThrow(/레이아웃 린트 위반/);
	});
});
