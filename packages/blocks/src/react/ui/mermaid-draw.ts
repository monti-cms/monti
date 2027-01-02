import { type BlockLabels, labelOf, lineProblem } from "../labels";

/** 한 다이어그램의 글자 수 상한. */
const MAX_LENGTH = 50_000;

/** 주소를 담는 속성에 쓸 수 있는 것: 웹 주소, 메일, 문서 안의 자리. */
const SAFE_ADDRESS = /^(?:https?:|mailto:|#|\/(?!\/))/i;
const ADDRESSES = new Set(["href", "xlink:href", "src", "action", "formaction"]);

/** 그려진 SVG에서 스크립트가 될 수 있는 것을 모두 뺀다. Mermaid의 `strict`가 이미 막지만 화면에 넣기 전에 한 번 더 본다. */
function safeSvg(markup: string): SVGSVGElement | null {
	const svg = new DOMParser().parseFromString(markup, "text/html").querySelector("svg");
	for (const each of svg?.querySelectorAll("script, iframe, object, embed") ?? []) each.remove();
	for (const each of svg ? [svg, ...svg.querySelectorAll("*")] : []) {
		for (const { name, value } of [...each.attributes]) {
			const isUnsafe = ADDRESSES.has(name) && !SAFE_ADDRESS.test(value.trim());
			if (/^on/i.test(name) || isUnsafe) each.removeAttribute(name);
		}
	}
	return svg;
}

/** 좁은 곳에서 줄어들 수 있는 가장 작은 비율. 16px 글자가 11px쯤 된다. 더 좁으면 옆으로 넘겨 본다. */
const MIN_SCALE = 0.7;

/** Mermaid가 던진 것에서 한 줄 까닭을 고른다. 안쪽의 스택은 싣지 않는다. */
function problemOf(error: unknown, labels?: BlockLabels): string {
	const { line, shortMessage } = Object(error) as { line?: unknown; shortMessage?: unknown };
	const reason = typeof shortMessage === "string" ? (shortMessage.split("\n")[0] ?? "") : "";
	if (reason === "") return labelOf(labels, "mermaidFailed");
	return typeof line === "number" ? lineProblem(labels, line, reason) : reason;
}

/** 그린 다이어그램이거나, 그리지 못한 까닭. */
export type MermaidResult = { svg: SVGSVGElement; problem?: undefined } | { svg?: undefined; problem: string };

/** 다이어그램 하나를 그린다. 예외는 던지지 않는다. Mermaid는 처음 그릴 때 내려받는다. */
export async function drawMermaid(
	id: string,
	source: string,
	themeVariables: Record<string, string | boolean>,
	labels?: BlockLabels,
): Promise<MermaidResult> {
	if (source.length > MAX_LENGTH) return { problem: labelOf(labels, "mermaidTooLong") };
	try {
		const { default: mermaid } = await import("mermaid");
		const { svg: markup } = await mermaid.render(id, source, {
			config: { securityLevel: "strict", maxTextSize: MAX_LENGTH, theme: "base", themeVariables },
		});
		const svg = safeSvg(markup);
		if (!svg) return { problem: problemOf(undefined, labels) };
		svg.style.minWidth = `${Math.round(svg.viewBox.baseVal.width * MIN_SCALE)}px`;
		return { svg };
	} catch (error) {
		return { problem: problemOf(error, labels) };
	} finally {
		// Mermaid가 재려고 문서에 잠깐 두는 것이 남지 않게 한다.
		for (const left of [`d${id}`, `i${id}`]) document.getElementById(left)?.remove();
	}
}
