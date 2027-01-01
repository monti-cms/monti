import { FloatingPanel } from "@monti-cms/ui";
import type { ReactNode } from "react";
import type { Collection, Entry, Schema } from "../../../data/types.ts";
import { SchemaFields } from "../../../entities/field/ui/schema-fields.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { SlugField } from "./slug-field.tsx";

export interface SettingsPanelProps {
	schema?: Schema;
	collection: Collection;
	slug: string | null;
	fields: Record<string, unknown>;
	/** 제목으로 쓰는 필드. 이 값으로 주소를 만든다. */
	titleKey: string;
	omitFieldKey?: string;
	missingKeys: readonly string[];
	slugError?: string | null;
	relationsByCollection: Record<string, readonly Entry[]>;
	creatableCollections?: ReadonlySet<string>;
	creatingRelation?: boolean;
	onCreateRelation?: (collection: string, name: string) => Promise<string | null>;
	disabled?: boolean;
	loading?: boolean;
	onSlugChange: (next: string | null) => void;
	onFieldChange: (key: string, value: unknown) => void;
	/** 번역 글에서 칸 이름 옆에 설 원문 상태 단추. */
	renderSource?: (key: string, label: string) => ReactNode;
	/** 번역 글의 원문 값. 빈 글자 칸에 자리 표시로 보인다. */
	sourceValues?: Record<string, unknown>;
	onClose?: () => void;
}

/** 슬러그 · 컬렉션 스키마 필드 묶음 (`글 설정` 패널과 `body: false` 상세 패널 공용). */
export function EntryMetadataForm({
	schema,
	collection,
	slug,
	fields,
	titleKey,
	omitFieldKey,
	missingKeys,
	slugError,
	relationsByCollection,
	creatableCollections,
	creatingRelation = false,
	onCreateRelation,
	disabled = false,
	onSlugChange,
	onFieldChange,
	renderSource,
	sourceValues,
}: Omit<SettingsPanelProps, "onClose" | "loading">) {
	const m = useMessages();
	const resolvedSlugError = slugError ?? (missingKeys.includes("slug") ? m.editor.panel.slug : undefined);

	return (
		<div className="flex flex-col gap-4">
			<SlugField
				value={slug}
				title={String(fields[titleKey] ?? "")}
				error={resolvedSlugError}
				disabled={disabled}
				onChange={onSlugChange}
			/>
			<SchemaFields
				schema={schema}
				fields={collection.fields}
				values={fields}
				omitKey={omitFieldKey}
				missingKeys={missingKeys}
				disabled={disabled}
				relationsByCollection={relationsByCollection}
				creatableCollections={creatableCollections}
				creatingRelation={creatingRelation}
				onCreateRelation={onCreateRelation}
				onChange={onFieldChange}
				renderSource={renderSource}
				sourceValues={sourceValues}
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
