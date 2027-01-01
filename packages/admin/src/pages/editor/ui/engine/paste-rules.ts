import { DOMParser as BodyParser, Fragment, type Node as ProseMirrorNode, Slice } from "@tiptap/pm/model";
import { TextSelection } from "@tiptap/pm/state";
import type { EditorProps, EditorView } from "@tiptap/pm/view";
import { safePastedImageUrl } from "../../../../entities/media/model/media-refs.ts";
import { pastedLink } from "../../model/link-input.ts";
import { blockSpot, bodyEnd, isInlineOnly } from "./block-edits.ts";
import { linkText } from "./mark-edits.ts";
import { dropUnsavable, type PasteSite } from "./paste-check.ts";

const CELL_BLOCKS = "p, div, li, ul, ol, blockquote, pre, h1, h2, h3, h4, h5, h6";

/** 칸 안의 문단들을 줄바꿈으로 이은 글로 편다. 표 칸은 글줄만 담는다. */
function flattenCell(cell: Element): void {
	for (const block of cell.querySelectorAll(CELL_BLOCKS)) {
		if (block.previousSibling?.textContent?.trim()) block.before(document.createElement("br"));
		block.replaceWith(...block.childNodes);
	}
}

/** 붙여넣은 HTML에서 위험한 주소의 이미지를 빼고, 표 칸을 글줄로 편다. */
function cleanPastedHtml(html: string): string {
	if (!/<(img|td|th)\b/i.test(html)) return html;
	const { body } = new DOMParser().parseFromString(html, "text/html");
	for (const image of body.querySelectorAll("img")) {
		if (safePastedImageUrl(image.getAttribute("src")) === undefined) image.remove();
	}
	for (const cell of body.querySelectorAll("td, th")) flattenCell(cell);
	return body.innerHTML;
}

/** 여러 블록을 줄바꿈으로 이은 글줄로 편다. 표 칸과 각주에 문단을 붙여넣어도 칸이 쪼개지지 않는다. */
function inlineSlice(slice: Slice, container: ProseMirrorNode): Slice {
	const { hardBreak } = container.type.schema.nodes;
	const inlines: ProseMirrorNode[] = [];
	const push = (node: ProseMirrorNode) => {
		if (container.type.contentMatch.matchType(node.type)) inlines.push(node);
	};
	slice.content.descendants((node) => {
		if (node.isInline) push(node);
		if (!node.isTextblock) return !node.isInline;
		if (hardBreak && inlines.length > 0 && node.content.size > 0) inlines.push(hardBreak.create());
		node.forEach(push);
		return false;
	});
	return new Slice(Fragment.from(inlines), 0, 0);
}

/** 고른 글자 위에 주소를 붙여넣으면 글자를 갈지 않고 링크를 건다. 링크를 걸 수 없는 자리면 아무것도 하지 않는다. */
function linkSelection({ state, dispatch }: EditorView, text: string): boolean {
	const { schema, selection } = state;
	const href = pastedLink(text);
	const { link } = schema.marks;
	if (href === null || !link || selection.empty || !(selection instanceof TextSelection)) return false;
	if (!selection.$from.parent.type.allowsMarkType(link)) return false;
	const tr = state.tr;
	linkText(tr, selection, href);
	dispatch(tr);
	return true;
}

/** 이 편집기의 코드 블록에서 복사한 글자들. 코드에 걸 수 있는 마크를 함께 담는다. 코드 블록 밖의 것이 섞였으면 `null`이다. */
function copiedCode({ state: { schema } }: EditorView, html: string): Slice | null {
	if (!html.includes("data-pm-slice")) return null;
	const { body } = new DOMParser().parseFromString(html, "text/html");
	const blocks = BodyParser.fromSchema(schema).parseSlice(body, { preserveWhitespace: "full" }).content.content;
	if (blocks.length === 0 || blocks.some(({ type }) => type.name !== "codeBlock")) return null;
	const texts = blocks.flatMap((block, index) => [...(index > 0 ? [schema.text("\n")] : []), ...block.content.content]);
	return new Slice(Fragment.fromArray(texts), 0, 0);
}

/** 코드에서 복사한 것을 코드에 붙여넣는다. 기본 붙여넣기는 코드 안에서 글자만 남기므로 마크를 지키려면 직접 넣는다. */
function pasteCode(view: EditorView, html: string): boolean {
	const { $from, $to } = view.state.selection;
	if ($from.parent.type.name !== "codeBlock" || !$from.sameParent($to)) return false;
	const code = copiedCode(view, html);
	if (code) view.dispatch(view.state.tr.replaceSelection(code).scrollIntoView());
	return code !== null;
}

/**
 * 본문에 붙여넣고 끌어 놓을 때의 규칙. 파일은 피커 없이 그 자리에 올린다. 표 칸 · 코드 블록 · 각주에서는 파일을 받지 않는다. `site`는
 * 붙여넣는 때 사이트가 등록해 둔 맞춤 블록과 맞춤 마크를 준다.
 */
export function pasteRules(
	upload: (view: EditorView, files: readonly File[], pos: number) => void,
	site: () => PasteSite,
): EditorProps {
	const place = (view: EditorView, files: readonly File[], at: number) => {
		const { image } = view.state.schema.nodes;
		const $at = view.state.doc.resolve(at);
		if (image && !isInlineOnly($at)) upload(view, files, blockSpot($at, image));
	};
	return {
		transformPastedHTML: cleanPastedHtml,
		transformPasted: (slice, view) => {
			const { $from } = view.state.selection;
			const { parent } = $from;
			const isTable = slice.content.firstChild?.type.spec.tableRole !== undefined;
			if (parent.type.name === "footnote" || (parent.type.name === "tableCell" && !isTable)) {
				return inlineSlice(slice, parent);
			}
			return dropUnsavable(slice, $from, site());
		},
		handlePaste: (view, event) => {
			const files = [...(event.clipboardData?.files ?? [])];
			if (files.length === 0 && pasteCode(view, event.clipboardData?.getData("text/html") ?? "")) return true;
			const has = (type: string) => Boolean(event.clipboardData?.getData(type).trim());
			// 문서 편집기나 표에서 복사하면 서식 있는 글과 함께 그 모습을 찍은 그림도 온다. 그때는 글을 붙인다.
			// 파일을 복사해도 이름이 글로 딸려 올 수 있으므로 글만으로는 가리지 않는다.
			if (files.length === 0) return linkSelection(view, event.clipboardData?.getData("text/plain") ?? "");
			if (has("text/plain") && has("text/html")) return false;
			place(view, files, view.state.selection.to);
			return true;
		},
		handleDrop: (view, event, _slice, moved) => {
			const files = [...(event.dataTransfer?.files ?? [])];
			if (moved || files.length === 0) return false;
			const at = view.posAtCoords({ left: event.clientX, top: event.clientY });
			place(view, files, at?.pos ?? bodyEnd(view.state.doc));
			return true;
		},
	};
}
