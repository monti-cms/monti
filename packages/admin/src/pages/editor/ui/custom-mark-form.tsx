import type { MarkDefinition } from "@monti-cms/core";
import { Button, Icon, Tooltip } from "@monti-cms/ui";
import type { Editor } from "@tiptap/react";
import { Eraser } from "lucide-react";
import { useState } from "react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { markForm } from "../model/mark-form.ts";
import { type AttrErrors, type AttrField, initialAttrs, typedValue } from "../model/zod-attrs.ts";
import { AttrForm } from "./attr-form.tsx";
import { type CustomMark, useCustomMark } from "./custom-mark.ts";
import { FocusFirst } from "./focus-first.tsx";
import { LineForm } from "./line-form.tsx";
import { MarkEditorFrame } from "./mark-editor-frame.tsx";
import type { EditSession } from "./use-edit-session.ts";

interface AutoFormProps {
	definition: MarkDefinition;
	mark: CustomMark;
	/** 걸거나 뺀 뒤에 부른다. */
	onDone: () => void;
}

/** 속성이 한 줄 글 하나인 마크의 폼. 링크 주소를 고칠 때와 같은 모양이다. */
function LineMarkForm({ field, mark, onDone }: Omit<AutoFormProps, "definition"> & { field: AttrField }) {
	const m = useMessages().editor.custom;
	const { name } = field;
	const [typed, setTyped] = useState(String(mark.attrs?.[name] ?? field.fallback ?? ""));
	const [errors, setErrors] = useState<AttrErrors | null>(null);
	const reason = errors?.[name];
	return (
		<LineForm
			name={mark.label}
			label={name}
			placeholder={mark.label}
			value={typed}
			error={
				reason ? (
					<>
						<span className="sr-only">{name}: </span>
						{reason}
					</>
				) : (
					errors?.[""]
				)
			}
			submitLabel={m.applyMark}
			onChange={(next) => {
				setTyped(next);
				setErrors(null);
			}}
			onSubmit={() => {
				const refused = mark.change({ [name]: typedValue(field, typed) });
				if (refused) setErrors(refused);
				else onDone();
			}}
			action={
				mark.attrs ? (
					<Tooltip label={m.removeMark}>
						<Button
							variant="quiet"
							size="sm"
							iconOnly
							aria-label={m.removeMark}
							onClick={() => {
								mark.remove();
								onDone();
							}}
						>
							<Icon icon={Eraser} size="sm" />
						</Button>
					</Tooltip>
				) : null
			}
		/>
	);
}

/** 정의에서 만든 마크의 폼. 고른 글자 조각마다 합친 속성이 모두 정의에 맞아야 건다. */
function AutoMarkForm({ definition, mark, onDone }: AutoFormProps) {
	const m = useMessages().editor.custom;
	const { auto, fields, canAdd } = markForm(definition, false);
	const [first] = fields;
	const isUsable = auto !== "none" && (canAdd || mark.attrs !== null);
	if (isUsable && auto === "line" && first) return <LineMarkForm field={first} mark={mark} onDone={onDone} />;
	const remove = mark.attrs ? (
		<Button
			variant="quiet"
			size="sm"
			onClick={() => {
				mark.remove();
				onDone();
			}}
		>
			{m.removeMark}
		</Button>
	) : null;
	if (!isUsable) {
		return (
			<div className="flex items-center justify-between gap-2">
				<p className="m-0 text-ink-soft text-type-label">{m.editorFailed}</p>
				{remove}
			</div>
		);
	}
	/** 칸의 값만 바꾼다. 고른 글자마다 이미 있던 다른 속성은 그대로 남는다. */
	const patchOf = (next: Record<string, unknown>) => Object.fromEntries(fields.map(({ name }) => [name, next[name]]));
	const form = (
		<AttrForm
			label={mark.label}
			definition={definition}
			initial={mark.attrs ?? initialAttrs(definition).attrs}
			check={(next) => mark.check(patchOf(next))}
			onSubmit={(next) => {
				mark.change(patchOf(next));
				onDone();
			}}
		>
			{remove}
			<Button type="submit" variant="primary" size="sm">
				{m.applyMark}
			</Button>
		</AttrForm>
	);
	// `Editor` 대신 설 때는 창이 내용만큼만 넓으므로 칸 목록의 폭을 스스로 정한다.
	return mark.Editor ? <div className="w-64">{form}</div> : form;
}

export interface CustomMarkFormProps {
	editor: Editor;
	definition: MarkDefinition;
	/** 고칠 마크의 자리. 없으면 고른 글자에 건다. */
	at?: number;
	/** 이 폼이 선 창. 닫혀 사라지는 동안은 `null`이다. */
	session: EditSession | null;
	/** 창을 닫을 때 부른다. */
	onDone: () => void;
	/** 이미 열린 창 안에 들어선 것이라 첫 칸으로 초점을 옮긴다. */
	takeFocus?: boolean;
}

/** 맞춤 마크의 속성을 고치는 창의 내용. 사이트의 `Editor`가 있으면 그것을, 없으면 정의에서 만든 폼을 그린다. 제목은 두지 않는다. */
export function CustomMarkForm({ editor, definition, at, session, onDone, takeFocus = false }: CustomMarkFormProps) {
	const mark = useCustomMark(editor, definition, at);
	const auto = (
		<FocusFirst active={takeFocus}>
			<AutoMarkForm definition={definition} mark={mark} onDone={onDone} />
		</FocusFirst>
	);
	return mark.Editor ? (
		<MarkEditorFrame
			editor={editor}
			definition={definition}
			mark={mark}
			session={session}
			onDone={onDone}
			takeFocus={takeFocus}
			fallback={auto}
		/>
	) : (
		auto
	);
}
