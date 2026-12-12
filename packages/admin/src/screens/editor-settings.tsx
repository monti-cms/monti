import {
	Button,
	Field,
	FieldSuggestion,
	FloatingPanel,
	Icon,
	Input,
	Menu,
	MenuItem,
	PrefixInput,
	Select,
	Switch,
	TagField,
	TagFieldAdd,
	Textarea,
} from "@monti-cms/ui";
import { ImageOff } from "lucide-react";
import { type ReactNode, useState } from "react";
import type { Field as SchemaField } from "../data/types.ts";
import type { FieldProposal } from "../entities/ai/model/types.ts";
import { titleFieldKey, titleOf } from "../entities/entry/model/entry.ts";
import { useFixtures } from "../shared/api/provider.tsx";
import { useMessages } from "../shared/i18n/i18n.tsx";
import { MediaPickerDialog } from "./media-picker.tsx";

// 편집 화면 오른쪽의 글 설정 패널(따로 여닫는다): 주소 · 대표 이미지(보관함 선택) · 요약 · 글쓴이와 폴더 · 태그,
// 그리고 스키마에 정의된 나머지 필드(`role` 같은 select · text · number · boolean · date)를 동적으로 그린다.

/** 패널이 고치는 글의 값. */
export interface EntrySettings {
	slug: string;
	folder: string | null;
	fields: Record<string, unknown>;
}

/** 묶음 사이의 가는 선. */
function Rule() {
	return <hr className="m-0 border-0 border-divider border-t" />;
}

function Section({ children }: { children: ReactNode }) {
	return <div className="flex flex-col gap-4">{children}</div>;
}

const KNOWN_KEYS = new Set(["cover", "summary", "author", "tags"]);

