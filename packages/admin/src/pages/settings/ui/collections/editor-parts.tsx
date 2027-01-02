import { Banner, Field, Input, Switch, Textarea } from "@monti-cms/ui";
import { type FormEvent, type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { useMessages } from "../../../../shared/i18n/i18n.tsx";
import { isComposingKey } from "../../../../shared/lib/keyboard.ts";
import { fieldAttributes } from "../../model/field-attributes.ts";
import type { CollectionDraft, FieldDraft } from "../../model/schema-draft.ts";
import { suggestSchemaKey } from "../../model/schema-keys.ts";
import type { DraftErrors } from "../../model/schema-save.ts";
import type { FormEditor } from "../use-settings-work.ts";

// 컬렉션 폼과 필드 폼이 함께 쓰는 칸.

interface EditorProps<D extends CollectionDraft | FieldDraft> {
	editor: FormEditor<D>;
}

/** 칸 하나로 보여 줄 수 없는 문제: 항목 전체의 문제와, 만든 뒤에는 칸이 없는 관계 대상. */
function useItemMessage({ item, to }: DraftErrors, hasTargetField: boolean): string | undefined {
	const { problems } = useMessages().settings.collections;
	if (item !== undefined) return item === "duplicate" ? problems.key.duplicate : problems[item];
	return to !== undefined && !hasTargetField ? problems.target : undefined;
}

/**
 * 폼의 틀. 입력칸에서 Enter를 누르거나 폼 밖의 버튼(`id`로 잇는다)을 누르면 `onSubmit`을 부른다. 저장하려다 문제를 찾으면 그 칸으로
 * 초점을 옮긴다.
 */
export function EditorForm<D extends CollectionDraft | FieldDraft>({
	editor: { errors, attempt },
	id,
	hasTargetField = false,
	onSubmit,
	children,
}: EditorProps<D> & { id?: string; hasTargetField?: boolean; onSubmit: () => void; children: ReactNode }) {
	const formRef = useRef<HTMLFormElement>(null);
	const message = useItemMessage(errors, hasTargetField);
	useEffect(() => {
		if (attempt > 0) formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
	}, [attempt]);

	const submit = (event: FormEvent | KeyboardEvent) => {
		event.preventDefault();
		onSubmit();
	};
	const handleKeyDown = (event: KeyboardEvent) => {
		if (event.key !== "Enter" || event.defaultPrevented || isComposingKey(event)) return;
		if (event.target instanceof HTMLInputElement) submit(event);
	};
	return (
		<form ref={formRef} id={id} className="flex flex-col gap-4" onSubmit={submit} onKeyDown={handleKeyDown} noValidate>
			{message ? <Banner tone="error">{message}</Banner> : null}
			{children}
		</form>
	);
}

/** 이름 · (새로 만들 때만) 키 · 설명 칸. 키는 직접 고치기 전까지 이름을 따라 제안한다. */
export function IdentityFields<D extends CollectionDraft | FieldDraft>({
	editor: { draft, errors, pending, change },
	withKey = false,
}: EditorProps<D> & { withKey?: boolean }) {
	const m = useMessages().settings.collections;
	const patch = change as (patch: Partial<CollectionDraft | FieldDraft>) => void;
	const [isKeyTyped, setKeyTyped] = useState(false);
	const rename = (label: string) => patch(withKey && !isKeyTyped ? { label, key: suggestSchemaKey(label) } : { label });
	return (
		<>
			<Field label={m[fieldAttributes.label.labelKey]}>
				<Input value={draft.label} disabled={pending} onChange={(event) => rename(event.target.value)} />
			</Field>
			{withKey ? (
				<Field label={m.key} error={errors.key && m.problems.key[errors.key]}>
					<Input
						value={draft.key}
						disabled={pending}
						spellCheck={false}
						autoComplete="off"
						placeholder={m.keyPlaceholder}
						onChange={(event) => {
							setKeyTyped(true);
							patch({ key: event.target.value });
						}}
					/>
				</Field>
			) : null}
			<Field label={m[fieldAttributes.description.labelKey]}>
				<Textarea
					rows={2}
					value={draft.description}
					disabled={pending}
					onChange={(event) => patch({ description: event.target.value })}
				/>
			</Field>
		</>
	);
}

/** 본문 사용 스위치. */
export function BodySwitch({ editor: { draft, pending, change } }: EditorProps<CollectionDraft>) {
	const m = useMessages().settings.collections;
	return (
		<Switch
			layout="row"
			label={m.body}
			checked={draft.body}
			disabled={pending}
			onCheckedChange={(body) => change({ body })}
		/>
	);
}
