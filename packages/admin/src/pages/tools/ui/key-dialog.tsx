import { Banner, Button, Dialog, Field, Input, SecretInput } from "@monti-cms/ui";
import { useEffect, useState } from "react";
import type { ApiKey, KeyServiceInfo } from "../../../data/types.ts";
import { AdminClientError } from "../../../shared/api/client.ts";
import { errorMessage, useMessages } from "../../../shared/i18n/i18n.tsx";
import type { Messages } from "../../../shared/i18n/ko.ts";
import { type KeyFormErrors, validateKeyForm } from "../model/tools-model.ts";
import { CodeName } from "./key-row.tsx";

/** `checkable`은 키의 서비스를 등록한 플러그인이 있어 연결을 확인할 수 있는지다. */
export type KeyDialogState =
	| { kind: "create"; service: KeyServiceInfo }
	| { kind: "edit"; item: ApiKey; checkable: boolean }
	| null;

export interface KeyDialogProps {
	state: KeyDialogState;
	pending: boolean;
	onClose: () => void;
	onCreate: (input: { service: string; name: string; secret: string }) => Promise<void>;
	onUpdate: (input: { id: string; name: string; secret?: string }) => Promise<void>;
	onCheck: (input: { service: string; secret: string } | { id: string }) => Promise<void>;
}

function keyCheckErrorMessage(m: Messages, error: unknown, stored: boolean): string {
	if (error instanceof AdminClientError) {
		if (error.code === "BAD_REQUEST") return m.keys.checkBadRequest;
		if (error.code === "NOT_FOUND") return stored ? m.keys.checkStoredNotFound : m.keys.checkNotFound;
	}
	return m.keys.checkError;
}

/** 서비스가 정해진 API 키 등록·수정 대화창. 저장 전 연결 확인과 인라인 검증·중복 오류를 함께 처리한다. */
export function KeyDialog({ state: openState, pending, onClose, onCreate, onUpdate, onCheck }: KeyDialogProps) {
	const m = useMessages();
	// 닫히는 동안에도 마지막 제목과 버튼을 그대로 보인다.
	const [state, setState] = useState(openState);
	if (openState !== null && openState !== state) setState(openState);
	const isEdit = state?.kind === "edit";
	const editingItem = state?.kind === "edit" ? state.item : null;

	const [name, setName] = useState("");
	const [secret, setSecret] = useState("");
	const [errors, setErrors] = useState<KeyFormErrors>({});
	const [duplicateError, setDuplicateError] = useState<string | null>(null);
	const [submitError, setSubmitError] = useState<string | null>(null);
	const [checking, setChecking] = useState(false);
	const [checkFeedback, setCheckFeedback] = useState<{ tone: "info" | "error"; message: string } | null>(null);

	useEffect(() => {
		if (openState === null) return;
		setName(openState.kind === "edit" ? openState.item.name : "");
		setSecret("");
		setErrors({});
		setDuplicateError(null);
		setSubmitError(null);
		setChecking(false);
		setCheckFeedback(null);
	}, [openState]);

	const service = state?.kind === "edit" ? state.item.service : (state?.service.service ?? "");
	const busy = pending || checking;

	const handleCheck = async () => {
		if (busy || openState === null) return;
		const typedSecret = secret.trim();
		const checkingStored = editingItem !== null && typedSecret.length === 0;
		if (!checkingStored && typedSecret.length === 0) {
			setErrors((prev) => ({ ...prev, secret: true }));
			return;
		}
		setErrors((prev) => ({ ...prev, secret: undefined }));
		setCheckFeedback(null);
		setChecking(true);
		try {
			await onCheck(checkingStored ? { id: editingItem.id } : { service, secret: typedSecret });
			setCheckFeedback({ tone: "info", message: m.keys.checkOk });
		} catch (error) {
			setCheckFeedback({ tone: "error", message: keyCheckErrorMessage(m, error, checkingStored) });
		} finally {
			setChecking(false);
		}
	};

	const handleSubmit = async () => {
		if (busy || openState === null || state === null) return;
		setDuplicateError(null);
		setSubmitError(null);
		const validated = validateKeyForm(state.kind, { name, secret });
		if (!validated.ok) {
			setErrors(validated.errors);
			return;
		}
		setErrors({});
		try {
			if (validated.mode === "create") await onCreate({ service, ...validated.data });
			else if (editingItem !== null) await onUpdate({ id: editingItem.id, ...validated.data });
		} catch (error) {
			if (error instanceof AdminClientError && error.code === "CONFLICT") {
				setDuplicateError(m.keys.duplicateError);
			} else {
				setSubmitError(errorMessage(m, error));
			}
		}
	};

	return (
		<Dialog
			open={openState !== null}
			onOpenChange={(open) => {
				if (!open && !busy) onClose();
			}}
			title={
				<span className="inline-flex min-w-0 max-w-full items-baseline gap-2">
					<span className="min-w-0 truncate">
						{state?.kind === "create" ? m.keys.registerFor(state.service.label) : m.keys.editTitle}
					</span>
					<CodeName>{service}</CodeName>
				</span>
			}
			actions={
				<>
					<Button variant="quiet" size="md" disabled={busy} onClick={onClose}>
						{m.cancel}
					</Button>
					{state?.kind === "edit" && !state.checkable ? null : (
						<Button variant="secondary" size="md" disabled={busy} onClick={() => void handleCheck()}>
							{checking ? m.keys.checking : m.keys.check}
						</Button>
					)}
					<Button variant="primary" size="md" disabled={busy} onClick={() => void handleSubmit()}>
						{isEdit ? m.keys.form.save : m.keys.form.submit}
					</Button>
				</>
			}
		>
			<form
				noValidate
				className="flex flex-col gap-4"
				onSubmit={(event) => {
					event.preventDefault();
					void handleSubmit();
				}}
			>
				{submitError ? <Banner tone="error">{submitError}</Banner> : null}
				{checkFeedback ? <Banner tone={checkFeedback.tone}>{checkFeedback.message}</Banner> : null}

				<Field label={m.keys.form.name} error={duplicateError ?? (errors.name ? m.keys.form.required : undefined)}>
					<Input
						placeholder={m.keys.form.namePlaceholder}
						value={name}
						disabled={busy}
						onChange={(event) => {
							setName(event.target.value);
							setErrors((prev) => ({ ...prev, name: undefined }));
							setDuplicateError(null);
						}}
					/>
				</Field>

				<Field label={m.keys.form.secret} error={errors.secret ? m.keys.form.required : undefined}>
					<SecretInput
						placeholder={isEdit ? m.keys.form.secretEditPlaceholder : m.keys.form.secretPlaceholder}
						value={secret}
						disabled={busy}
						autoComplete="off"
						onChange={(event) => {
							setSecret(event.target.value);
							setErrors((prev) => ({ ...prev, secret: undefined }));
							setCheckFeedback(null);
						}}
					/>
				</Field>
			</form>
		</Dialog>
	);
}
