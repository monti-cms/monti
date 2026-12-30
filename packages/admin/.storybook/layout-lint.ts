// 런타임 레이아웃 린트 (`layout-lint-mcp` MIT 분석기 아이디어를 Storybook Chromium에 맞게 이식).
//
// `pnpm test:stories`가 모든 스토리를 실제 Chromium에서 렌더링한 직후 자동으로 실행되어,
// axe-core가 못 잡는 넘침·세로 잘림·4px/2px 그리드 이탈·모바일 터치 영역·타이포 난립을 결정적으로 차단한다.

export interface LayoutIssue {
	type:
		| "horizontal-overflow"
		| "vertical-clip"
		| "viewport-overflow"
		| "off-grid-spacing"
		| "small-touch-target"
		| "tight-line-height"
		| "font-family-variance"
		| "font-size-variance";
	selector: string;
	message: string;
}

export interface LayoutLintOptions {
	disable?: boolean;
	/** 의도한 오류 경계 테스트 등에서 허용할 `console.error` 메시지 패턴. 일치하지 않는 오류는 실패한다. */
	allowConsoleError?: readonly (string | RegExp)[];
	gridBase?: number;
	minTouchTarget?: number;
	minLineHeightRatio?: number;
	maxFontFamilies?: number;
	maxFontSizes?: number;
}

const SKIPPED_TAGS = new Set(["script", "style", "meta", "link", "noscript", "template"]);
const INTERACTIVE_SELECTOR = 'a[href], button, input, select, textarea, [role="button"]';

function describeElement(el: HTMLElement): string {
	const tag = el.tagName.toLowerCase();
	const id = el.id ? `#${el.id}` : "";
	const slot = el.getAttribute("data-slot");
	const label = el.getAttribute("aria-label");
	const text = el.textContent?.trim().slice(0, 24);
	if (id) return `${tag}${id}`;
	if (slot) return `${tag}[data-slot="${slot}"]`;
	if (label) return `${tag}[aria-label="${label}"]`;
	if (text) return `${tag}("${text}")`;
	return tag;
}

function parsePx(value: string): number {
	const parsed = Number.parseFloat(value);
	return Number.isFinite(parsed) ? parsed : 0;
}

function isVisuallyHidden(el: HTMLElement, style: CSSStyleDeclaration, rect: DOMRect): boolean {
	if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") return true;
	if (rect.width <= 0 || rect.height <= 0) return true;
	// sr-only 패턴 (1px 클리핑)
	if (rect.width <= 1 && rect.height <= 1 && (style.overflow === "hidden" || style.clipPath !== "none")) {
		return true;
	}
	return el.closest('[data-layout-lint-ignore], [aria-hidden="true"]') !== null;
}

function isIntentionallyScrollable(style: CSSStyleDeclaration, axis: "x" | "y"): boolean {
	const prop = axis === "x" ? style.overflowX : style.overflowY;
	return prop === "auto" || prop === "scroll" || style.overflow === "auto" || style.overflow === "scroll";
}

function hasScrollableAncestor(el: HTMLElement): boolean {
	let parent = el.parentElement;
	while (parent && parent !== document.body && parent !== document.documentElement) {
		const style = getComputedStyle(parent);
		if (isIntentionallyScrollable(style, "x")) return true;
		parent = parent.parentElement;
	}
	return false;
}

function isIntentionalEllipsis(style: CSSStyleDeclaration): boolean {
	return (
		style.textOverflow === "ellipsis" &&
		style.whiteSpace === "nowrap" &&
		(style.overflow === "hidden" || style.overflowX === "hidden")
	);
}

function isLineClamped(style: CSSStyleDeclaration): boolean {
	const clamp = style.getPropertyValue("-webkit-line-clamp").trim();
	return clamp !== "" && clamp !== "none" && clamp !== "0";
}

function hasDirectText(el: HTMLElement): boolean {
	for (const node of el.childNodes) {
		if (node.nodeType === Node.TEXT_NODE && (node.textContent ?? "").trim().length > 0) return true;
	}
	return false;
}

