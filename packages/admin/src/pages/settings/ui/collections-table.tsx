import {
	Badge,
	Button,
	Icon,
	Menu,
	MenuItem,
	MenuSeparator,
	PageCanvas,
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@monti-cms/ui";
import { Ellipsis } from "lucide-react";
import { Fragment, useState } from "react";
import type { Collection, Field, Schema } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { Messages } from "../../../shared/i18n/ko.ts";
import { useResizableColumns } from "../../../shared/ui/data-table.tsx";
import { isIntegerIndexKey, type ValueField } from "../model/schema-edit-model.ts";
import type { DescribedField } from "../model/settings-model.ts";

const READONLY_COLUMNS = [
	{ id: "label", defaultSize: 240, minPx: 140 },
	{ id: "key", defaultSize: 150, minPx: 100 },
	{ id: "type", defaultSize: 110, minPx: 84 },
	{ id: "rules", defaultSize: 280, minPx: 140 },
] as const;

const DEV_COLUMNS = [...READONLY_COLUMNS, { id: "actions", defaultSize: 56, minPx: 52, fixed: true }] as const;

function formatFieldRule(field: DescribedField, schema: Schema, m: Messages): string {
	if (field.type === "text" && field.max !== undefined) return m.settings.collections.maxChars(field.max);
	if (field.type === "select" && field.options) {
		const list = field.options.join(", ");
		return field.many ? `${list} (${m.settings.collections.many})` : list;
	}
	if (field.type === "media" && field.many) return m.settings.collections.many;
	if (field.type === "relation" && field.to) {
		const targetLabel = schema.collections[field.to]?.label ?? field.to;
		return m.settings.collections.relationTo(targetLabel, field.many === true);
	}
	if (field.type === "conditional" && field.options) return field.options.join(", ");
	return "";
}

function RequiredMark({ required, label }: { required: boolean; label: string }) {
	if (!required) return null;
	return (
		<>
			<span aria-hidden="true" className="font-semibold text-danger">
				*
			</span>
			<span className="sr-only">{label}</span>
		</>
	);
}

export interface CollectionsFieldTableProps {
	schema: Schema;
	collection: Collection;
	described: readonly DescribedField[];
	isDev: boolean;
	pending: boolean;
	onEditField: (fieldKey: string, field: Field) => void;
	onAddSubfield: (fieldKey: string, branches: readonly string[]) => void;
	onMoveField: (fieldKey: string, delta: -1 | 1) => void;
	onDeleteField: (fieldKey: string, label: string) => void;
	onEditSubfield: (fieldKey: string, branch: string, subKey: string, sub: ValueField) => void;
	onMoveSubfield: (fieldKey: string, branch: string, subKey: string, delta: -1 | 1) => void;
	onDeleteSubfield: (fieldKey: string, branch: string, subKey: string, label: string) => void;
}

/** 컬렉션의 8종 최상위 필드와 조건부 분기 하위 필드를 단일 4열(개발 서버는 작업 메뉴 포함 5열) 표로 렌더링한다. */
export function CollectionsFieldTable({
	schema,
	collection,
	described,
	isDev,
	pending,
	onEditField,
	onAddSubfield,
	onMoveField,
	onDeleteField,
	onEditSubfield,
	onMoveSubfield,
	onDeleteSubfield,
}: CollectionsFieldTableProps) {
	const m = useMessages();
	const [columnWidths, setColumnWidths] = useState<Record<string, number> | undefined>(undefined);
	const { tableRef, getHeadProps } = useResizableColumns({
		columns: isDev ? DEV_COLUMNS : READONLY_COLUMNS,
		savedWidths: columnWidths,
		onResize: setColumnWidths,
		onReset: () => setColumnWidths(undefined),
	});
	const fieldKeys = Object.keys(collection.fields);

	return (
		<PageCanvas>
			<Table ref={tableRef} layout="fixed" bleed>
				<TableHeader>
					<TableRow>
						<TableHead {...getHeadProps(0, m.list.resizeColumn(m.settings.collections.columns.label))}>
							{m.settings.collections.columns.label}
						</TableHead>
						<TableHead {...getHeadProps(1, m.list.resizeColumn(m.settings.collections.columns.key))}>
							{m.settings.collections.columns.key}
						</TableHead>
						<TableHead {...getHeadProps(2, m.list.resizeColumn(m.settings.collections.columns.type))}>
							{m.settings.collections.columns.type}
						</TableHead>
						<TableHead {...getHeadProps(3, m.list.resizeColumn(m.settings.collections.columns.rules))}>
							{m.settings.collections.columns.rules}
						</TableHead>
						{isDev ? <TableHead align="end" /> : null}
					</TableRow>
				</TableHeader>
				<TableBody>
					{described.map((field, index) => {
						const rawField = collection.fields[field.key] as Field;
						const canUp = index > 0 && !isIntegerIndexKey(field.key) && !isIntegerIndexKey(fieldKeys[index - 1] ?? "");
						const canDown =
							index < fieldKeys.length - 1 &&
							!isIntegerIndexKey(field.key) &&
							!isIntegerIndexKey(fieldKeys[index + 1] ?? "");
						return (
							<Fragment key={field.key}>
								<TableRow data-field-key={field.key}>
									<TableCell grow>
										<span className="flex min-w-0 items-center gap-1">
											<span className="min-w-0 truncate font-medium text-ink">{field.label}</span>
											<RequiredMark required={field.required} label={m.settings.collections.required} />
										</span>
									</TableCell>
									<TableCell>
										<span className="font-mono text-ink-soft">{field.key}</span>
									</TableCell>
									<TableCell>
										<span className="text-ink-soft">{m.settings.collections.types[field.type]}</span>
									</TableCell>
									<TableCell>
										<span className="truncate text-ink-soft">{formatFieldRule(field, schema, m)}</span>
									</TableCell>
									{isDev ? (
										<TableCell align="end">
											<Menu
												align="end"
												trigger={
													<Button
														variant="quiet"
														size="xs"
														iconOnly
														disabled={pending}
														aria-label={m.settings.collections.fieldMore(field.key)}
													>
														<Icon icon={Ellipsis} size="sm" />
													</Button>
												}
											>
												<MenuItem disabled={pending} onClick={() => onEditField(field.key, rawField)}>
													{m.settings.collections.editField}
												</MenuItem>
												{rawField.type === "conditional" && Object.keys(rawField.options).length > 0 ? (
													<MenuItem
														disabled={pending}
														onClick={() => onAddSubfield(field.key, Object.keys(rawField.options))}
													>
														{m.settings.collections.addSubfield}
													</MenuItem>
												) : null}
												<MenuItem disabled={pending || !canUp} onClick={() => onMoveField(field.key, -1)}>
													{m.settings.languages.up}
												</MenuItem>
												<MenuItem disabled={pending || !canDown} onClick={() => onMoveField(field.key, 1)}>
													{m.settings.languages.down}
												</MenuItem>
												<MenuSeparator />
												<MenuItem danger disabled={pending} onClick={() => onDeleteField(field.key, field.label)}>
													{m.settings.collections.deleteField}
												</MenuItem>
											</Menu>
										</TableCell>
									) : null}
								</TableRow>
								{field.branches?.map((branch) =>
									branch.fields.length === 0 ? (
										<TableRow key={`${field.key}:${branch.name}:empty`}>
											<TableCell grow>
												<span className="flex min-w-0 items-center gap-2 ps-4">
													<Badge>{branch.name}</Badge>
													<span className="truncate text-ink-soft">{m.settings.collections.emptyBranch}</span>
												</span>
											</TableCell>
											<TableCell />
											<TableCell />
											<TableCell />
											{isDev ? <TableCell /> : null}
										</TableRow>
									) : (
										branch.fields.map((sub, subIndex) => {
											const subKeys = branch.fields.map((item) => item.key);
											const rawSub =
												rawField.type === "conditional"
													? (rawField.options[branch.name]?.fields[sub.key] as ValueField)
													: undefined;
											const canSubUp =
												subIndex > 0 && !isIntegerIndexKey(sub.key) && !isIntegerIndexKey(subKeys[subIndex - 1] ?? "");
											const canSubDown =
												subIndex < subKeys.length - 1 &&
												!isIntegerIndexKey(sub.key) &&
												!isIntegerIndexKey(subKeys[subIndex + 1] ?? "");
											return (
												<TableRow
													key={`${field.key}:${branch.name}:${sub.key}`}
													data-subfield-key={`${field.key}:${branch.name}:${sub.key}`}
												>
													<TableCell grow>
														<span className="flex min-w-0 items-center gap-2 ps-4">
															<Badge>{branch.name}</Badge>
															<span className="min-w-0 truncate font-medium text-ink">{sub.label}</span>
															<RequiredMark required={sub.required} label={m.settings.collections.required} />
														</span>
													</TableCell>
													<TableCell>
														<span className="font-mono text-ink-soft">{sub.key}</span>
													</TableCell>
													<TableCell>
														<span className="text-ink-soft">{m.settings.collections.types[sub.type]}</span>
													</TableCell>
													<TableCell>
														<span className="truncate text-ink-soft">{formatFieldRule(sub, schema, m)}</span>
													</TableCell>
													{isDev && rawSub ? (
														<TableCell align="end">
															<Menu
																align="end"
																trigger={
																	<Button
																		variant="quiet"
																		size="xs"
																		iconOnly
																		disabled={pending}
																		aria-label={m.settings.collections.fieldMore(sub.key)}
																	>
																		<Icon icon={Ellipsis} size="sm" />
																	</Button>
																}
															>
																<MenuItem
																	disabled={pending}
																	onClick={() => onEditSubfield(field.key, branch.name, sub.key, rawSub)}
																>
																	{m.settings.collections.editField}
																</MenuItem>
																<MenuItem
																	disabled={pending || !canSubUp}
																	onClick={() => onMoveSubfield(field.key, branch.name, sub.key, -1)}
																>
																	{m.settings.languages.up}
																</MenuItem>
																<MenuItem
																	disabled={pending || !canSubDown}
																	onClick={() => onMoveSubfield(field.key, branch.name, sub.key, 1)}
																>
																	{m.settings.languages.down}
																</MenuItem>
																<MenuSeparator />
																<MenuItem
																	danger
																	disabled={pending}
																	onClick={() => onDeleteSubfield(field.key, branch.name, sub.key, sub.label)}
																>
																	{m.settings.collections.deleteField}
																</MenuItem>
															</Menu>
														</TableCell>
													) : isDev ? (
														<TableCell />
													) : null}
												</TableRow>
											);
										})
									),
								)}
							</Fragment>
						);
					})}
				</TableBody>
			</Table>
		</PageCanvas>
	);
}
