import {
	Banner,
	Button,
	ButtonLink,
	EmptyState,
	Field,
	MontiMotion,
	PageSection,
	Select,
	type SelectOption,
	Skeleton,
} from "@monti-cms/ui";
import { useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useId, useRef, useState } from "react";
import type { AiSettings } from "../../run/types.ts";
import { formatAiError } from "../model/error.ts";
import { aiKeyLabel } from "../model/keys.ts";
import { useAi } from "./ai-context.tsx";
import { LoadError, LoadErrorBanner } from "./load-error.tsx";
import { type StoredKey, useAiKeys, useAiModels, useAiSettings } from "./queries.ts";

/** `선택 안 함` 보기의 값. 키 ID는 UUID라 겹치지 않는다. */
const NONE = "none";

/** 고른 키의 모델 보기들. 저장된 모델이 공급자 목록에 없어도 지금 값으로 남긴다. */
function modelOptions(models: readonly { id: string; name?: string }[], current: string | null): SelectOption[] {
	const options = models.map((model) => ({ value: model.id, label: model.name ?? model.id }));
	if (current === null || options.some((option) => option.value === current)) return options;
	return [{ value: current, label: current }, ...options];
}

/** 기본 키 · 모델을 고르고 저장하는 폼. */
function SettingsForm({ saved, keys }: { saved: AiSettings; keys: readonly StoredKey[] }) {
	const { client, api, m } = useAi();
	const formId = useId();
	const queryClient = useQueryClient();
	const { queryKey } = useAiSettings();
	const [draft, setDraft] = useState<AiSettings | null>(null);
	const [status, setStatus] = useState<{ saving: boolean; saved: boolean; error: unknown }>({
		saving: false,
		saved: false,
		error: null,
	});
	/** 다시 그리기 전에 두 번 눌러도 한 번만 저장한다. */
	const locked = useRef(false);
	const { keyId, model } = draft ?? saved;
	const models = useAiModels(keyId);
	const dirty = keyId !== saved.keyId || model !== saved.model;
	const complete = keyId === null || model !== null;

	/** 고른 값을 바꾼다. `null`이면 고친 것을 버리고 저장된 값을 따른다. */
	function change(next: AiSettings | null): void {
		setDraft(next);
		setStatus({ saving: false, saved: false, error: null });
	}

	async function save(event: FormEvent): Promise<void> {
		event.preventDefault();
		if (locked.current || !dirty || !complete) return;
		locked.current = true;
		setStatus({ saving: true, saved: false, error: null });
		try {
			const next = await client.settings.update({ keyId, model });
			queryClient.setQueryData(queryKey, next);
			setDraft(null);
			setStatus({ saving: false, saved: true, error: null });
		} catch (error) {
			setStatus({ saving: false, saved: false, error });
		} finally {
			locked.current = false;
		}
	}

	return (
		<PageSection
			title={m.settings.title}
			actions={
				<>
					<span role="status" className="text-ink-soft text-type-caption">
						{status.saved ? m.settings.saved : null}
					</span>
					<Button variant="quiet" disabled={!dirty || status.saving} onClick={() => change(null)}>
						{m.settings.revert}
					</Button>
					<Button type="submit" form={formId} variant="primary" disabled={!dirty || !complete || status.saving}>
						{m.settings.save}
					</Button>
				</>
			}
		>
			<form id={formId} className="flex flex-col gap-4" onSubmit={(event) => void save(event)} noValidate>
				{status.error === null ? null : <Banner tone="error">{formatAiError(status.error, api.language)}</Banner>}
				<Field label={m.settings.key}>
					<Select
						aria-label={m.settings.key}
						options={[
							{ value: NONE, label: m.settings.none },
							...keys.map((key) => ({ value: key.id, label: aiKeyLabel(key) })),
						]}
						value={keyId ?? NONE}
						disabled={status.saving}
						onValueChange={(value) => {
							const next = value === NONE ? null : value;
							if (next !== keyId) change({ keyId: next, model: null });
						}}
					/>
				</Field>
				<Field label={m.settings.model}>
					<Select
						aria-label={m.settings.model}
						options={modelOptions(models.data ?? [], model)}
						value={model}
						placeholder={models.isFetching ? m.loading : m.settings.modelPlaceholder}
						disabled={keyId === null || status.saving}
						onValueChange={(value) => change({ keyId, model: value })}
					/>
				</Field>
				{models.isError ? (
					<LoadErrorBanner title={m.settings.modelsError} onRetry={() => void models.refetch()} />
				) : null}
			</form>
		</PageSection>
	);
}

/** `설정 > AI` 탭. */
export function SettingsTab() {
	const { api, m } = useAi();
	const settings = useAiSettings();
	const keys = useAiKeys();
	if (settings.data === undefined || keys.data === undefined) {
		if (settings.isError || keys.isError) {
			const retry = () => {
				if (settings.isError) void settings.refetch();
				if (keys.isError) void keys.refetch();
			};
			return <LoadError title={m.settingsError} onRetry={retry} />;
		}
		return (
			<div role="status" aria-label={m.loading} className="max-w-160">
				<Skeleton corner="control" height="control" motion="delayed" />
			</div>
		);
	}
	if (keys.data.length === 0) {
		return (
			<div className="flex min-h-60 flex-1 items-center justify-center py-12">
				<EmptyState
					illustration={<MontiMotion state="empty" size="lg" />}
					title={m.settings.noKeysTitle}
					action={
						<ButtonLink variant="primary" href={api.href("/tools/keys")}>
							{m.settings.noKeysLink}
						</ButtonLink>
					}
				/>
			</div>
		);
	}
	return (
		<div className="max-w-160">
			<SettingsForm saved={settings.data} keys={keys.data} />
		</div>
	);
}
