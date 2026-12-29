import { useLayoutEffect, useState } from "react";
import { type CollectionDraft, type FieldDraft, isChanged } from "../../model/schema-draft.ts";
import type { Collections } from "../../model/schema-edit.ts";
import { type CreatePlan, type DraftErrors, problemsLeft } from "../../model/schema-save.ts";
import type { CreatingKind, FormEditor, SettingsWork } from "../use-settings-work.ts";

interface CreateRules<D, Created> {
	kind: CreatingKind;
	/** 적은 것을 검사하고 초안의 컬렉션들에 넣는다. */
	plan: (schema: { collections: Collections; saved: Collections }, draft: D) => CreatePlan<Created>;
	onCreated: (created: Created) => void;
}

/** 새 컬렉션 · 새 필드 폼. 적는 동안은 폼 안에만 있고, 만들면 통합 초안에 들어간다. 적은 것이 있으면 화면 전체의 저장을 막는다. */
export function useCreateForm<D extends CollectionDraft | FieldDraft, Created>(
	{ collections, savedCollections: saved, pending, setCreating, editCollections }: SettingsWork,
	start: D,
	{ kind, plan, onCreated }: CreateRules<D, Created>,
): { editor: FormEditor<D>; dirty: boolean; submit: () => void } {
	const [blank] = useState(start);
	const [draft, setDraft] = useState(blank);
	const [errors, setErrors] = useState<DraftErrors>({});
	const [attempt, setAttempt] = useState(0);
	const dirty = isChanged(draft, blank);

	useLayoutEffect(() => {
		setCreating(dirty ? kind : null);
		return () => setCreating(null);
	}, [dirty, kind, setCreating]);

	const fail = (problems: DraftErrors) => {
		setErrors(problems);
		setAttempt(attempt + 1);
	};
	const submit = () => {
		if (!dirty || pending) return;
		const planned = plan({ collections, saved }, draft);
		if (planned.kind === "invalid") return fail(planned.errors);
		editCollections((edit) => ({ ...edit, mine: planned.collections }));
		onCreated(planned.created);
	};
	return {
		editor: {
			draft,
			errors,
			pending,
			attempt,
			round: 0,
			change: (patch) => {
				setDraft({ ...draft, ...patch });
				setErrors(problemsLeft(errors, patch));
			},
			report: (problem) => fail({ ...errors, ...problem }),
		},
		dirty,
		submit,
	};
}