export function EntrySettingsPanel({
	collection,
	value,
	onChange,
	summaryProposal,
	onSummaryProposal,
	onClose,
}: {
	collection: string;
	value: EntrySettings;
	onChange: (next: EntrySettings) => void;
	/** 요약 칸에 걸린 AI 제안(아직 정하지 않은 것). */
	summaryProposal: FieldProposal | undefined;
	onSummaryProposal: (accept: boolean) => void;
	onClose: () => void;
}) {
	const m = useMessages();
	const fixtures = useFixtures();
	const [pickingMediaKey, setPickingMediaKey] = useState<string | null>(null);
	const fields: Record<string, SchemaField> = fixtures.schema.collections[collection]?.fields ?? {};
	const titleKey = titleFieldKey(fixtures, collection);
	const labelOf = (key: string) => fields[key]?.label ?? key;
	const setField = (key: string, next: unknown) => onChange({ ...value, fields: { ...value.fields, [key]: next } });
	const entriesOf = (to: string) => fixtures.entries.filter((entry) => entry.collection === to);
	const images = fixtures.media.filter((file) => file.mime_type.startsWith("image/"));
	const cover = images.find((file) => file.id === value.fields.cover);
	const tagIds = Array.isArray(value.fields.tags) ? (value.fields.tags as string[]) : [];
	const folders = fixtures.folders.filter((folder) => folder.scope === collection);
	const extraFields = Object.entries(fields).filter(([key]) => key !== titleKey && !KNOWN_KEYS.has(key));

	return (
		<>
			<FloatingPanel title={m.editor.settings} width="md" onClose={onClose} closeLabel={m.editor.panel.close}>
				<div className="flex flex-col gap-6">
					<Section>
						<Field label={m.editor.panel.slug}>
							<PrefixInput
								prefix={`/${collection}/`}
								aria-label={m.editor.panel.slug}
								value={value.slug}
								onChange={(event) => onChange({ ...value, slug: event.target.value })}
							/>
						</Field>
						{fields.cover?.type === "media" ? (
							<Field label={labelOf("cover")}>
								<div className="flex items-start gap-3">
									{cover === undefined ? (
										<div className="flex h-18 w-32 flex-none items-center justify-center rounded-lg bg-field text-muted">
											<Icon icon={ImageOff} />
										</div>
									) : (
										<img
											src={cover.url}
											alt={cover.filename}
											className="h-18 w-32 flex-none rounded-lg bg-field object-cover"
										/>
									)}
									<div className="flex flex-col items-start gap-1.5">
										<Button variant="secondary" size="sm" onClick={() => setPickingMediaKey("cover")}>
											{m.editor.panel.change}
										</Button>
										{cover === undefined ? null : (
											<Button variant="secondary" size="sm" onClick={() => setField("cover", null)}>
												{m.editor.panel.remove}
											</Button>
										)}
									</div>
								</div>
							</Field>
						) : null}
					</Section>

					{fields.summary ? (
						<>
							<Rule />
							<Field label={labelOf("summary")}>
								{summaryProposal ? (
									<FieldSuggestion onReject={() => onSummaryProposal(false)} onAccept={() => onSummaryProposal(true)}>
										{summaryProposal.value}
									</FieldSuggestion>
								) : (
									<Textarea
										rows={3}
										aria-label={labelOf("summary")}
										value={String(value.fields.summary ?? "")}
										onChange={(event) => setField("summary", event.target.value)}
									/>
								)}
							</Field>
						</>
					) : null}

					<Rule />
					<Section>
						<div className="grid grid-cols-2 gap-3">
							{fields.author?.type === "relation" ? (
								<Field label={labelOf("author")}>
									<Select
										aria-label={labelOf("author")}
										value={typeof value.fields.author === "string" ? value.fields.author : null}
										onValueChange={(next) => setField("author", next)}
										placeholder={m.editor.panel.none}
										options={entriesOf(fields.author.to).map((entry) => ({
											value: entry.id,
											label: titleOf(entry),
										}))}
									/>
								</Field>
							) : null}
							<Field label={m.editor.panel.folder}>
								<Select
									aria-label={m.editor.panel.folder}
									value={value.folder ?? "root"}
									onValueChange={(next) => onChange({ ...value, folder: next === "root" ? null : next })}
									options={[
										{ value: "root", label: m.editor.panel.noFolder },
										...folders.map((folder) => ({ value: folder.id, label: folder.name })),
									]}
								/>
							</Field>
						</div>
						{fields.tags?.type === "relation" ? (
							<Field label={labelOf("tags")}>
								<TagField
									items={tagIds.flatMap((id) => {
										const tag = fixtures.entries.find((entry) => entry.id === id);
										return tag === undefined ? [] : [{ id, label: titleOf(tag) }];
									})}
									onRemove={(id) =>
										setField(
											"tags",
											tagIds.filter((other) => other !== id),
										)
									}
									removeLabel={m.editor.panel.removeTag}
									add={
										<Menu trigger={<TagFieldAdd>{m.editor.panel.addTag}</TagFieldAdd>}>
											{entriesOf(fields.tags.to)
												.filter((tag) => !tagIds.includes(tag.id))
												.map((tag) => (
													<MenuItem key={tag.id} onClick={() => setField("tags", [...tagIds, tag.id])}>
														{titleOf(tag)}
													</MenuItem>
												))}
										</Menu>
									}
								/>
							</Field>
						) : null}
					</Section>

					{extraFields.length > 0 ? (
						<>
							<Rule />
							<Section>
								{extraFields.map(([key, field]) => {
									const label = field.label ?? key;
									const raw = value.fields[key];
									if (field.type === "select" || field.type === "relation") {
										const options =
											field.type === "select"
												? field.options.map((opt) => ({ value: opt, label: opt }))
												: entriesOf(field.to).map((entry) => ({ value: entry.id, label: titleOf(entry) }));
										return (
											<Field key={key} label={label}>
												<Select
													aria-label={label}
													value={typeof raw === "string" ? raw : null}
													onValueChange={(next) => setField(key, next)}
													placeholder={m.editor.panel.none}
													options={options}
												/>
											</Field>
										);
									}
									if (field.type === "boolean") {
										return (
											<Switch
												key={key}
												label={label}
												checked={Boolean(raw)}
												onCheckedChange={(checked) => setField(key, checked)}
											/>
										);
									}
									if (field.type === "number") {
										return (
											<Field key={key} label={label}>
												<Input
													type="number"
													aria-label={label}
													value={raw === null || raw === undefined ? "" : String(raw)}
													onChange={(event) =>
														setField(key, event.target.value === "" ? null : Number(event.target.value))
													}
												/>
											</Field>
										);
									}
									if (field.type === "date") {
										return (
											<Field key={key} label={label}>
												<Input
													type="date"
													aria-label={label}
													value={typeof raw === "string" ? raw : ""}
													onChange={(event) => setField(key, event.target.value || null)}
												/>
											</Field>
										);
									}
									if (field.type === "media") {
										const picked = images.find((file) => file.id === raw);
										return (
											<Field key={key} label={label}>
												<div className="flex items-center gap-2">
													<span className="min-w-0 flex-1 truncate text-label text-type-label">
														{picked ? picked.filename : m.editor.panel.none}
													</span>
													<Button variant="secondary" size="sm" onClick={() => setPickingMediaKey(key)}>
														{m.editor.panel.change}
													</Button>
												</div>
											</Field>
										);
									}
									return (
										<Field key={key} label={label}>
											<Input
												aria-label={label}
												value={raw === null || raw === undefined ? "" : String(raw)}
												onChange={(event) => setField(key, event.target.value)}
											/>
										</Field>
									);
								})}
							</Section>
						</>
					) : null}
				</div>
			</FloatingPanel>

			<MediaPickerDialog
				open={pickingMediaKey !== null}
				onOpenChange={(open) => {
					if (!open) setPickingMediaKey(null);
				}}
				onPick={(file) => {
					if (pickingMediaKey) setField(pickingMediaKey, file.id);
				}}
			/>
		</>
	);
}
