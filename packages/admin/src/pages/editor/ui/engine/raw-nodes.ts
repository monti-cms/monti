import { Mark, markInputRule, mergeAttributes, Node, ReactNodeViewRenderer } from "@tiptap/react";
import type { Block } from "../../../../data/types.ts";
import { safeHref } from "../../model/editor-model.ts";
import { type RawMark, safeRawMark } from "../../model/inline-adapter.ts";
import { fitsDefinition, type MarkRegistry, NO_CUSTOM_MARKS } from "../../model/mark-registry.ts";
import { isPastableBlock } from "../../model/pasted-block.ts";
import { rawLabel } from "../../model/source-doc.ts";
import { parseJsonAttr } from "./block-id.ts";
import { RawBlockView } from "./raw-view.tsx";

/** 본문 문서: 블록들 뒤에 각주 자리가 하나 올 수 있다. */
export const MontiDocument = Node.create({
	name: "doc",
	topNode: true,
	content: "block+ footnoteSection?",
});

/** 복사해 온 원형 보존 블록. 저장할 수 없는 모양이면 버린다. */
function pastedRaw(element: HTMLElement): { raw: Block } | false {
	const raw = parseJsonAttr(element.getAttribute("data-monti-raw"));
	return isPastableBlock(raw) ? { raw } : false;
}

/** 편집기가 다루지 않는 블록(커스텀 블록 · 비정상 표)을 원형 그대로 보존한다. `blockId`는 `BlockIdExtension`이 준다. */
export const MontiRawBlock = Node.create({
	name: "montiRawBlock",
	group: "block",
	atom: true,
	selectable: true,
	draggable: false,
	addAttributes() {
		return {
			raw: {
				default: null,
				// 값은 `parseHTML`의 `getAttrs`가 검사해서 준다.
				parseHTML: () => null,
				renderHTML: (attributes) => (attributes.raw ? { "data-monti-raw": JSON.stringify(attributes.raw) } : {}),
			},
		};
	},
	parseHTML() {
		const tag = "div[data-monti-raw-block]";
		// 받지 않은 블록은 안에 적힌 종류 이름(`[callout]`)도 글로 들어오지 않게 통째로 뺀다.
		return [
			{ tag, getAttrs: pastedRaw },
			{ tag, ignore: true },
		];
	},
	// 글은 종류 이름과 원래 글(`[callout] 알림 글`)이다. 읽어 들일 때는 `data-monti-raw`만 보므로 이 글은 문서에 들지 않는다.
	renderHTML({ HTMLAttributes, node }) {
		const raw = node.attrs.raw as Block | null;
		return [
			"div",
			mergeAttributes(HTMLAttributes, { "data-monti-raw-block": raw?.type ?? "block", contenteditable: "false" }),
			rawLabel(raw),
		];
	},
	addNodeView() {
		return ReactNodeViewRenderer(RawBlockView);
	},
});

/** 위첨자(`sup`) 마크. */
export const MontiSup = Mark.create({
	name: "sup",
	parseHTML() {
		return [{ tag: "sup" }];
	},
	renderHTML({ HTMLAttributes }) {
		return ["sup", HTMLAttributes, 0];
	},
});

/** 아래첨자(`sub`) 마크. */
export const MontiSub = Mark.create({
	name: "sub",
	parseHTML() {
		return [{ tag: "sub" }];
	},
	renderHTML({ HTMLAttributes }) {
		return ["sub", HTMLAttributes, 0];
	},
});

/** 인라인 코드(`code`) 마크. 굵게·링크·맞춤 마크와 공존할 수 있게 `excludes`를 비워 둔다. */
export const MontiCode = Mark.create({
	name: "code",
	excludes: "",
	code: true,
	parseHTML() {
		return [{ tag: "code" }];
	},
	renderHTML({ HTMLAttributes }) {
		return ["code", mergeAttributes(HTMLAttributes), 0];
	},
	addCommands() {
		return {
			setCode:
				() =>
				({ commands }) =>
					commands.setMark(this.name),
			toggleCode:
				() =>
				({ commands }) =>
					commands.toggleMark(this.name),
			unsetCode:
				() =>
				({ commands }) =>
					commands.unsetMark(this.name),
		};
	},
	addInputRules() {
		// 여는 백틱 앞의 글자는 보기만 하고 먹지 않는다. 묶어서 찾으면 그 글자가 함께 지워진다.
		return [markInputRule({ find: /(?<!`)`([^`]+)`$/, type: this.type })];
	},
});

/** 복사해 온 원형 보존 마크. 저장할 수 없는 모양이거나, 등록된 맞춤 마크인데 정의에 맞지 않으면 버린다. */
function pastedMark(element: HTMLElement, marks: MarkRegistry): { raw: RawMark } | false {
	const raw = safeRawMark(parseJsonAttr(element.getAttribute("data-monti-raw-mark")));
	return raw && fitsDefinition(marks, raw) ? { raw } : false;
}

/**
 * 사이트 맞춤 마크나 추가 속성을 가진 링크를 손실 없이 원형 보존한다. 여러 raw 마크가 함께 붙을 수 있게 `excludes: ""`를 둔다.
 * 링크는 다른 링크와 똑같이 보이고 눌리게 `<a>`로 그린다. `latestMarks`는 붙여넣는 때 등록된 맞춤 마크를 준다.
 */
export const MontiRawMark = Mark.create<{ latestMarks: () => MarkRegistry }>({
	name: "montiRawMark",
	excludes: "",
	addOptions() {
		return { latestMarks: () => NO_CUSTOM_MARKS };
	},
	addAttributes() {
		return {
			raw: {
				default: null,
				parseHTML: () => null,
				renderHTML: (attributes) => (attributes.raw ? { "data-monti-raw-mark": JSON.stringify(attributes.raw) } : {}),
			},
		};
	},
	parseHTML() {
		// 기본 링크(`a[href]`)보다 먼저 받아야 추가 속성이 남는다.
		return [
			{
				tag: "[data-monti-raw-mark]",
				priority: 100,
				getAttrs: (element) => pastedMark(element, this.options.latestMarks()),
			},
		];
	},
	renderHTML({ HTMLAttributes, mark }) {
		const raw = mark.attrs.raw as RawMark | null;
		const href = raw?.type === "link" ? safeHref(raw.href) : null;
		return href === null ? ["span", HTMLAttributes, 0] : ["a", mergeAttributes(HTMLAttributes, { href }), 0];
	},
});
