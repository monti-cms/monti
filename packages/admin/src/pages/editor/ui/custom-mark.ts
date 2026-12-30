import type { MarkDefinition } from "@monti-cms/core";
import { type Editor, useEditorState } from "@tiptap/react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { type EditorMarkConfigs, markLook } from "../../../shared/lib/editor-marks.ts";
import { useSiteBlocks } from "../../../shared/lib/site-blocks.ts";
import { markForm } from "../model/mark-form.ts";
import { type AttrErrors, changeAttrs } from "../model/zod-attrs.ts";
import { editBody } from "./engine/body-host.tsx";
import {
	applyCustomMark,
	customMarkOn,
	customMarkResults,
	markAround,
	removeCustomMark,
	selectedRanges,
} from "./engine/mark-edits.ts";

/** 맞춤 마크를 보일 아이콘 · 이름과 고치는 방법. `size`는 속성 창의 크기다. */
export function markView(editorMarks: EditorMarkConfigs | undefined, definition: MarkDefinition) {
	const look = markLook(editorMarks, definition.type);
	const form = markForm(definition, look.Editor !== undefined);
	return { ...look, form, size: form.auto === "fields" && !look.Editor ? ("md" as const) : ("sm" as const) };
}

/** 맞춤 마크 하나를 보이고 고치는 일. 고른 글자를, `at`을 주면 그 자리의 글자에 걸린 마크 하나를 고친다. */
export function useCustomMark(editor: Editor, definition: MarkDefinition, at?: number) {
	const { type } = definition;
	const m = useMessages().editor.custom;
	const { editorMarks } = useSiteBlocks();
	/** 고칠 글자의 지금 자리. */
	const targets = () => {
		if (at === undefined) return selectedRanges(editor.state.selection);
		const range = markAround(editor.state, at, type);
		return range ? [range] : [];
	};
	const current = useEditorState({ editor, selector: () => customMarkOn(editor.state.doc, targets(), type) });
	const remove = () => editBody(editor, (tr) => removeCustomMark(tr, targets(), type));
	/** 글자 조각마다 넘긴 속성을 합쳐 검사하고, 처음 맞지 않는 조각의 오류를 돌려준다. */
	const check = (patch: Readonly<Record<string, unknown>>): AttrErrors | null => {
		const results = customMarkResults(editor.state.doc, targets(), type, patch);
		if (results.length === 0) return { "": m.invalid };
		for (const result of results) {
			const { errors } = changeAttrs(definition, result, {}, m);
			if (errors) return errors;
		}
		return null;
	};
	/** 넘긴 속성만 바꾼다. 글자마다 이미 있던 다른 속성은 남는다. 하나라도 맞지 않으면 아무것도 바꾸지 않고 오류를 돌려준다. */
	const change = (patch: Readonly<Record<string, unknown>>, options?: { focus: boolean }): AttrErrors | null => {
		const errors = check(patch);
		if (!errors) editBody(editor, (tr) => applyCustomMark(tr, targets(), type, patch), options);
		return errors;
	};
	return {
		...markView(editorMarks, definition),
		...current,
		check,
		change,
		remove,
		toggle: () => (current.active ? remove() : editBody(editor, (tr) => applyCustomMark(tr, targets(), type, {}))),
	};
}

export type CustomMark = ReturnType<typeof useCustomMark>;