function collectVisibleElements(root: HTMLElement): Array<{
	el: HTMLElement;
	style: CSSStyleDeclaration;
	rect: DOMRect;
}> {
	const list: Array<{ el: HTMLElement; style: CSSStyleDeclaration; rect: DOMRect }> = [];
	const nodes = root.querySelectorAll<HTMLElement>("*");
	for (const el of nodes) {
		if (el instanceof SVGElement || el.closest("svg")) continue;
		const tag = el.tagName.toLowerCase();
		if (SKIPPED_TAGS.has(tag)) continue;
		const style = getComputedStyle(el);
		const rect = el.getBoundingClientRect();
		if (isVisuallyHidden(el, style, rect)) continue;
		list.push({ el, style, rect });
	}
	return list;
}

/** absolute 배지(`-end-1`)나 `::after`/`::before` 확장 히트 영역만으로 생긴 scrollWidth 초과인지 판별한다. */
function isOnlyAbsoluteOverhang(el: HTMLElement, rect: DOMRect): boolean {
	const overhang = el.scrollWidth - el.clientWidth;
	if (overhang > 16) return false;
	let hasAbsoluteOverhang = false;
	for (const pseudo of ["::after", "::before"] as const) {
		const ps = getComputedStyle(el, pseudo);
		if (ps.content === "none" || ps.position !== "absolute") continue;
		if (parsePx(ps.right) < 0 || parsePx(ps.left) < 0) hasAbsoluteOverhang = true;
	}
	for (const desc of el.querySelectorAll<HTMLElement>("*")) {
		const s = getComputedStyle(desc);
		if (s.display === "none" || s.visibility === "hidden") continue;
		const r = desc.getBoundingClientRect();
		if (r.right <= rect.right + 2) continue;
		if (s.position === "absolute" || s.position === "fixed") {
			hasAbsoluteOverhang = true;
			continue;
		}
		// normal-flow 자식이 넘쳤으면 진짜 가로 넘침이다.
		let ancestor: HTMLElement | null = desc.parentElement;
		let insideAbsolute = false;
		while (ancestor && ancestor !== el) {
			const pos = getComputedStyle(ancestor).position;
			if (pos === "absolute" || pos === "fixed") {
				insideAbsolute = true;
				break;
			}
			ancestor = ancestor.parentElement;
		}
		if (!insideAbsolute) return false;
	}
	return hasAbsoluteOverhang;
}

