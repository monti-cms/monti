import { Mark, markInputRule, mergeAttributes, Node } from "@tiptap/react";
import type { Block } from "../../../../data/types.ts";
import { isSafeRawMark } from "../../model/inline-adapter.ts";
import { parseJsonAttr } from "./block-id.ts";

/** 본문 문서: 블록들 뒤에 각주 자리가 하나 올 수 있다. */
export const MontiDocument = Node.create({
	name: "doc",
	topNode: true,
	content: "block+ footnoteSection?",
});

/** 편집기가 다루지 않는 블록(커스텀 블록 · 비정상 표)을 원형 그대로 보존한다. */
export const MontiRawBlock = Node.create({
	name: "montiRawBlock",
	group: "block",
	atom: true,
	selectable: true,
	draggable: false,
	addAttributes() {
		return {
			blockId: {
				default: null,
				parseHTML: (element) => element.getAttribute("data-block-id"),
				renderHTML: (attributes) => (attributes.blockId ? { "data-block-id": String(attributes.blockId) } : {}),
			},
			raw: {
				default: null,
				parseHTML: (element) => parseJsonAttr(element.getAttribute("data-monti-raw")),
				renderHTML: (attributes) => (attributes.raw ? { "data-monti-raw": JSON.stringify(attributes.raw) } : {}),
			},
		};
	},
	parseHTML() {
		return [{ tag: "div[data-monti-raw-block]" }];
	},
	renderHTML({ HTMLAttributes, node }) {
		const type = (node.attrs.raw as Block | null)?.type ?? "block";
		return [
			"div",
			mergeAttributes(HTMLAttributes, { "data-monti-raw-block": type, contenteditable: "false" }),
			`[${type}]`,
		];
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

/** 사이트 맞춤 마크나 추가 속성을 가진 링크를 손실 없이 원형 보존한다. 여러 raw 마크가 함께 붙을 수 있게 `excludes: ""`를 둔다. */
export const MontiRawMark = Mark.create({
	name: "montiRawMark",
	excludes: "",
	addAttributes() {
		return {
			raw: {
				default: null,
				parseHTML: (element) => {
					const parsed = parseJsonAttr(element.getAttribute("data-monti-raw-mark"));
					return isSafeRawMark(parsed) ? parsed : null;
				},
				renderHTML: (attributes) => (attributes.raw ? { "data-monti-raw-mark": JSON.stringify(attributes.raw) } : {}),
			},
		};
	},
	parseHTML() {
		return [
			{
				tag: "span[data-monti-raw-mark]",
				getAttrs: (element) => {
					if (!(element instanceof HTMLElement)) return false;
					const parsed = parseJsonAttr(element.getAttribute("data-monti-raw-mark"));
					return isSafeRawMark(parsed) ? { raw: parsed } : false;
				},
			},
		];
	},
	renderHTML({ HTMLAttributes }) {
		return ["span", HTMLAttributes, 0];
	},
});
