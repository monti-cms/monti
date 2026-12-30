import { Mark, mergeAttributes, type ReactMarkView, ReactMarkViewRenderer } from "@tiptap/react";
import { safeRawMark } from "../../model/inline-adapter.ts";
import { customMarkName, fitsDefinition, type MarkRegistry } from "../../model/mark-registry.ts";
import { extraAttrsOf } from "../../model/tiptap-json.ts";
import { parseJsonAttr } from "./block-id.ts";
import { CustomMarkView } from "./custom-mark-view.tsx";
import { cleanedUp } from "./mark-view-cleanup.ts";

// 등록된 맞춤 마크마다 하나씩 만드는 편집 마크. 거는 일과 푸는 일은 `mark-edits.ts`가 한다.

/** 붙여넣은 `raw`에서 읽은 맞춤 마크의 속성. 정의에 맞지 않으면 저장할 수 없으므로 마크를 버리고 글자만 남긴다. */
function savableAttrs(raw: unknown, type: string, marks: MarkRegistry) {
	const attrs =
		typeof raw === "object" && raw !== null && !Array.isArray(raw)
			? extraAttrsOf(raw as Record<string, unknown>, ["type"])
			: null;
	return fitsDefinition(marks, { ...attrs, type }) && { attrs };
}

/** 복사해 온 맞춤 마크의 속성. */
function pastedAttrs(element: HTMLElement, type: string, marks: MarkRegistry) {
	if (element.getAttribute("data-monti-custom-mark") !== customMarkName(type)) return false;
	return savableAttrs(parseJsonAttr(element.getAttribute("data-monti-attrs")), type, marks);
}

/** 이 마크가 등록되지 않은 편집기에서 복사해 와 원형 보존 마크로 적힌 속성. */
function adoptedAttrs(element: HTMLElement, type: string, marks: MarkRegistry) {
	const raw = safeRawMark(parseJsonAttr(element.getAttribute("data-monti-raw-mark")));
	return raw?.type === type && savableAttrs(raw, type, marks);
}

function customMark(type: string, latest: () => MarkRegistry) {
	const name = customMarkName(type);
	// `excludes`를 정하지 않으면 같은 마크끼리만 밀어낸다. 그래서 속성을 바꿔 걸면 앞의 것을 대신한다.
	return Mark.create({
		name,
		addAttributes() {
			return {
				attrs: {
					default: null,
					// 값은 `parseHTML`의 `getAttrs`가 검사해서 준다.
					parseHTML: () => null,
					renderHTML: ({ attrs }) => (attrs ? { "data-monti-attrs": JSON.stringify(attrs) } : {}),
				},
			};
		},
		parseHTML() {
			return [
				{ tag: "span[data-monti-custom-mark]", getAttrs: (element) => pastedAttrs(element, type, latest()) },
				// 원형 보존 마크(100)보다 먼저 받아야 같은 마크를 다시 걸 때 둘이 겹치지 않는다.
				{ tag: "[data-monti-raw-mark]", priority: 110, getAttrs: (element) => adoptedAttrs(element, type, latest()) },
			];
		},
		renderHTML({ HTMLAttributes }) {
			return ["span", mergeAttributes(HTMLAttributes, { "data-monti-custom-mark": name }), 0];
		},
		addMarkView() {
			const render = ReactMarkViewRenderer(CustomMarkView);
			return (props) => cleanedUp(render(props) as ReactMarkView, props.view);
		},
	});
}

/** 등록된 맞춤 마크들의 편집 마크. `latest`는 붙여넣는 때의 정의를 준다. */
export const customMarks = (registry: MarkRegistry, latest: () => MarkRegistry = () => registry) =>
	[...registry.keys()].map((type) => customMark(type, latest));
