import { type FormEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Schema } from "../../../../data/types.ts";
import { useMessages } from "../../../../shared/i18n/i18n.tsx";
import { type CollectionDraft, type FieldDraft, isChanged } from "../../model/schema-draft.ts";
import type { Collections } from "../../model/schema-edit.ts";
import { afterOwnWrite, type OwnWrite } from "../../model/schema-merge.ts";
import type { DraftErrors, SavePlan } from "../../model/schema-save.ts";
import { useMountedRef } from "../use-mounted-ref.ts";
import type { useSchemaWrite } from "../use-schema-write.ts";

/** 편집 폼들이 컬렉션 탭에서 받는 것. */
export interface CollectionsEditing {
	/** 지금 화면이 보는 컬렉션 맵. */
	collections: Collections;
	pending: boolean;
	write: ReturnType<typeof useSchemaWrite>["write"];
	onDirtyChange: (dirty: boolean) => void;
	/** 이 폼의 저장이 진행 중인지. 줄 옮기기 같은 다른 쓰기는 세지 않는다. */
	onSavingChange: (saving: boolean) => void;
	/** 이 탭이 폼 밖에서 마지막으로 저장한 것. */
	ownWrite: OwnWrite | null;
	/** 폼이 닫힌 뒤에 돌아온 오류를 화면 위에 띄운다. */
	onLateError: (message: string | null) => void;
}

/** 값이 지워지는 저장이라 먼저 묻는 것. */
type Asking = Extract<SavePlan, { kind: "confirmBranches" | "confirmBody" }>;

/** 첫 수정에서 잡아 두는 편집 하나. */
interface Edit<D> {
	/** 고치기 시작할 때의 맵. 무엇을 바꿨는지 여기에 견준다. */
	base: Collections;
	/**
	 * 저장할 때 `expected`로 보낼 맵. 이 초안의 저장이 충돌하면 다시 읽은 최신 맵으로, 이 맵을 기준으로 줄을 옮겨 저장했으면 그
	 * 결과로 바뀐다. 그 밖에 새로 들어온 맵으로 바꾸면 다른 사람의 수정을 충돌 없이 덮는다.
	 */
	expected: Collections;
	written: D;
	/** 지워도 된다고 답한 것. 충돌 뒤 범위가 넓어지면 다시 묻는다. */
	confirmed: Asking | null;
}

interface EditorRules<D> {
	/** 맵에서 이 폼의 저장된 값을 읽는다. 사라졌으면 `undefined`. */
	read: (collections: Collections) => D | undefined;
	/** 저장할 맵을 `expected` 위에 만든다. */
	plan: (edit: Edit<D>, confirmed: Asking | null) => SavePlan;
	onSaved?: (updated: Schema, written: D) => void;
}

const problemsLeft = (errors: DraftErrors, patch: object): DraftErrors => {
	if ("type" in patch) return {};
	const isTouched = (name: string) => name in patch || (name === "options" && "pending" in patch);
	return Object.fromEntries(Object.entries(errors).filter(([name]) => !isTouched(name)));
};

/**
 * 컬렉션 탭의 폼 하나가 초안을 쥐고 저장하는 일. 손대지 않은 동안은 서버 값을 따르고, 첫 수정에서 그때의 맵을 붙잡아
 * 저장 기준(`expected`)으로 쓴다. 충돌하면 초안을 둔 채 기준만 최신으로 바꾸고, 사용자가 다시 저장할 때 새로 검사한다.
 */
export function useSchemaEditor<D extends CollectionDraft | FieldDraft>(
	{ collections, pending, write, onDirtyChange, onSavingChange, ownWrite, onLateError }: CollectionsEditing,
	{ read, plan, onSaved }: EditorRules<D>,
) {
	const m = useMessages();
	const mountedRef = useMountedRef();
	const formRef = useRef<HTMLFormElement>(null);
	const [opened] = useState(() => read(collections));
	const [edit, setEdit] = useState<Edit<D> | null>(null);
	const [errors, setErrors] = useState<DraftErrors>({});
	const [message, setMessage] = useState<string | null>(null);
	const [asking, setAsking] = useState<Asking | null>(null);
	const [round, setRound] = useState(0);

	const savedIn = (map: Collections) => (read(map) ?? opened) as D;
	const saved = savedIn(edit?.base ?? collections);
	const draft = edit?.written ?? saved;
	const dirty = edit !== null;

	useLayoutEffect(() => {
		onDirtyChange(dirty);
		return () => onDirtyChange(false);
	}, [dirty, onDirtyChange]);

	const [saving, setSaving] = useState(false);
	useLayoutEffect(() => {
		onSavingChange(saving);
		return () => onSavingChange(false);
	}, [saving, onSavingChange]);

	useLayoutEffect(() => {
		if (ownWrite) setEdit((prev) => prev && { ...prev, expected: afterOwnWrite(prev.expected, ownWrite) });
	}, [ownWrite]);

	useEffect(() => {
		if (Object.keys(errors).length > 0) formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
	}, [errors]);

	const change = (patch: Partial<D>) => {
		const from = edit ?? { base: collections, expected: collections, written: saved, confirmed: null };
		const written = { ...from.written, ...patch };
		setEdit(isChanged<CollectionDraft | FieldDraft>(written, savedIn(from.base)) ? { ...from, written } : null);
		setErrors(problemsLeft(errors, patch));
		setMessage(null);
	};

	const send = (current: Edit<D>, next: Collections) => {
		setEdit(current);
		setSaving(true);
		void write(
			{ collections: next, expected: { collections: current.expected } },
			{
				onSaved: (updated) => {
					if (!mountedRef.current) return;
					setEdit(null);
					setRound((prev) => prev + 1);
					onSaved?.(updated, current.written);
				},
				onConflict: (latest) => setEdit((prev) => prev && { ...prev, expected: latest.collections }),
				onError: (text) => (mountedRef.current ? setMessage(text) : onLateError(text)),
			},
		).finally(() => setSaving(false));
	};

	const save = (confirmed: Asking | null) => {
		if (edit === null || pending) return;
		const next = plan(edit, confirmed);
		setErrors(next.kind === "invalid" ? next.errors : {});
		setMessage(next.kind === "rejected" ? m.settings.collections.problems[next.reason] : null);
		setAsking(next.kind === "confirmBranches" || next.kind === "confirmBody" ? next : null);
		if (next.kind === "save") send({ ...edit, confirmed }, next.collections);
	};

	return {
		formRef,
		draft,
		dirty,
		/** 저장을 마치거나 되돌릴 때마다 오르는 수. 한 번의 편집에만 딸린 화면 상태를 여기에 묶는다. */
		round,
		pending,
		errors,
		message,
		change,
		/** 저장하지 않고 칸 하나의 문제만 알린다. */
		report: (problem: DraftErrors) => setErrors({ ...errors, ...problem }),
		submit: (event: FormEvent) => {
			event.preventDefault();
			save(edit?.confirmed ?? null);
		},
		revert: () => {
			setEdit(null);
			setRound((prev) => prev + 1);
			setErrors({});
			setMessage(null);
		},
		asking,
		answer: (confirmed: boolean) => {
			setAsking(null);
			if (confirmed) save(asking);
		},
	};
}

export type SchemaEditor<D extends CollectionDraft | FieldDraft> = ReturnType<typeof useSchemaEditor<D>>;
