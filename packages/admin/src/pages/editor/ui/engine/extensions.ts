import Placeholder from "@tiptap/extension-placeholder";
import type { Messages } from "../../../../shared/i18n/ko.ts";
import { type BlockRegistry, NO_CUSTOM_BLOCKS } from "../../model/block-registry.ts";
import { isSafeHref } from "../../model/editor-model.ts";
import { type MarkRegistry, NO_CUSTOM_MARKS } from "../../model/mark-registry.ts";
import { BlockIdExtension } from "./block-id.ts";
import { TaskItem, TaskList } from "./checklist-nodes.tsx";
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
import { TextKit } from "./text-nodes.ts";
import { UploadPlaces } from "./upload-plugin.ts";

/** 본문 편집기의 TipTap 확장 구성을 만든다. `registry`의 맞춤 블록마다 전용 노드가, `marks`의 맞춤 마크마다 전용 마크가 하나씩 선다. */
export function createEditorExtensions(
	m: Messages,
	registry: BlockRegistry = NO_CUSTOM_BLOCKS,
	marks: MarkRegistry = NO_CUSTOM_MARKS,
	latestMarks = () => marks,
) {
	return [
		TextKit.configure({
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
		...customNodes(registry),
		MontiRawBlock,
		MontiImage,
		MontiFile,
		TaskList,
		TaskItem,
		MontiTable,
		MontiTableRow,
		MontiTableCell,
		FootnoteSection,
		Footnote,
		MontiFootnoteRef.configure({ nameOf: m.editor.footnote.toNote, unknown: m.editor.footnote.label }),
		MontiSup,
		MontiSub,
		MontiRawMark.configure({ latestMarks }),
		...customMarks(marks, latestMarks),
		UploadPlaces,
		PressScroll,
		OrphanBlocks,
		SourcePlaceholder,
		SourceDecorations,
		Placeholder.configure({ placeholder: m.editor.bodyPlaceholder }),
	];
}
