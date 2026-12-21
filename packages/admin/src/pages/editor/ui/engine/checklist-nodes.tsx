import { Checkbox } from "@monti-cms/ui";
import {
	mergeAttributes,
	Node,
	NodeViewContent,
	NodeViewWrapper,
	type ReactNodeViewProps,
	ReactNodeViewRenderer,
	wrappingInputRule,
} from "@tiptap/react";
import { useMessages } from "../../../../shared/i18n/i18n.tsx";
import { setBlockAttrs, useBodyHost } from "./body-host.tsx";

/** 할 일 목록. */
export const TaskList = Node.create({
	name: "taskList",
	group: "block list",
	content: "taskItem+",
	parseHTML() {
		return [{ tag: 'ul[data-type="taskList"]', priority: 100 }];
	},
	renderHTML({ HTMLAttributes }) {
		return ["ul", mergeAttributes(HTMLAttributes, { "data-type": "taskList" }), 0];
	},
	addInputRules() {
		return [wrappingInputRule({ find: /^\s*\[ ?\]\s$/, type: this.type })];
	},
});

/** 할 일 하나: 완료 여부와 글. */
function TaskItemView({ editor, node, getPos }: ReactNodeViewProps) {
	const m = useMessages();
	const { readOnly } = useBodyHost();
	return (
		<NodeViewWrapper className="flex items-start gap-1" data-block-id={node.attrs.blockId ?? undefined}>
			<div contentEditable={false} className="flex h-7 w-6 flex-none select-none items-center justify-center">
				<Checkbox
					aria-label={m.editor.checkItem(node.firstChild?.textContent ?? "")}
					disabled={readOnly}
					checked={node.attrs.checked === true}
					onCheckedChange={(checked) => setBlockAttrs(editor, getPos(), { checked })}
				/>
			</div>
			<NodeViewContent className="min-w-0 flex-1" />
		</NodeViewWrapper>
	);
}

export const TaskItem = Node.create({
	name: "taskItem",
	content: "paragraph block*",
	defining: true,
	selectable: false,
	addAttributes() {
		return {
			checked: {
				default: false,
				keepOnSplit: false,
				parseHTML: (element) => element.getAttribute("data-checked") === "true",
				renderHTML: ({ checked }) => ({ "data-checked": String(checked === true) }),
			},
		};
	},
	parseHTML() {
		return [{ tag: 'li[data-type="taskItem"]', priority: 100 }];
	},
	renderHTML({ HTMLAttributes }) {
		return ["li", mergeAttributes(HTMLAttributes, { "data-type": "taskItem" }), 0];
	},
	addNodeView() {
		return ReactNodeViewRenderer(TaskItemView, { as: "li" });
	},
	addKeyboardShortcuts() {
		return {
			Enter: () => this.editor.commands.splitListItem(this.name),
			Tab: () => this.editor.commands.sinkListItem(this.name),
			"Shift-Tab": () => this.editor.commands.liftListItem(this.name),
		};
	},
});
