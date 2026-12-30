import type { MarkDefinition } from "@monti-cms/core";
import { Mark, mergeAttributes, type ReactMarkView, ReactMarkViewRenderer } from "@tiptap/react";
import { customMarkName, type MarkRegistry } from "../../model/mark-registry.ts";
import { extraAttrsOf } from "../../model/tiptap-json.ts";
import { parseJsonAttr } from "./block-id.ts";
import { CustomMarkView } from "./custom-mark-view.tsx";
import { cleanedUp } from "./mark-view-cleanup.ts";

// 등록된 맞춤 마크마다 하나씩 만드는 편집 마크. 거는 일과 푸는 일은 `mark-edits.ts`가 한다.

/** 복사해 온 맞춤 마크의 속성. 정의에 맞지 않으면 저장할 수 없으므로 마크를 버리고 글자만 남긴다. */
function pastedAttrs(element: HTMLElement, name: string, definition: MarkDefinition | undefined) {
	if (element.getAttribute("data-monti-custom-mark") !== name) return false;
	const raw = parseJsonAttr(element.getAttribute("data-monti-attrs"));
	const attrs =
		typeof raw === "object" && raw !== null && !Array.isArray(raw)
			? extraAttrsOf(raw as Record<string, unknown>, ["type"])
			: null;
	return (definition?.attrs?.safeParse(attrs ?? {}).success ?? true) && { attrs };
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
				{ tag: "span[data-monti-custom-mark]", getAttrs: (element) => pastedAttrs(element, name, latest().get(type)) },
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
