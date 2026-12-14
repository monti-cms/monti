import { Button, Field, Icon, PrefixInput, ScrollArea, Select } from "@monti-cms/ui";
import { X } from "lucide-react";
import type { Collection, Entry, Folder, MediaItem } from "../../../data/types.ts";
import { flattenFolderTree } from "../../../entities/folder/model/tree.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { SchemaFields } from "./schema-fields.tsx";

export interface SettingsPanelProps {
	collectionKey: string;
	collection: Collection;
	slug: string | null;
	folderId: string | null;
	fields: Record<string, unknown>;
	omitFieldKey?: string;
	missingKeys: readonly string[];
	slugError?: string | null;
	folders: readonly Folder[];
	relationsByCollection: Record<string, readonly Entry[]>;
	mediaById: ReadonlyMap<string, MediaItem>;
	disabled?: boolean;
	loading?: boolean;
	onSlugChange: (next: string | null) => void;
	onFolderChange: (next: string | null) => void;
	onFieldChange: (key: string, value: unknown) => void;
	onClose?: () => void;
}

const ROOT_FOLDER = "__root__";

/** 슬러그 · 폴더 · 컬렉션 스키마 필드 묶음 (`글 설정` 패널과 `body: false` 중앙 폼 공용). */
export function EntryMetadataForm({
	collectionKey,
	collection,
	slug,
	folderId,
	fields,
	omitFieldKey,
	missingKeys,
	slugError,
	folders,
	relationsByCollection,
	mediaById,
	disabled = false,
	onSlugChange,
	onFolderChange,
	onFieldChange,
}: Omit<SettingsPanelProps, "onClose">) {
	const m = useMessages();
	const folderOptions = [
		{ value: ROOT_FOLDER, label: m.editor.panel.noFolder },
		...flattenFolderTree(folders).map(({ folder, depth }) => ({
			value: folder.id,
			label: depth === 0 ? folder.name : `${"— ".repeat(depth)}${folder.name}`,
			displayLabel: folder.name,
		})),
	];
	const resolvedSlugError = slugError ?? (missingKeys.includes("slug") ? m.editor.panel.slug : undefined);

	return (
		<div className="flex flex-col gap-4">
			<Field label={m.editor.panel.slug} error={resolvedSlugError}>
				<PrefixInput
					size="md"
					prefix={`/${collectionKey}/`}
					value={slug ?? ""}
					disabled={disabled}
					aria-label={m.editor.panel.slug}
					aria-invalid={Boolean(resolvedSlugError) || undefined}
					onChange={(event) => {
						const raw = event.target.value;
						onSlugChange(raw.trim() === "" ? null : raw);
					}}
				/>
			</Field>
			{folders.length > 0 || folderId !== null ? (
				<Field label={m.editor.panel.folder}>
					<Select
						size="md"
						aria-label={m.editor.panel.folder}
						disabled={disabled}
						value={folderId ?? ROOT_FOLDER}
						options={folderOptions}
						onValueChange={(next) => onFolderChange(next === ROOT_FOLDER ? null : next)}
					/>
				</Field>
			) : null}
			<SchemaFields
				fields={collection.fields}
				values={fields}
				omitKey={omitFieldKey}
				missingKeys={missingKeys}
				disabled={disabled}
				relationsByCollection={relationsByCollection}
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
		<aside
			aria-label={m.editor.settings}
			className="flex h-full w-85 flex-none flex-col overflow-hidden rounded-2xl border border-border bg-surface-1 shadow-card"
		>
			<div className="flex h-13 flex-none items-center justify-between border-divider border-b ps-5 pe-3">
				<h2 className="m-0 font-semibold text-ink text-type-heading">{m.editor.settings}</h2>
				{onClose ? (
					<Button variant="quiet" size="md" iconOnly aria-label={m.editor.panel.close} onClick={onClose}>
						<Icon icon={X} />
					</Button>
				) : null}
			</div>
			<ScrollArea>
				<div className="min-w-0 p-5">
					{loading ? (
						<output className="block py-8 text-center text-muted text-type-body">{m.list.loading}</output>
					) : (
						<EntryMetadataForm {...formProps} />
					)}
				</div>
			</ScrollArea>
		</aside>
	);
}
