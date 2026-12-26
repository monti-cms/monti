import { Banner, Button, Dialog, Field, Input, SecretInput, Select } from "@monti-cms/ui";
import { useEffect, useState } from "react";
import type { ApiKey } from "../../../data/types.ts";
import { AdminClientError } from "../../../shared/api/client.ts";
import { errorMessage, useMessages } from "../../../shared/i18n/i18n.tsx";
import type { Messages } from "../../../shared/i18n/ko.ts";
import {
	KEY_SERVICE_PRESETS,
	type KeyFormErrors,
	validateKeyCheckInput,
	validateKeyForm,
} from "../model/tools-model.ts";

const CUSTOM_SERVICE_VALUE = "__custom__";

const SERVICE_LABELS: Record<(typeof KEY_SERVICE_PRESETS)[number], string> = {
	openai: "OpenAI",
	anthropic: "Anthropic",
	google: "Google",
	openrouter: "OpenRouter",
};

export type KeyDialogState = { kind: "create" } | { kind: "edit"; item: ApiKey } | null;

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

/** API 키 추가·수정 대화창. 저장 전 연결 확인과 인라인 검증·중복 오류를 함께 처리한다. */
export function KeyDialog({ state, pending, onClose, onCreate, onUpdate, onCheck }: KeyDialogProps) {
	const m = useMessages();
	const isEdit = state?.kind === "edit";
	const editingItem = state?.kind === "edit" ? state.item : null;

	const [servicePick, setServicePick] = useState<string>("");
	const [customService, setCustomService] = useState("");
	const [name, setName] = useState("");
	const [secret, setSecret] = useState("");
	const [errors, setErrors] = useState<KeyFormErrors>({});
	const [duplicateError, setDuplicateError] = useState<string | null>(null);
	const [submitError, setSubmitError] = useState<string | null>(null);
	const [checking, setChecking] = useState(false);
	const [checkFeedback, setCheckFeedback] = useState<{ tone: "info" | "error"; message: string } | null>(null);

	useEffect(() => {
		if (state === null) return;
		setServicePick(state.kind === "edit" ? state.item.service : "");
		setCustomService("");
		setName(state.kind === "edit" ? state.item.name : "");
		setSecret("");
		setErrors({});
		setDuplicateError(null);
		setSubmitError(null);
		setChecking(false);
		setCheckFeedback(null);
	}, [state]);

	const resolvedService = servicePick === CUSTOM_SERVICE_VALUE ? customService : servicePick;
	const busy = pending || checking;

	const handleCheck = async () => {
		if (busy) return;
		const checkingStored = isEdit && editingItem !== null && secret.trim().length === 0;
		const request = checkingStored
			? { ok: true as const, data: { id: editingItem.id } }
			: validateKeyCheckInput({ service: isEdit ? (editingItem?.service ?? "") : resolvedService, secret });
		if (!request.ok) {
			setErrors((prev) => ({ ...prev, ...request.errors }));
			return;
		}
		setErrors((prev) => ({ ...prev, service: undefined, secret: undefined }));
		setCheckFeedback(null);
		setChecking(true);
		try {
			await onCheck(request.data);
			setCheckFeedback({ tone: "info", message: m.keys.checkOk });
		} catch (error) {
			setCheckFeedback({ tone: "error", message: keyCheckErrorMessage(m, error, checkingStored) });
		} finally {
			setChecking(false);
		}
	};

	const handleSubmit = async () => {
		if (busy || state === null) return;
		setDuplicateError(null);
		setSubmitError(null);
		const validated = validateKeyForm(state.kind, {
			service: isEdit ? (editingItem?.service ?? "") : resolvedService,
			name,
			secret,
		});
		if (!validated.ok) {
			setErrors(validated.errors);
			return;
		}
		setErrors({});
		try {
			if (validated.mode === "create") await onCreate(validated.data);
			else if (editingItem !== null) await onUpdate({ id: editingItem.id, ...validated.data });
		} catch (error) {
			if (error instanceof AdminClientError && error.code === "CONFLICT") {
				setDuplicateError(m.keys.duplicateError);
			} else {
				setSubmitError(errorMessage(m, error));
			}
		}
	};

	const serviceOptions = [
		...KEY_SERVICE_PRESETS.map((value) => ({ value, label: SERVICE_LABELS[value] })),
		{ value: CUSTOM_SERVICE_VALUE, label: m.keys.form.customService },
	];

	return (
		<Dialog
			open={state !== null}
			onOpenChange={(open) => {
				if (!open && !busy) onClose();
			}}
			title={isEdit ? m.keys.editTitle : m.keys.createTitle}
			actions={
				<>
					<Button variant="quiet" size="md" disabled={busy} onClick={onClose}>
						{m.cancel}
					</Button>
					<Button variant="secondary" size="md" disabled={busy} onClick={() => void handleCheck()}>
						{checking ? m.keys.checking : m.keys.check}
					</Button>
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

				<Field label={m.keys.form.service} error={errors.service ? m.keys.form.required : undefined}>
					{isEdit ? (
						<Input value={editingItem?.service ?? ""} readOnly disabled />
					) : (
						<div className="flex flex-col gap-2">
							<Select
								aria-label={m.keys.form.service}
								value={servicePick || null}
								placeholder={m.keys.form.servicePlaceholder}
								options={serviceOptions}
								disabled={busy}
								onValueChange={(value) => {
									setServicePick(value ?? "");
									setErrors((prev) => ({ ...prev, service: undefined }));
									setCheckFeedback(null);
								}}
							/>
							{servicePick === CUSTOM_SERVICE_VALUE ? (
								<Input
									aria-label={m.keys.form.customService}
									placeholder={m.keys.form.customServicePlaceholder}
									value={customService}
									disabled={busy}
									onChange={(event) => {
										setCustomService(event.target.value);
										setErrors((prev) => ({ ...prev, service: undefined }));
										setCheckFeedback(null);
									}}
								/>
							) : null}
						</div>
					)}
				</Field>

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
