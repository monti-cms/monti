import type { MarkDefinition } from "@monti-cms/core";
import { Button } from "@monti-cms/ui";
import { type Editor, useEditorState } from "@tiptap/react";
import { useEffect, useRef } from "react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { markLook } from "../../../shared/lib/editor-marks.ts";
import { useSiteBlocks } from "../../../shared/lib/site-blocks.ts";
import { attrFields, changeAttrs, initialAttrs } from "../model/zod-attrs.ts";
import { AttrForm } from "./attr-form.tsx";
import { editBody } from "./engine/body-host.tsx";
import { applyCustomMark, customMarkResults, removeCustomMark, selectedCustomMark } from "./engine/mark-edits.ts";

/** 맞춤 마크 하나를 보일 아이콘 · 이름과, 고른 글자에 그것을 걸고 푸는 일. */
export function useCustomMark(editor: Editor, { type }: MarkDefinition) {
	const selected = useEditorState({ editor, selector: () => selectedCustomMark(editor.state, type) });
	const { editorMarks } = useSiteBlocks();
	return {
		...markLook(editorMarks, type),
		...selected,
		apply: (patch: Record<string, unknown> = {}) => editBody(editor, (tr) => applyCustomMark(tr, type, patch)),
		remove: () => editBody(editor, (tr) => removeCustomMark(tr, type)),
	};
}

/** 고칠 속성이 없어 누르는 즉시 켜고 끄는 마크인지. */
export const isToggle = (definition: MarkDefinition): boolean => attrFields(definition).length === 0;

export interface CustomMarkFormProps {
	editor: Editor;
	definition: MarkDefinition;
	/** 걸거나 뺀 뒤에 부른다. */
	onDone: () => void;
	/** 이미 열린 창 안에 들어선 칸이라 첫 칸으로 초점을 옮긴다. */
	takeFocus?: boolean;
}

/** 맞춤 마크의 속성 창. 고른 글자 조각마다 합친 속성이 모두 정의에 맞아야 건다. */
export function CustomMarkForm({ editor, definition, onDone, takeFocus = false }: CustomMarkFormProps) {
	const m = useMessages().editor.custom;
	const { label, attrs, apply, remove } = useCustomMark(editor, definition);
	const form = useRef<HTMLFormElement>(null);
	useEffect(() => {
		if (takeFocus) form.current?.querySelector<HTMLElement>("input, textarea, button")?.focus();
	}, [takeFocus]);
	/** 칸의 값만 바꾼다. 고른 글자마다 이미 있던 다른 속성은 그대로 남는다. */
	const patchOf = (next: Record<string, unknown>) =>
		Object.fromEntries(attrFields(definition).map(({ name }) => [name, next[name]]));
	const check = (next: Record<string, unknown>) => {
		for (const result of customMarkResults(editor.state, definition.type, patchOf(next))) {
			const { errors } = changeAttrs(definition, result, {}, m);
			if (errors) return errors;
		}
		return null;
	};
	return (
		<AttrForm
			ref={form}
			label={label}
			definition={definition}
			initial={attrs ?? initialAttrs(definition).attrs}
			check={check}
			onSubmit={(next) => {
				apply(patchOf(next));
				onDone();
			}}
		>
			{attrs ? (
				<Button
					variant="quiet"
					size="sm"
					onClick={() => {
						remove();
						onDone();
					}}
				>
					{m.removeMark}
				</Button>
			) : null}
			<Button type="submit" variant="primary" size="sm">
				{m.applyMark}
			</Button>
		</AttrForm>
	);
}
