// 다이어그램이 따를 사이트의 색과 글꼴. 사이트의 토큰이 없으면 본문의 실제 색을 쓴다.

/** 색을 불투명한 `#rrggbb`로 바꾸는 붓. 비치는 색은 바탕 위에 겹친 색이 된다. */
function painter() {
	const canvas = document.createElement("canvas");
	canvas.width = 1;
	canvas.height = 1;
	const pen = canvas.getContext("2d", { willReadFrequently: true });
	/** `under` 위에 `color`를 `strength`만큼 칠한 색. */
	return (under: string, color: string, strength = 1): string => {
		if (!pen) return color;
		pen.globalAlpha = 1;
		pen.fillStyle = under;
		pen.fillRect(0, 0, 1, 1);
		pen.globalAlpha = strength;
		pen.fillStyle = color;
		pen.fillRect(0, 0, 1, 1);
		const [red = 0, green = 0, blue = 0] = pen.getImageData(0, 0, 1, 1).data;
		return `#${[red, green, blue].map((each) => each.toString(16).padStart(2, "0")).join("")}`;
	};
}

/** `element`와 그 바깥 요소들, 안쪽부터. */
function outward(element: Element): Element[] {
	const found: Element[] = [];
	for (let each: Element | null = element; each; each = each.parentElement) found.push(each);
	return found;
}

/** 지금 화면의 색에 맞춘 Mermaid의 `themeVariables`. */
export function mermaidLook(element: Element): Record<string, string | boolean> {
	const style = getComputedStyle(element);
	const token = (name: string) => {
		const value = style.getPropertyValue(name).trim();
		return value !== "" && CSS.supports("color", value) ? value : undefined;
	};
	const paint = painter();
	const behind = outward(element)
		.map((each) => getComputedStyle(each).backgroundColor)
		.reverse()
		.reduce((under, color) => paint(under, color), "#ffffff");
	const background = paint(behind, token("--background") ?? behind);
	const ink = paint(background, token("--foreground") ?? style.color);
	const accent = paint(background, token("--primary") ?? ink);
	const line = paint(background, token("--border") ?? ink, token("--border") ? 1 : 0.16);
	const faint = paint(background, ink, 0.04);
	return {
		darkMode: brightness(background) < brightness(ink),
		fontFamily: style.fontFamily,
		background,
		textColor: ink,
		nodeTextColor: ink,
		titleColor: ink,
		lineColor: paint(background, ink, 0.6),
		primaryColor: paint(background, accent, 0.08),
		primaryTextColor: ink,
		primaryBorderColor: paint(background, accent, 0.45),
		secondaryColor: faint,
		secondaryTextColor: ink,
		secondaryBorderColor: line,
		tertiaryColor: faint,
		tertiaryTextColor: ink,
		tertiaryBorderColor: line,
		clusterBkg: faint,
		clusterBorder: line,
		edgeLabelBackground: background,
		noteBkgColor: faint,
		noteTextColor: ink,
		noteBorderColor: line,
	};
}

/** `#rrggbb`의 밝기. */
function brightness(hex: string): number {
	const [red = 0, green = 0, blue = 0] = (hex.match(/[0-9a-f]{2}/g) ?? []).map((each) => Number.parseInt(each, 16));
	return red * 0.299 + green * 0.587 + blue * 0.114;
}

/** 화면의 색이 바뀌었을 수 있을 때마다 `onChange`를 부른다. 돌려준 함수로 그만둔다. */
export function watchLook(element: Element, onChange: () => void): () => void {
	const attributes = new MutationObserver(onChange);
	for (const each of outward(element)) {
		attributes.observe(each, { attributes: true, attributeFilter: ["class", "style", "data-theme"] });
	}
	const system = window.matchMedia("(prefers-color-scheme: dark)");
	system.addEventListener("change", onChange);
	// 사이트가 색을 서서히 바꾸면 다 바뀐 뒤의 색을 읽는다.
	const settle = ({ target }: Event) => {
		if (target instanceof Node && target.contains(element)) onChange();
	};
	document.addEventListener("transitionend", settle);
	return () => {
		attributes.disconnect();
		system.removeEventListener("change", onChange);
		document.removeEventListener("transitionend", settle);
	};
}
