import Placeholder from "@tiptap/extension-placeholder";
import StarterKit from "@tiptap/starter-kit";
import type { Messages } from "../../../../shared/i18n/ko.ts";
import { isSafeHref } from "../../model/editor-model.ts";
import { BlockIdExtension } from "./block-id.ts";
import { TaskItem, TaskList } from "./checklist-nodes.tsx";
import { Footnote, FootnoteSection, MontiFootnoteRef } from "./footnote-nodes.ts";
import { MontiFile, MontiImage } from "./media-nodes.ts";
import { MontiCode, MontiDocument, MontiRawBlock, MontiRawMark, MontiSub, MontiSup } from "./raw-nodes.ts";
import { MontiTable, MontiTableCell, MontiTableRow } from "./table-nodes.ts";
import { UploadPlaces } from "./upload-plugin.ts";

/** 본문 편집기의 TipTap 확장 구성을 만든다. */
export function createEditorExtensions(m: Messages) {
	return [
		StarterKit.configure({
			document: false,
			trailingNode: false,
			code: false,
			heading: { levels: [1, 2, 3, 4, 5, 6] },
			link: {
				openOnClick: false,
				autolink: false,
				isAllowedUri: (url) => isSafeHref(url),
			},
		}),
		MontiDocument,
		MontiCode,
		BlockIdExtension,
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
		MontiRawMark,
		UploadPlaces,
		Placeholder.configure({ placeholder: m.editor.bodyPlaceholder }),
	];
}
