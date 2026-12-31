import Placeholder from "@tiptap/extension-placeholder";
import type { Node } from "@tiptap/react";
import type { Messages } from "../../../../shared/i18n/ko.ts";
import type { EditorCodeBlockConfig } from "../../../../shared/lib/editor-code-block.ts";
import { type BlockRegistry, NO_CUSTOM_BLOCKS } from "../../model/block-registry.ts";
import { isSafeHref } from "../../model/editor-model.ts";
import { type MarkRegistry, NO_CUSTOM_MARKS, proseMarkNames } from "../../model/mark-registry.ts";
import { BlockIdExtension } from "./block-id.ts";
import { TaskItem, TaskList } from "./checklist-nodes.tsx";
import { CodeDecorations } from "./code-decorations.ts";
import { CodeTracking } from "./code-tracking.ts";
import { customMarks } from "./custom-marks.ts";
import { customNodes } from "./custom-nodes.ts";
import { Footnote, FootnoteSection, MontiFootnoteRef } from "./footnote-nodes.ts";
import { MontiFile, MontiImage } from "./media-nodes.ts";
import { OrphanBlocks } from "./orphan-decorations.ts";
import { PressScroll } from "./press-scroll.ts";
import { MontiCode, MontiDocument, MontiRawBlock, MontiRawMark, MontiSub, MontiSup } from "./raw-nodes.ts";
import { SourceDecorations } from "./source-decorations.ts";
import { SourcePlaceholder } from "./source-placeholder.ts";
import { MontiTable, MontiTableCell, MontiTableRow } from "./table-nodes.ts";
import { textKit } from "./text-nodes.ts";
import { UploadPlaces } from "./upload-plugin.ts";

/** 본문 편집기의 TipTap 확장 구성을 만든다. `registry`의 맞춤 블록마다 전용 노드가, `marks`의 맞춤 마크마다 전용 마크가 하나씩 선다. `latestCodeEditor`는 코드 블록이 바뀌는 때의 `codeEditor`를 준다. */
export function createEditorExtensions(
	m: Messages,
	registry: BlockRegistry = NO_CUSTOM_BLOCKS,
	marks: MarkRegistry = NO_CUSTOM_MARKS,
	latestMarks = () => marks,
	latestCodeEditor: () => EditorCodeBlockConfig | undefined = () => undefined,
) {
	const prose = (node: Node) => node.extend({ marks: proseMarkNames(marks) });
	return [
		textKit(marks).configure({
			document: false,
			trailingNode: false,
			code: false,
			heading: { levels: [1, 2, 3, 4, 5, 6] },
			link: {
				openOnClick: false,
				autolink: false,
				// 고른 글자에 주소를 붙여넣는 일은 `pasteRules`가 맡는다.
				linkOnPaste: false,
				isAllowedUri: (url) => isSafeHref(url),
			},
		}),
		MontiDocument,
		MontiCode,
		BlockIdExtension.configure({ registry }),
		...customNodes(registry).map(prose),
		MontiRawBlock,
		MontiImage,
		MontiFile,
		TaskList,
		TaskItem,
		MontiTable,
		MontiTableRow,
		prose(MontiTableCell),
		FootnoteSection,
		prose(Footnote),
		MontiFootnoteRef.configure({ nameOf: m.editor.footnote.toNote, unknown: m.editor.footnote.label }),
		MontiSup,
		MontiSub,
		MontiRawMark.configure({ latestMarks }),
		...customMarks(marks, latestMarks),
		CodeTracking.configure({ latestMarks, latestCodeEditor }),
		CodeDecorations,
		UploadPlaces,
		PressScroll,
		OrphanBlocks,
		SourcePlaceholder,
		SourceDecorations,
		Placeholder.configure({ placeholder: m.editor.bodyPlaceholder }),
	];
}
