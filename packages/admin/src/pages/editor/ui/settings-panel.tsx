import { Field, FloatingPanel, Input } from "@monti-cms/ui";
import type { Collection, Entry, MediaItem } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { SchemaFields } from "./schema-fields.tsx";

export interface SettingsPanelProps {
	collection: Collection;
	slug: string | null;
	fields: Record<string, unknown>;
	omitFieldKey?: string;
	missingKeys: readonly string[];
	slugError?: string | null;
	relationsByCollection: Record<string, readonly Entry[]>;
	creatableCollections?: ReadonlySet<string>;
	creatingRelation?: boolean;
	onCreateRelation?: (collection: string, name: string) => Promise<string | null>;
	mediaById: ReadonlyMap<string, MediaItem>;
	disabled?: boolean;
	loading?: boolean;
	onSlugChange: (next: string | null) => void;
	onFieldChange: (key: string, value: unknown) => void;
	onClose?: () => void;
}

/** 슬러그 · 컬렉션 스키마 필드 묶음 (`글 설정` 패널과 `body: false` 상세 패널 공용). */
export function EntryMetadataForm({
	collection,
	slug,
	fields,
	omitFieldKey,
	missingKeys,
	slugError,
	relationsByCollection,
	creatableCollections,
	creatingRelation = false,
	onCreateRelation,
	mediaById,
	disabled = false,
	onSlugChange,
	onFieldChange,
}: Omit<SettingsPanelProps, "onClose" | "loading">) {
	const m = useMessages();
	const resolvedSlugError = slugError ?? (missingKeys.includes("slug") ? m.editor.panel.slug : undefined);

	return (
		<div className="flex flex-col gap-4">
			<Field label={m.editor.panel.slug} error={resolvedSlugError}>
				<Input
					size="md"
					value={slug ?? ""}
					placeholder={m.editor.panel.slugPlaceholder}
					disabled={disabled}
					aria-label={m.editor.panel.slug}
					aria-invalid={Boolean(resolvedSlugError) || undefined}
					onChange={(event) => {
						const raw = event.target.value;
						onSlugChange(raw.trim() === "" ? null : raw);
					}}
				/>
			</Field>
			<SchemaFields
				fields={collection.fields}
				values={fields}
				omitKey={omitFieldKey}
				missingKeys={missingKeys}
				disabled={disabled}
				relationsByCollection={relationsByCollection}
				creatableCollections={creatableCollections}
				creatingRelation={creatingRelation}
				onCreateRelation={onCreateRelation}
				mediaById={mediaById}
				onChange={onFieldChange}
			/>
		</div>
	);
}

/** `body: true` 글 편집 화면의 오른쪽 `글 설정` 카드 패널. */
export function SettingsPanel({ onClose, loading = false, ...formProps }: SettingsPanelProps) {
	const m = useMessages();
	return (
		<FloatingPanel width="md" title={m.editor.settings} closeLabel={m.editor.panel.close} onClose={onClose}>
			{loading ? (
				<output className="block py-8 text-center text-ink-soft text-type-body">{m.list.loading}</output>
			) : (
				<EntryMetadataForm {...formProps} />
			)}
		</FloatingPanel>
	);
}
