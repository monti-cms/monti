import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, it } from "node:test";
import { checkDesignLint } from "./design-lint.mjs";

const dirs = [];

function createFixture(files) {
	const root = mkdtempSync(path.join(tmpdir(), "monti-design-lint-"));
	dirs.push(root);
	for (const [rel, content] of Object.entries(files)) {
		const full = path.join(root, rel);
		mkdirSync(path.dirname(full), { recursive: true });
		writeFileSync(full, content, "utf8");
	}
	return root;
}

afterEach(() => {
	while (dirs.length > 0) rmSync(dirs.pop(), { recursive: true, force: true });
});

describe("정적 디자인 린트 (packages/admin/src)", () => {
	it("Monti 레이아웃 · 타이포 토큰 · 구조 크기 · 변형 선택자는 통과한다", () => {
		const root = createFixture({
			"packages/admin/src/pages/list/view.tsx": `
				import { Button, Input } from "@monti-cms/ui";
				const cls = cn("grid-cols-[240px_1fr] max-w-[680px] min-w-[200px]", "group/tile w-2/3 group-hover/tile:opacity-100 [&>svg]:size-4");
				export function View() {
					return (
						<div className={cls} style={{ color: "var(--monti-ink)", width: "100%", margin: 0, "--col-w": "240px" }}>
							<div className="p-4 text-ink text-type-label font-semibold tabular-nums truncate" />
							<input type="file" className="hidden" />
							<Input />
							<Button>저장</Button>
						</div>
					);
				}
			`,
			"packages/admin/src/shared/ui/reading.css": `
				/* 주석 속 #ff0000 은 무시한다 */
				.ma-reading pre { color: var(--monti-ink); background: var(--monti-frame); border-radius: var(--monti-corner-control); font-size: var(--monti-text-label-size); }
			`,
			"packages/admin/src/styles.css": `
				/* 엔트리 스타일 */
				@import "@monti-cms/ui/theme.css";
				@source ".";
			`,
		});
		assert.deepEqual(checkDesignLint(root), []);
	});

	it("임의 속성(`[속성:값]`)은 페인팅이면 토큰 값이어도, 토큰 속성이면 토큰이 아닐 때 차단한다", () => {
		const blocked = [
			"[background:var(--monti-fill)]",
			"hover:[background-color:transparent]",
			"[border-radius:8px]",
			"[border-top-left-radius:var(--monti-corner-mark)]",
			"[&>svg]:[outline:none]",
			"[line-height:1.4]",
			"[-webkit-backdrop-filter:none]",
			"[BACKGROUND:none]",
			"![border:0]",
			"[border:0]!",
			"[css-text:x]",
			"[padding:13px]",
			"[padding:var(--monti-a)_4px]",
			"[margin:0_4px]",
			"[color:red]",
			"[z-index:999]",
			"[--card-tint:#ff0000]",
			"[scrollbar-color:#111_transparent]",
		];
		for (const token of blocked) {
			const root = createFixture({
				"packages/admin/src/pages/list/bad.tsx": `export const Bad = () => <div className="flex ${token}" />;`,
			});
			const problems = checkDesignLint(root);
			assert.equal(problems.length, 1, `${token}\n${problems.join("\n")}`);
			assert.ok(problems[0].includes(token), problems[0]);
		}
	});

	it("그림자 임의 속성은 그림자 규칙이 한 번만 알린다", () => {
		const root = createFixture({
			"packages/admin/src/pages/list/bad.tsx": `export const Bad = () => <div className="[box-shadow:none]" />;`,
		});
		const problems = checkDesignLint(root);
		assert.equal(problems.length, 1, problems.join("\n"));
		assert.ok(problems[0].includes("shadow-float"), problems[0]);
	});

	it("className 밖의 상수에 담은 임의 속성도 차단한다", () => {
		const root = createFixture({
			"packages/admin/src/pages/list/bad.tsx": `const TILE = "flex [background:var(--monti-fill)]"; export const Bad = () => <div className={TILE} />;`,
		});
		assert.equal(checkDesignLint(root).length, 1);
	});

	it("토큰 값 · 초기화 값 · 구조 속성의 임의 속성과 속성 선택자는 통과한다", () => {
		const root = createFixture({
			"packages/admin/src/pages/list/ok.tsx": `
				const picked = document.querySelector('[data-state=open]');
				const link = document.querySelector('[href^="https://example.dev"]');
				export const Ok = () => (
					<div className="[color:var(--monti-ink)] [padding:0] [fill:none] [gap:var(_--monti-gap_)] [--col-w:240px] [grid-area:1/1] [scrollbar-gutter:stable] data-[state=open]:[z-index:0]" />
				);
			`,
		});
		assert.deepEqual(checkDesignLint(root), []);
	});

	it("지운 줄무늬 토큰(`row-stripe`)을 클래스와 CSS 변수 이름으로 다시 쓰지 못한다", () => {
		const root = createFixture({
			"packages/ui/src/components/ui/table.tsx": `export const Row = () => <tr className="bg-row-stripe hover:bg-row-hover" />;`,
			"packages/ui/styles/theme.css":
				":root { --monti-row-stripe: var(--monti-sand-96); --color-row-stripe: var(--monti-row-stripe); --monti-row-hover: var(--monti-sand-92); }",
		});
		const problems = checkDesignLint(root);
		assert.ok(problems.length >= 2, problems.join("\n"));
		assert.ok(
			problems.every((problem) => problem.includes("row-stripe")),
			problems.join("\n"),
		);
	});

	it("Tailwind 임의 색상 · 간격 · 타이포 · 모서리 · 그림자 · z-index를 차단한다", () => {
		const root = createFixture({
			"packages/admin/src/pages/list/bad.tsx": `
				export function Bad({ active }: { active: boolean }) {
					const extra = cn("gap-[7px]", active && "shadow-[0_2px_8px_rgba(0,0,0,0.1)]");
					return (
						<div className="hover:bg-[#f5f5f5] text-[13px] rounded-[6px] p-[13px] z-[999] [color:#111]">
							<span className={extra} />
						</div>
					);
				}
			`,
		});
		const problems = checkDesignLint(root);
		assert.equal(problems.length, 8, problems.join("\n"));
		assert.ok(problems.some((p) => p.includes("hover:bg-[#f5f5f5]")));
		assert.ok(problems.some((p) => p.includes("text-[13px]")));
		assert.ok(problems.some((p) => p.includes("rounded-[6px]")));
		assert.ok(problems.some((p) => p.includes("p-[13px]")));
		assert.ok(problems.some((p) => p.includes("z-[999]")));
		assert.ok(problems.some((p) => p.includes("[color:#111]")));
		assert.ok(problems.some((p) => p.includes("gap-[7px]")));
		assert.ok(problems.some((p) => p.includes("shadow-[0_2px_8px_rgba(0,0,0,0.1)]")));
	});

	it("JSX 인라인 style 생값과 생 색상을 차단한다", () => {
		const root = createFixture({
			"packages/admin/src/pages/list/inline.tsx": `
				export function Inline() {
					return (
						<div style={{ color: "#333", padding: 14, borderRadius: "6px", border: "1px solid rgb(0, 0, 0)" }} />
					);
				}
			`,
		});
		const problems = checkDesignLint(root);
		assert.equal(problems.length, 4, problems.join("\n"));
		assert.ok(problems.some((p) => p.includes("color")));
		assert.ok(problems.some((p) => p.includes("padding")));
		assert.ok(problems.some((p) => p.includes("borderRadius")));
		assert.ok(problems.some((p) => p.includes("border")));
	});

	it("생 HTML button · input · select · textarea 우회를 차단한다", () => {
		const root = createFixture({
			"packages/admin/src/pages/list/raw.tsx": `
				export function Raw() {
					return (
						<div>
							<button type="button">클릭</button>
							<input type="text" />
							<select><option>a</option></select>
							<textarea />
						</div>
					);
				}
			`,
		});
		const problems = checkDesignLint(root);
		assert.equal(problems.length, 4, problems.join("\n"));
		assert.ok(problems.some((p) => p.includes("<button>")));
		assert.ok(problems.some((p) => p.includes("<input>")));
		assert.ok(problems.some((p) => p.includes("<select>")));
		assert.ok(problems.some((p) => p.includes("<textarea>")));
	});

	it("CSS 파일의 생 색상을 차단한다", () => {
		const root = createFixture({
			"packages/admin/src/shared/ui/reading.css": `
				.a { color: #123456; }
				.b { background: rgba(0, 0, 0, 0.5); }
			`,
		});
		const problems = checkDesignLint(root);
		assert.equal(problems.length, 2, problems.join("\n"));
	});

	it("음수 마진 유틸리티(-ms-*, -mx-*, -mt-* 등)를 차단한다", () => {
		const root = createFixture({
			"packages/admin/src/pages/list/neg-margin.tsx": `
				export function NegMargin() {
					return (
						<div className="-ms-1.5 hover:-mt-1 -mx-2 ms-2 mt-4 -m-0">
							<span className="-me-2" />
						</div>
					);
				}
			`,
		});
		const problems = checkDesignLint(root);
		assert.equal(problems.length, 4, problems.join("\n"));
		assert.ok(problems.some((p) => p.includes("-ms-1.5")));
		assert.ok(problems.some((p) => p.includes("hover:-mt-1")));
		assert.ok(problems.some((p) => p.includes("-mx-2")));
		assert.ok(problems.some((p) => p.includes("-me-2")));
	});

	it("음수 위치 오프셋 유틸리티(-start-*, -top-*, -inset-* 등)를 차단한다", () => {
		const root = createFixture({
			"packages/inbox/src/admin/ui/neg-inset.tsx": `
				export function NegInset() {
					return (
						<div className="-start-2 hover:-top-2 -inset-x-1 start-2 top-2 -top-0">
							<span className="-end-1 -bottom-2 -left-1 -right-1 -inset-2" />
						</div>
					);
				}
			`,
		});
		const problems = checkDesignLint(root);
		assert.equal(problems.length, 8, problems.join("\n"));
		assert.ok(problems.some((p) => p.includes("-start-2")));
		assert.ok(problems.some((p) => p.includes("hover:-top-2")));
		assert.ok(problems.some((p) => p.includes("-inset-x-1")));
		assert.ok(problems.some((p) => p.includes("-inset-2")));
	});

	it("지운 토큰 이름은 admin · ui 어디에 있어도(상수 · 스토리 · CSS 포함) 차단한다", () => {
		const root = createFixture({
			"packages/admin/src/pages/list/old.tsx": `
				const BOX = "rounded-xl shadow-card bg-surface-1 text-label border-border hover:rounded-s-lg";
				export const Old = () => <div data-monti-level="2" className="bg-primary-soft bg-status-published-bg" />;
			`,
			"packages/ui/src/patterns/old.stories.tsx": `export const S = () => <div className="rounded-4xl shadow-2 text-muted" />;`,
			"packages/ui/styles/theme.css": `:root { --monti-gray-50: #fff; --monti-radius-lg: 10px; --monti-divider: red; }`,
		});
		const problems = checkDesignLint(root).filter((p) => p.includes("지운 토큰"));
		const names = problems.map((p) => p.match(/지운 토큰 `([^`]+)`/)?.[1]).sort();
		assert.deepEqual(
			names,
			[
				"--monti-divider",
				"--monti-gray-50",
				"--monti-radius-lg",
				"primary-soft",
				"bg-surface-1",
				"border-border",
				"data-monti-level",
				"rounded-4xl",
				"rounded-s-lg",
				"rounded-xl",
				"shadow-2",
				"shadow-card",
				"status-published-bg",
				"text-label",
				"text-muted",
			].sort(),
			problems.join("\n"),
		);
	});

	it("지운 색 이름은 ring-offset · fill 클래스와 CSS 변수 선언 · 참조에서도 차단한다", () => {
		const root = createFixture({
			"packages/ui/src/primitives/eye.tsx": `export const E = () => <svg className="fill-brand-eye focus:ring-offset-muted hover:bg-danger-hover hover:bg-hover aria-expanded:bg-primary-hover bg-fill-hover bg-row-hover" />;`,
			"packages/ui/styles/theme.css": `:root { --radius-md: 8px; } .x { fill: var(--monti-brand-eye); }`,
		});
		const names = checkDesignLint(root)
			.filter((p) => p.includes("지운 토큰"))
			.map((p) => p.match(/지운 토큰 `([^`]+)`/)?.[1])
			.sort();
		assert.deepEqual(
			names,
			[
				"--monti-brand-eye",
				"--radius-md",
				"bg-danger-hover",
				"bg-hover",
				"bg-primary-hover",
				"fill-brand-eye",
				"ring-offset-muted",
			].sort(),
		);
	});

	it("원본(Base) 팔레트 · 글자 크기 토큰을 theme.css 밖에서 직접 참조하면 차단하고 theme.css 내부는 허용한다", () => {
		const root = createFixture({
			"packages/admin/src/pages/list/base-leak.tsx": `
				export const Leak = () => (
					<div className="bg-[var(--monti-navy-94)]" style={{ color: "var(--monti-sand-96)" }}>
						<span style={{ fontSize: "var(--monti-font-size-14)" }} />
					</div>
				);
			`,
			"packages/admin/src/shared/ui/reading.css": `
				.row { background: var(--monti-cream-96); line-height: var(--monti-font-line-20); }
			`,
			"packages/ui/src/primitives/badge.tsx": `export const B = () => <span style={{ color: "var(--monti-indigo-37)" }} />;`,
			"packages/ui/styles/theme.css": `
				:where(:root) {
					--monti-sand-96: oklch(0.96 0.005 85);
					--monti-frame: var(--monti-sand-96);
					--monti-font-size-14: 14px;
					--monti-text-body-size: var(--monti-font-size-14);
				}
			`,
		});
		const problems = checkDesignLint(root);
		const names = problems
			.map((p) => p.match(/원본\(Base\) 토큰 `([^`]+)`/)?.[1])
			.filter(Boolean)
			.sort();
		assert.deepEqual(
			names,
			[
				"--monti-cream-96",
				"--monti-font-line-20",
				"--monti-font-size-14",
				"--monti-indigo-37",
				"--monti-navy-94",
				"--monti-sand-96",
			].sort(),
			problems.join("\n"),
		);
		assert.equal(problems.length, 6, problems.join("\n"));
	});

	it("3층 부품(Component) 전용 토큰은 담당 부품 파일과 theme.css 밖에서 쓰면 차단한다", () => {
		const root = createFixture({
			"packages/ui/src/patterns/field-list.tsx": `export const F = () => <div className="hover:bg-row-hover data-selected:bg-row-selected bg-thumb text-ai-text" />;`,
			"packages/ui/src/components/ui/table.tsx": `export const T = () => <tr className="hover:bg-row-hover data-[state=selected]:bg-row-selected" />;`,
			"packages/ui/src/components/ui/switch.tsx": `export const S = () => <span className="bg-thumb" />;`,
			"packages/ui/src/patterns/suggestion.tsx": `export const G = () => <ins className="bg-ai-soft text-ai-text" />;`,
			"packages/ui/styles/theme.css": `:root { --monti-row-selected: var(--monti-cream-96); --monti-thumb: #fff; --monti-ai-fill: #fee; }`,
		});
		const problems = checkDesignLint(root).filter((p) => p.includes("부품(Component) 전용 토큰"));
		const tokens = problems.map((p) => p.match(/부품\(Component\) 전용 토큰 `([^`]+)`/)?.[1]).sort();
		assert.deepEqual(tokens, ["bg-row-hover", "bg-row-selected", "bg-thumb", "text-ai-text"], problems.join("\n"));
		assert.ok(problems.every((p) => p.startsWith("packages/ui/src/patterns/field-list.tsx:")));
	});

	it("흐림 · 그림자를 직접 만들면 admin · ui 어디서나 차단하고, 공용 유틸리티와 theme.css는 허용한다", () => {
		const allowed =
			"fade-bottom-8 scroll-fade-bottom scroll-fade-end shadow-float hover:shadow-float ring-2 ring-focus/40 transition-[border-color,box-shadow] slide-in-from-top-2 from-block";
		const root = createFixture({
			"packages/admin/src/pages/list/fade.tsx": `
				const BOX = "bg-linear-to-t hover:bg-radial bg-conic-180 bg-gradient-to-b mask-linear-45 mask-b-from-50% dark:mask-[url(#a)]";
				const SHADOW = "shadow-none group-hover:shadow-[0_0_1px_red] shadow-floating inset-shadow-sm drop-shadow-md text-shadow-lg";
				export const Fade = () => <div className={BOX} data-ok="${allowed}" />;
			`,
			"packages/admin/src/shared/ui/reading.css": `
				.a { background: linear-gradient(red, blue); box-shadow: none; }
				.b { mask-image: none; -webkit-mask: none; filter: drop-shadow(0 0 1px); transition: box-shadow 1s; }
			`,
			"packages/ui/src/patterns/fade.tsx": `export const F = () => <div className="${allowed}" style={{ boxShadow: "none", maskImage: "none" }} />;`,
			"packages/ui/styles/theme.css": `.x { mask: linear-gradient(black, transparent); box-shadow: none; }`,
		});
		const names = checkDesignLint(root)
			.map((p) => p.match(/(?:클래스|그라데이션|마스크|그림자) `([^`]+)`을 직접/)?.[1])
			.filter(Boolean)
			.sort();
		assert.deepEqual(
			names,
			[
				"bg-linear-to-t",
				"bg-radial",
				"bg-conic-180",
				"bg-gradient-to-b",
				"mask-linear-45",
				"mask-b-from-50%",
				"mask-[url(#a)]",
				"shadow-none",
				"shadow-[0_0_1px_red]",
				"shadow-floating",
				"inset-shadow-sm",
				"drop-shadow-md",
				"text-shadow-lg",
				"linear-gradient(",
				"box-shadow:",
				"mask-image:",
				"-webkit-mask:",
				"drop-shadow(",
				"boxShadow:",
				"maskImage:",
			].sort(),
		);
	});

	it("Portal로 띄우는 ui 부품의 z-40 · z-50만 차단한다", () => {
		const root = createFixture({
			"packages/ui/src/components/ui/menu.tsx": `export const M = () => <MenuPrimitive.Portal><div className="isolate z-50 data-open:z-40 z-10" /></MenuPrimitive.Portal>;`,
			"packages/ui/src/patterns/shell.tsx": `export const S = () => <div className="z-40" />;`,
		});
		const problems = checkDesignLint(root);
		assert.deepEqual(problems.map((p) => p.match(/떠 있는 판에 `([^`]+)`/)?.[1]).sort(), ["z-40", "z-50"]);
	});

	it("한글 조합 검사 사본을 차단하고 shared/lib/keyboard.ts는 허용한다", () => {
		const root = createFixture({
			"packages/admin/src/pages/list/search.tsx": `const onKey = (event) => { if (event.nativeEvent.isComposing || event.keyCode === 229) return; };`,
			"packages/admin/src/shared/lib/keyboard.ts": `export const isComposingKey = (event) => event.isComposing || event.keyCode === 229;`,
		});
		const problems = checkDesignLint(root);
		assert.equal(problems.length, 1);
		assert.match(problems[0], /^packages\/admin\/src\/pages\/list\/search\.tsx:1: 한글 조합 검사를 베끼지 마세요/);
	});

	it('인라인 <style> · createElement("style") · CSSStyleSheet 우회를 차단하고 등록된 예외 파일은 허용한다', () => {
		const root = createFixture({
			"packages/admin/src/pages/editor/bad-style.tsx": `
				export function Bad() {
					const el = document.createElement("style");
					const ns = document.createElementNS("http://www.w3.org/1999/xhtml", "STYLE");
					const sheet = new CSSStyleSheet();
					return <><style>{".x{}"}</style><div data-a={el} data-b={ns} data-c={sheet} /></>;
				}
			`,
			"packages/admin/src/fonts.ts": `export const s = document.createElement("style");`,
			"packages/admin/src/pages/editor/ui/use-row-align.ts": `export const s = document.createElement("style");`,
		});
		const problems = checkDesignLint(root);
		assert.equal(problems.length, 4, problems.join("\n"));
		assert.ok(problems.some((p) => p.includes('createElement("style")')));
		assert.ok(problems.some((p) => p.includes("CSSStyleSheet")));
		assert.ok(problems.some((p) => p.includes("`<style>`")));
	});

	it("비리터럴 JSX style · 전개 · 동적 차단 속성을 막고 --* CSS 변수 동적 값은 허용한다", () => {
		const root = createFixture({
			"packages/admin/src/pages/editor/dynamic-style.tsx": `
				export function Dynamic({ s, cols, c }: { s: Record<string, string>; cols: number; c: string }) {
					return (
						<>
							<div style={s} />
							<div style="color: red" />
							<div style={{ ...s, color: c, [c]: "1px", "--ma-table-cols": cols, "--raw": "#fff" }} />
							<div style={undefined} />
						</>
					);
				}
			`,
		});
		const problems = checkDesignLint(root);
		assert.equal(problems.length, 6, problems.join("\n"));
		assert.ok(problems.some((p) => p.includes("정적 객체 리터럴")));
		assert.ok(problems.some((p) => p.includes("문자열 `style`")));
		assert.ok(problems.some((p) => p.includes("전개(`...`)")));
		assert.ok(problems.some((p) => p.includes("`color`에 동적 값")));
		assert.ok(problems.some((p) => p.includes("계산된 속성 이름")));
		assert.ok(problems.some((p) => p.includes("`--raw`")));
	});

	it("DOM el.style 직접 대입 · setProperty · setAttribute('style')를 막고 측정 복제 칸 예외는 허용한다", () => {
		const root = createFixture({
			"packages/admin/src/pages/editor/dom-style.ts": `
				export function mutate(el: HTMLElement, key: string) {
					el.style.marginInlineStart = "-12px";
					el.style.setProperty("margin-left", "-4px");
					el.style.setProperty(key, "1px");
					el.style.cssText = "color: red";
					el.setAttribute("style", "padding: 8px");
					el.style.width = "50%";
					el.style.setProperty("--ma-table-cols", "4");
				}
			`,
			"packages/admin/src/pages/editor/ui/title-caret.ts": `
				export function measure(copy: HTMLElement, name: string) {
					copy.style.setProperty(name, "1px");
				}
			`,
		});
		const problems = checkDesignLint(root);
		assert.equal(problems.length, 5, problems.join("\n"));
		assert.ok(problems.some((p) => p.includes("marginInlineStart")));
		assert.ok(problems.some((p) => p.includes("marginLeft")));
		assert.ok(problems.some((p) => p.includes("setProperty(동적 키")));
		assert.ok(problems.some((p) => p.includes("cssText")));
		assert.ok(problems.some((p) => p.includes('setAttribute("style"')));
	});

	it("CSS 파일의 음수 margin 선언을 차단하고 0 · 양수 여백과 주석은 허용한다", () => {
		const root = createFixture({
			"packages/admin/src/pages/editor/ui/editor.css": `
				/* margin-left: -99px; */
				.ok { margin: 0; margin-block: 0 1rem; margin-top: -0; }
				.bad1 { margin-inline-start: calc(-0.75rem - 1px); }
				.bad2 { margin: 0 -8px; }
			`,
		});
		const problems = checkDesignLint(root);
		assert.equal(problems.length, 2, problems.join("\n"));
		assert.ok(problems.some((p) => p.includes("editor.css:4") && p.includes("margin-inline-start")));
		assert.ok(problems.some((p) => p.includes("editor.css:5") && p.includes("margin: 0 -8px")));
	});

	it("packages/admin/src에서 직접 페인팅 유틸리티 · 투명도(/NN) · 변수 추출 우회 · data-monti-surface · 인라인 페인팅 · 새 CSS 파일을 전면 차단한다", () => {
		const root = createFixture({
			"packages/admin/src/pages/list/paint.tsx": `
				const EXTRACTED = "bg-fill rounded-control border border-line state-layer shadow-float";
				const MAP = { active: "ring-2 ring-primary/20 backdrop-blur-xs leading-relaxed tracking-tight text-sm text-ink/50 outline-none divide-y" };
				export function Paint() {
					return (
						<div
							data-monti-surface="block"
							className={EXTRACTED}
							style={{ background: "var(--monti-fill)", borderRadius: "var(--monti-corner-control)", border: 0 }}
						>
							<span className={MAP.active} />
						</div>
					);
				}
			`,
			"packages/admin/src/pages/list/sneaky.css": `.x { background: var(--monti-fill); }`,
			"packages/admin/src/styles.css": `@import "@monti-cms/ui/theme.css";\n.leak { padding: 4px; }`,
			"packages/admin/src/pages/editor/ui/title-caret.ts": `export const PROPS = ["font", "border-width"];`,
			"packages/admin/src/pages/editor/ui/dismiss.ts": `export const SEL = '[data-monti-surface="popover"]';`,
		});
		const problems = checkDesignLint(root);
		for (const expected of [
			"bg-fill",
			"rounded-control",
			"border",
			"border-line",
			"state-layer",
			"shadow-float",
			"ring-2",
			"ring-primary/20",
			"backdrop-blur-xs",
			"leading-relaxed",
			"tracking-tight",
			"text-sm",
			"text-ink/50",
			"outline-none",
			"divide-y",
			"data-monti-surface",
			'background: "var(--monti-fill)"',
			'borderRadius: "var(--monti-corner-control)"',
			"border: 0",
			"sneaky.css:1",
			"styles.css:2",
		]) {
			assert.ok(
				problems.some((p) => p.includes(expected)),
				`기대한 위반(${expected})이 없습니다:\n${problems.join("\n")}`,
			);
		}
		assert.ok(!problems.some((p) => p.includes("title-caret.ts")), problems.join("\n"));
		assert.ok(!problems.some((p) => p.includes("dismiss.ts")), problems.join("\n"));
	});

	it("테스트 · 스토리 · 픽스처 파일은 검사에서 제외한다", () => {
		const root = createFixture({
			"packages/admin/src/pages/list/list.stories.tsx": `export const S = () => <button className="bg-[#fff]" style={{ padding: 12 }} />;`,
			"packages/admin/src/fixtures/demo.ts": `export const x = "bg-[#fff]";`,
		});
		assert.deepEqual(checkDesignLint(root), []);
	});

	it("packages/revisions/src/admin에서도 직접 페인팅과 styles.css 규칙 위반을 차단한다", () => {
		const clean = createFixture({
			"packages/revisions/src/admin/styles.css": `@source ".";\n`,
			"packages/revisions/src/admin/ui/view.tsx": `export const V = () => <div className="flex gap-2 text-ink text-type-menu" />;`,
		});
		assert.deepEqual(checkDesignLint(clean), []);

		const dirty = createFixture({
			"packages/revisions/src/admin/styles.css": `@source ".";\n.bad { padding: 4px; }\n`,
			"packages/revisions/src/admin/ui/view.tsx": `export const V = () => <button className="bg-fill rounded-control">x</button>;`,
		});
		const problems = checkDesignLint(dirty);
		for (const expected of ["styles.css:2", "bg-fill", "rounded-control", "<button>"]) {
			assert.ok(
				problems.some((p) => p.includes(expected)),
				`기대한 위반(${expected})이 없습니다:\n${problems.join("\n")}`,
			);
		}
	});
});
