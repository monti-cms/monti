import { Banner, Button, Dialog, Field, Input, SecretInput } from "@monti-cms/ui";
import { useEffect, useId, useRef, useState } from "react";
import type { ApiKey, KeyServiceInfo } from "../../../data/types.ts";
import { AdminClientError } from "../../../shared/api/client.ts";
import { errorMessage, useMessages } from "../../../shared/i18n/i18n.tsx";
import type { Messages } from "../../../shared/i18n/ko.ts";
import { isComposingKey } from "../../../shared/lib/keyboard.ts";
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

type FocusTarget = "name" | "secret" | "check" | "submit";

/**
 * 요청하는 동안 꺼진 칸과 버튼은 초점을 잃는다. 돌려주는 `setTarget`에 초점을 둘 곳을 정하면, `busy`가 풀려 다시 켜진 뒤
 * 그곳으로 초점을 옮긴다.
 */
function useFocusWhenIdle(busy: boolean) {
	const [target, setTarget] = useState<FocusTarget | null>(null);
	const controls = {
		name: useRef<HTMLInputElement>(null),
		secret: useRef<HTMLInputElement>(null),
		check: useRef<HTMLButtonElement>(null),
		submit: useRef<HTMLButtonElement>(null),
	};
	const control = target === null ? null : controls[target];
	useEffect(() => {
		if (busy || control === null) return;
		control.current?.focus();
		setTarget(null);
	}, [busy, control]);
	return { controls, setTarget };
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
	const formId = useId();
	const { controls, setTarget: focusWhenIdle } = useFocusWhenIdle(busy);

	const handleCheck = async () => {
		if (busy || openState === null) return;
		const typedSecret = secret.trim();
		const checkingStored = editingItem !== null && typedSecret.length === 0;
		if (!checkingStored && typedSecret.length === 0) {
			setErrors((prev) => ({ ...prev, secret: true }));
			focusWhenIdle("secret");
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
			focusWhenIdle("check");
		}
	};

	const handleSubmit = async () => {
		if (busy || openState === null || state === null) return;
		setDuplicateError(null);
		setSubmitError(null);
		const validated = validateKeyForm(state.kind, { name, secret });
		if (!validated.ok) {
			setErrors(validated.errors);
			focusWhenIdle(validated.errors.name ? "name" : "secret");
			return;
		}
		setErrors({});
		try {
			if (validated.mode === "create") await onCreate({ service, ...validated.data });
			else if (editingItem !== null) await onUpdate({ id: editingItem.id, ...validated.data });
		} catch (error) {
			if (error instanceof AdminClientError && error.code === "CONFLICT") {
				setDuplicateError(m.keys.duplicateError);
				focusWhenIdle("name");
			} else {
				setSubmitError(errorMessage(m, error));
				focusWhenIdle("submit");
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
				// 비밀 키를 넣기 전에 어느 서비스인지 끝까지 읽을 수 있게, 길면 줄이지 않고 줄을 바꾼다.
				<span className="flex flex-wrap items-baseline gap-x-2 whitespace-normal">
					<span className="wrap-anywhere min-w-0">
						{state?.kind === "create" ? m.keys.registerFor(state.service.label) : m.keys.editTitle}
					</span>
					<CodeName>{service}</CodeName>
				</span>
			}
			closeLabel={m.keys.close}
			actions={
				<>
					<Button variant="quiet" size="md" disabled={busy} onClick={onClose}>
						{m.cancel}
					</Button>
					{state?.kind === "edit" && !state.checkable ? null : (
						<Button
							ref={controls.check}
							variant="secondary"
							size="md"
							disabled={busy}
							onClick={() => void handleCheck()}
						>
							{checking ? m.keys.checking : m.keys.check}
						</Button>
					)}
					<Button ref={controls.submit} type="submit" form={formId} variant="primary" size="md" disabled={busy}>
						{isEdit ? m.keys.form.save : m.keys.form.submit}
					</Button>
				</>
			}
		>
			<form
				id={formId}
				noValidate
				className="flex flex-col gap-4"
				onSubmit={(event) => {
					event.preventDefault();
					void handleSubmit();
				}}
				onKeyDown={(event) => {
					// 한글 조합을 끝내는 Enter로 등록되지 않도록 칸의 Enter를 직접 받는다. 보기 버튼의 Enter는 그대로 둔다.
					if (event.key !== "Enter" || !(event.target instanceof HTMLInputElement)) return;
					event.preventDefault();
					if (!isComposingKey(event)) void handleSubmit();
				}}
			>
				{submitError ? <Banner tone="error">{submitError}</Banner> : null}
				{checkFeedback ? <Banner tone={checkFeedback.tone}>{checkFeedback.message}</Banner> : null}

				<Field label={m.keys.form.name} error={duplicateError ?? (errors.name ? m.keys.form.required : undefined)}>
					<Input
						ref={controls.name}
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
						ref={controls.secret}
						showLabel={m.keys.form.showSecret}
						hideLabel={m.keys.form.hideSecret}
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