function checkOverflowAndSpacing(
	entries: Array<{ el: HTMLElement; style: CSSStyleDeclaration; rect: DOMRect }>,
	gridBase: number,
	issues: LayoutIssue[],
): void {
	const viewportWidth = window.innerWidth;
	for (const { el, style, rect } of entries) {
		const selector = describeElement(el);

		// 1. 가로 넘침 (의도적 스크롤 · 말줄임표 · absolute 코너 배지/히트 영역 제외)
		if (
			!isIntentionallyScrollable(style, "x") &&
			!isIntentionalEllipsis(style) &&
			el.scrollWidth > el.clientWidth + 2 &&
			!isOnlyAbsoluteOverhang(el, rect)
		) {
			issues.push({
				type: "horizontal-overflow",
				selector,
				message: `내용 너비(${el.scrollWidth}px)가 컨테이너(${el.clientWidth}px)를 넘칩니다.`,
			});
		}

		// 2. 세로 잘림 (overflow-y: hidden으로 내용 잘림, line-clamp 제외)
		if (
			!isIntentionallyScrollable(style, "y") &&
			!isLineClamped(style) &&
			(style.overflow === "hidden" || style.overflowY === "hidden") &&
			el.scrollHeight > el.clientHeight + 2
		) {
			issues.push({
				type: "vertical-clip",
				selector,
				message: `내용 높이(${el.scrollHeight}px)가 표시 높이(${el.clientHeight}px)보다 커서 잘립니다.`,
			});
		}

		// 3. 뷰포트 바깥 이탈
		const fixedLike = style.position === "fixed" || style.position === "sticky";
		if (
			!fixedLike &&
			!hasScrollableAncestor(el) &&
			rect.width > 20 &&
			rect.height > 20 &&
			(rect.right > viewportWidth + 5 || rect.left < -5)
		) {
			issues.push({
				type: "viewport-overflow",
				selector,
				message: `요소(${Math.round(rect.left)}..${Math.round(rect.right)}px)가 뷰포트 너비(${viewportWidth}px) 밖으로 벗어납니다.`,
			});
		}

		// 4. 간격 그리드 이탈: 페이지 레이아웃은 4px 그리드, @monti-cms/ui 내부([data-slot])만 2px·동심원(<4px) 허용
		const insideUiSlot = el.closest("[data-slot]") !== null;
		const effectiveBase = insideUiSlot ? Math.min(gridBase, 2) : gridBase;
		const minChecked = insideUiSlot ? 4 : 0.5;
		const paddings = [
			parsePx(style.paddingTop),
			parsePx(style.paddingRight),
			parsePx(style.paddingBottom),
			parsePx(style.paddingLeft),
		].filter((v) => v >= minChecked);
		const margins = [
			parsePx(style.marginTop),
			parsePx(style.marginRight),
			parsePx(style.marginBottom),
			parsePx(style.marginLeft),
		].filter((v) => v >= minChecked);
		// 부품 안 1px 테두리: 테두리 있는 칸은 테두리 + 안쪽 여백이 눈에 보이는 간격이다(태그 칸 1 + 5 = 6).
		// 그래서 안쪽 여백(padding)만, 그리고 테두리 있는 부품 상자 자신이나 그 바로 안 요소만 테두리를 더해 셈한다. 바깥 여백(margin)과 더 깊은 요소는 그대로 검사한다.
		const border = insideUiSlot ? slotBorderWidth(el, style) : 0;
		const onGrid = (v: number) => Math.abs(v - Math.round(v / effectiveBase) * effectiveBase) <= 0.25;
		const badSpacing =
			paddings.find((v) => !onGrid(v) && !(border > 0 && onGrid(v + border))) ?? margins.find((v) => !onGrid(v));
		if (badSpacing !== undefined) {
			issues.push({
				type: "off-grid-spacing",
				selector,
				message: `여백 값 ${badSpacing.toFixed(1)}px이 ${effectiveBase}px 배수 그리드에서 벗어납니다.`,
			});
		}
	}
}

/** 요소 자신의 테두리 두께, 없으면 바로 위 요소가 테두리 있는 `[data-slot]` 상자일 때 그 테두리 두께(왼쪽 기준)를 돌려준다. */
function slotBorderWidth(el: HTMLElement, style: CSSStyleDeclaration): number {
	const own = parsePx(style.borderLeftWidth);
	if (own > 0) return own;
	const parent = el.parentElement;
	return parent?.hasAttribute("data-slot") ? parsePx(getComputedStyle(parent).borderLeftWidth) : 0;
}

/** 요소 자체 크기, `::after`/`::before` 확장 히트 영역, `[data-slot="touch-target"]` 중 가장 큰 클릭 영역을 구한다. */
function measureHitArea(el: HTMLElement, rect: DOMRect): { width: number; height: number } {
	let width = rect.width;
	let height = rect.height;
	for (const pseudo of ["::after", "::before"] as const) {
		const ps = getComputedStyle(el, pseudo);
		if (ps.content === "none" || ps.pointerEvents === "none" || ps.position !== "absolute") continue;
		const pw = parsePx(ps.width);
		const ph = parsePx(ps.height);
		if (pw > width) width = pw;
		if (ph > height) height = ph;
	}
	const touchChild = el.querySelector<HTMLElement>('[data-slot="touch-target"]');
	if (touchChild) {
		const cr = touchChild.getBoundingClientRect();
		if (cr.width > width) width = cr.width;
		if (cr.height > height) height = cr.height;
	}
	return { width, height };
}

