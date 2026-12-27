import { ConfirmDialog, Field, Input, Switch } from "@monti-cms/ui";
import { useEffect, useRef, useState } from "react";
import type { Collection, Schema } from "../../../data/types.ts";
import { errorMessage, useMessages } from "../../../shared/i18n/i18n.tsx";
import type { Messages } from "../../../shared/i18n/ko.ts";
import { upsertCollection, validateCollectionKey } from "../model/schema-edit-model.ts";
import { SchemaEditDialog } from "./settings-load-error.tsx";

export type CollectionDialogState =
	| { openId: number; kind: "create"; baseCollections: Schema["collections"] }
	| { openId: number; kind: "edit"; key: string; initial: Collection; baseCollections: Schema["collections"] }
	| null;

interface CollectionDialogProps {
	state: CollectionDialogState;
	pending: boolean;
	onClose: () => void;
	onCommit: (
		nextCollections: Schema["collections"],
		expectedCollections: Schema["collections"],
		selectedKey?: string,
	) => Promise<void>;
}

function keyErrorMessage(m: Messages, reason: "empty" | "forbidden" | "reserved" | "duplicate" | "tooLong"): string {
	const e = m.settings.collections.errors;
	if (reason === "empty") return e.keyEmpty;
	if (reason === "forbidden") return e.keyForbidden;
	if (reason === "reserved") return e.keyReserved;
	if (reason === "duplicate") return e.keyDuplicate;
	return e.keyTooLong;
}

function optionalText(raw: string): string | undefined {
	const trimmed = raw.trim();
	return trimmed.length > 0 ? trimmed : undefined;
}

/** 컬렉션 추가·수정 대화창. 수정 시 키는 고정하고 본문(`body`) 끄기는 삭제 확인 대화창을 거친다. */
export function CollectionDialog({ state, pending, onClose, onCommit }: CollectionDialogProps) {
	const m = useMessages();
	const d = m.settings.collections.collectionDialog;
	const isEdit = state?.kind === "edit";
	const openId = state?.openId ?? 0;

	const [key, setKey] = useState("");
	const [label, setLabel] = useState("");
	const [description, setDescription] = useState("");
	const [body, setBody] = useState(true);
	const [keyError, setKeyError] = useState<string | null>(null);
	const [submitError, setSubmitError] = useState<string | null>(null);
	const [bodyOffConfirm, setBodyOffConfirm] = useState(false);
	const stateRef = useRef(state);
	stateRef.current = state;

	// openId가 바뀔 때만 초안을 초기화한다(CONFLICT로 baseCollections만 갱신될 때는 사용자 입력을 보존한다).
	useEffect(() => {
		const current = stateRef.current;
		if (openId === 0 || current === null) {
			setBodyOffConfirm(false);
			return;
		}
		setKey(current.kind === "edit" ? current.key : "");
		setLabel(current.kind === "edit" ? (current.initial.label ?? "") : "");
		setDescription(current.kind === "edit" ? (current.initial.description ?? "") : "");
		setBody(current.kind === "edit" ? current.initial.body === true : true);
		setKeyError(null);
		setSubmitError(null);
		setBodyOffConfirm(false);
	}, [openId]);

	const runCommit = async () => {
		if (state === null || pending) return;
		setSubmitError(null);
		const base = state.baseCollections;
		let nextCollections: Schema["collections"];
		let targetKey: string;

		if (state.kind === "create") {
			const checked = validateCollectionKey(key, Object.keys(base));
			if (!checked.ok) {
				setKeyError(keyErrorMessage(m, checked.reason));
				return;
			}
			targetKey = checked.key;
			nextCollections = upsertCollection(base, targetKey, {
				label: optionalText(label),
				description: optionalText(description),
				body,
				fields: {},
			});
		} else {
			targetKey = state.key;
			if (!Object.hasOwn(base, targetKey)) {
				setSubmitError(m.settings.collections.errors.targetChanged);
				return;
			}
			const current = base[targetKey];
			if (!current) {
				setSubmitError(m.settings.collections.errors.targetChanged);
				return;
			}
			const initialLabel = state.initial.label ?? "";
			const initialDescription = state.initial.description ?? "";
			const initialBody = state.initial.body === true;
			nextCollections = upsertCollection(base, targetKey, {
				...current,
				label: label !== initialLabel ? optionalText(label) : current.label,
				description: description !== initialDescription ? optionalText(description) : current.description,
				body: body !== initialBody ? body : current.body,
			});
		}

		try {
			await onCommit(nextCollections, base, targetKey);
		} catch (error) {
			setSubmitError(errorMessage(m, error));
		}
	};

	const handleSubmit = () => {
		if (state === null || pending) return;
		setKeyError(null);
		setSubmitError(null);
		if (state.kind === "create") {
			const checked = validateCollectionKey(key, Object.keys(state.baseCollections));
			if (!checked.ok) {
				setKeyError(keyErrorMessage(m, checked.reason));
				return;
			}
		} else if (!Object.hasOwn(state.baseCollections, state.key)) {
			setSubmitError(m.settings.collections.errors.targetChanged);
			return;
		} else if ((state.baseCollections[state.key]?.body ?? state.initial.body) === true && !body) {
			setBodyOffConfirm(true);
			return;
		}
		void runCommit();
	};

	const displayName = state?.kind === "edit" ? (state.initial.label ?? state.key) : "";

	return (
		<>
			<SchemaEditDialog
				open={state !== null}
				title={isEdit ? d.editTitle : d.createTitle}
				submitLabel={isEdit ? m.settings.collections.submitSave : m.settings.collections.submitAdd}
				pending={pending}
				submitError={submitError}
				onClose={onClose}
				onSubmit={handleSubmit}
			>
				<Field label={d.keyLabel} error={keyError ?? undefined}>
					<Input
						value={key}
						placeholder={d.keyPlaceholder}
						readOnly={isEdit}
						disabled={isEdit || pending}
						onChange={(event) => {
							setKey(event.target.value);
							setKeyError(null);
							setSubmitError(null);
						}}
					/>
				</Field>

				<Field label={d.nameLabel}>
					<Input
						value={label}
						placeholder={d.namePlaceholder}
						disabled={pending}
						onChange={(event) => {
							setLabel(event.target.value);
							setSubmitError(null);
						}}
					/>
				</Field>

				<Field label={d.descriptionLabel}>
					<Input
						value={description}
						placeholder={d.descriptionPlaceholder}
						disabled={pending}
						onChange={(event) => {
							setDescription(event.target.value);
							setSubmitError(null);
						}}
					/>
				</Field>

				<div className="flex items-center justify-between gap-3 pt-1">
					<span className="font-semibold text-ink text-type-label">{d.bodyLabel}</span>
					<Switch aria-label={d.bodyLabel} checked={body} disabled={pending} onCheckedChange={setBody} />
				</div>
			</SchemaEditDialog>

			<ConfirmDialog
				open={bodyOffConfirm}
				onOpenChange={(open) => {
					if (!open) setBodyOffConfirm(false);
				}}
				title={d.bodyOffTitle(displayName)}
				description={d.bodyOffNote}
				confirmLabel={d.bodyOffConfirm}
				cancelLabel={m.cancel}
				danger
				onConfirm={() => {
					setBodyOffConfirm(false);
					void runCommit();
				}}
			/>
		</>
	);
}
