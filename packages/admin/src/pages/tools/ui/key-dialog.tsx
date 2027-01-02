import { Banner, Button, Dialog, Field, Input, SecretInput, Select } from "@monti-cms/ui";
import { useId } from "react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { isComposingKey } from "../../../shared/lib/keyboard.ts";
import { serviceName } from "../model/key-groups.ts";
import { CodeName } from "./key-row.tsx";
import { type KeyFormOptions, useKeyForm } from "./use-key-form.ts";

export interface KeyDialogProps extends KeyFormOptions {
	onClose: () => void;
}

/**
 * API 키 등록·수정 대화창. 저장 전 연결 확인과 인라인 검증·중복 오류를 함께 처리한다. 서비스가 여럿인 플러그인에 등록할 때만 공급자를
 * 고르고, 나머지는 서비스가 제목에 정해져 있다.
 */
export function KeyDialog({ onClose, ...options }: KeyDialogProps) {
	const m = useMessages();
	const formId = useId();
	const form = useKeyForm(options);
	const { state, draft, info, errors, busy, controls } = form;
	const isEdit = state?.kind === "edit";
	const choices = state?.kind === "create" && state.services.length > 1 ? state.services : null;
	const required = m.keys.form.required;

	const title = isEdit
		? m.keys.editTitle
		: choices === null
			? m.keys.registerFor(info?.label ?? "")
			: m.keys.addFor(state?.title ?? "");
	// 이름이 같은 서비스는 식별자의 끝만 다를 수 있어, 고르기 칸에서 잘리는 식별자를 칸 아래에 끝까지 적는다.
	const isTwin = choices !== null && info !== undefined && serviceName(info, choices) !== info.label;

	return (
		<Dialog
			open={options.openState !== null}
			onOpenChange={(open) => {
				if (!open && !busy) onClose();
			}}
			title={
				// 비밀 키를 넣기 전에 어느 서비스인지 끝까지 읽을 수 있게, 길면 줄이지 않고 줄을 바꾼다.
				<span className="flex flex-wrap items-baseline gap-x-2 whitespace-normal">
					<span className="wrap-anywhere min-w-0">{title}</span>
					{choices === null ? <CodeName>{draft.service}</CodeName> : null}
				</span>
			}
			description={info?.description}
			closeLabel={m.keys.close}
			finalFocus={state?.kind === "create" ? state.opener : undefined}
			actions={
				<>
					<Button variant="quiet" size="md" disabled={busy} onClick={onClose}>
						{m.cancel}
					</Button>
					{info === undefined ? null : (
						<Button
							ref={controls.check}
							variant="secondary"
							size="md"
							disabled={busy}
							onClick={() => void form.check()}
						>
							{form.checking ? m.keys.checking : m.keys.check}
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
					void form.submit();
				}}
				onKeyDown={(event) => {
					// 한글 조합을 끝내는 Enter로 등록되지 않도록 칸의 Enter를 직접 받는다. 보기 버튼의 Enter는 그대로 둔다.
					if (event.key !== "Enter" || !(event.target instanceof HTMLInputElement)) return;
					event.preventDefault();
					if (!isComposingKey(event)) void form.submit();
				}}
			>
				{form.submitError ? <Banner tone="error">{form.submitError}</Banner> : null}
				{form.feedback ? <Banner tone={form.feedback.tone}>{form.feedback.message}</Banner> : null}

				{choices === null ? null : (
					<Field label={m.keys.form.provider} help={isTwin ? <CodeName>{draft.service}</CodeName> : undefined}>
						<Select
							aria-label={m.keys.form.provider}
							options={choices.map((choice) => ({ value: choice.service, label: serviceName(choice, choices) }))}
							value={draft.service}
							disabled={busy}
							onValueChange={form.changeService}
						/>
					</Field>
				)}

				<Field label={m.keys.form.name} error={form.duplicateError ?? (errors.name ? required : undefined)}>
					<Input
						ref={controls.name}
						placeholder={m.keys.form.namePlaceholder}
						value={draft.name}
						disabled={busy}
						onChange={(event) => form.change("name", event.target.value)}
					/>
				</Field>

				{info?.baseUrl ? (
					<Field
						label={m.keys.form.baseUrl}
						error={errors.baseUrl && { required, invalid: m.keys.form.baseUrlInvalid }[errors.baseUrl]}
					>
						<Input
							ref={controls.baseUrl}
							inputMode="url"
							autoComplete="off"
							spellCheck={false}
							placeholder={m.keys.form.baseUrlPlaceholder}
							value={draft.baseUrl}
							disabled={busy}
							onChange={(event) => form.change("baseUrl", event.target.value)}
						/>
					</Field>
				) : null}

				<Field
					label={m.keys.form.secret}
					error={errors.secret === "baseUrlChanged" ? m.keys.form.secretForBaseUrl : errors.secret && required}
				>
					<SecretInput
						ref={controls.secret}
						showLabel={m.keys.form.showSecret}
						hideLabel={m.keys.form.hideSecret}
						placeholder={isEdit ? m.keys.form.secretEditPlaceholder : m.keys.form.secretPlaceholder}
						value={draft.secret}
						disabled={busy}
						autoComplete="off"
						onChange={(event) => form.change("secret", event.target.value)}
					/>
				</Field>
			</form>
		</Dialog>
	);
}