function checkTouchTargets(root: HTMLElement, minTouchTarget: number, issues: LayoutIssue[]): void {
	for (const el of root.querySelectorAll<HTMLElement>(INTERACTIVE_SELECTOR)) {
		const style = getComputedStyle(el);
		const rect = el.getBoundingClientRect();
		if (isVisuallyHidden(el, style, rect)) continue;
		if (style.pointerEvents === "none" || el.hasAttribute("disabled") || el.getAttribute("aria-hidden") === "true") {
			continue;
		}
		if (el.getAttribute("tabindex") === "-1") continue;
		// WCAG 2.2 SC 2.5.8 예외: 문장 내부의 inline 텍스트 링크는 줄 높이를 따르므로 제외한다.
		if (el.tagName === "A" && style.display === "inline") continue;
		const hit = measureHitArea(el, rect);
		if (hit.width < minTouchTarget || hit.height < minTouchTarget) {
			issues.push({
				type: "small-touch-target",
				selector: describeElement(el),
				message: `클릭 영역(${hit.width.toFixed(1)}x${hit.height.toFixed(1)}px)이 최소 ${minTouchTarget}px 미만입니다. 시각 크기를 키우지 말고 after:absolute 또는 투명 터치 영역으로 확장하세요.`,
			});
		}
	}
}

function checkTypography(
	entries: Array<{ el: HTMLElement; style: CSSStyleDeclaration; rect: DOMRect }>,
	minLineHeightRatio: number,
	maxFontFamilies: number,
	maxFontSizes: number,
	issues: LayoutIssue[],
): void {
	const families = new Set<string>();
	const sizes = new Set<number>();

	for (const { el, style, rect } of entries) {
		if (!hasDirectText(el)) continue;
		const fontSize = parsePx(style.fontSize);
		if (fontSize <= 0) continue;

		const primaryFamily = style.fontFamily.split(",")[0]?.trim().replace(/['"]/g, "") ?? "";
		if (primaryFamily) families.add(primaryFamily);
		sizes.add(Math.round(fontSize));

		// 여러 줄로 감긴 본문 텍스트만 행간 비율 검사 (한 줄 버튼/배지 제외)
		const lineHeightPx = style.lineHeight === "normal" ? fontSize * 1.2 : parsePx(style.lineHeight);
		const ratio = lineHeightPx / fontSize;
		if (rect.height > fontSize * 1.8 && ratio < minLineHeightRatio) {
			issues.push({
				type: "tight-line-height",
				selector: describeElement(el),
				message: `여러 줄 텍스트 행간 비율(${ratio.toFixed(2)})이 최소 ${minLineHeightRatio} 미만입니다.`,
			});
		}
	}

	if (families.size > maxFontFamilies) {
		issues.push({
			type: "font-family-variance",
			selector: "document",
			message: `글꼴 패밀리가 ${families.size}종(${[...families].join(", ")})입니다. ${maxFontFamilies}종 이하로 유지하세요.`,
		});
	}

	if (sizes.size > maxFontSizes) {
		issues.push({
			type: "font-size-variance",
			selector: "document",
			message: `한 화면에 글자 크기가 ${sizes.size}종(${[...sizes].sort((a, b) => a - b).join(", ")}px)입니다. ${maxFontSizes}종 이하로 위계를 정리하세요.`,
		});
	}
}

/** 주어진 루트 DOM에 대해 런타임 레이아웃 린트를 실행한다. */
export function analyzeLayout(root: HTMLElement, options: LayoutLintOptions = {}): LayoutIssue[] {
	if (options.disable) return [];
	const issues: LayoutIssue[] = [];
	const entries = collectVisibleElements(root);
	checkOverflowAndSpacing(entries, options.gridBase ?? 4, issues);
	checkTouchTargets(root, options.minTouchTarget ?? 24, issues);
	checkTypography(
		entries,
		options.minLineHeightRatio ?? 1.2,
		options.maxFontFamilies ?? 2,
		options.maxFontSizes ?? 6,
		issues,
	);
	return issues;
}

/** 위반이 하나라도 있으면 읽기 쉬운 한국어 오류를 던진다. */
export function assertLayoutClean(root: HTMLElement, options: LayoutLintOptions = {}): void {
	const issues = analyzeLayout(root, options);
	if (issues.length === 0) return;
	const detail = issues.map((issue) => `- [${issue.type}] ${issue.selector}: ${issue.message}`).join("\n");
	throw new Error(`레이아웃 린트 위반 ${issues.length}건:\n${detail}`);
}
