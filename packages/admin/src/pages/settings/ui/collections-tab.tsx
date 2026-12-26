import {
	Badge,
	Button,
	CountBadge,
	EmptyState,
	MontiMotion,
	PageCanvas,
	Skeleton,
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@monti-cms/ui";
import { useQuery } from "@tanstack/react-query";
import { Fragment, useMemo, useState } from "react";
import type { Schema } from "../../../data/types.ts";
import { schemaQueries } from "../../../entities/schema/api/queries.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { Messages } from "../../../shared/i18n/ko.ts";
import { useResizableColumns } from "../../../shared/ui/data-table.tsx";
import { type DescribedField, describeCollectionFields } from "../model/settings-model.ts";
import { SettingsLoadError } from "./settings-load-error.tsx";

const FIELD_COLUMNS = [
	{ id: "label", defaultSize: 240, minPx: 140 },
	{ id: "key", defaultSize: 150, minPx: 100 },
	{ id: "type", defaultSize: 110, minPx: 84 },
	{ id: "rules", defaultSize: 280, minPx: 140 },
] as const;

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

/** 설정 > 컬렉션 탭. 개발·운영 서버 모두에서 스키마의 컬렉션과 8종 필드(조건부 분기 하위 필드 포함)를 단일 표로 읽기 전용 표시한다. */
export function CollectionsTab() {
	const client = useAdminClient();
	const m = useMessages();
	const schemaQuery = useQuery(schemaQueries.get(client));
	const [selectedKey, setSelectedKey] = useState<string | null>(null);
	const [columnWidths, setColumnWidths] = useState<Record<string, number> | undefined>(undefined);

	const { tableRef, getHeadProps } = useResizableColumns({
		columns: FIELD_COLUMNS,
		savedWidths: columnWidths,
		onResize: setColumnWidths,
		onReset: () => setColumnWidths(undefined),
	});

	const collections = useMemo(() => Object.entries(schemaQuery.data?.collections ?? {}), [schemaQuery.data]);
	const activeEntry = useMemo(() => {
		if (collections.length === 0) return null;
		return collections.find(([key]) => key === selectedKey) ?? collections[0];
	}, [collections, selectedKey]);

	const described = useMemo(() => (activeEntry ? describeCollectionFields(activeEntry[1].fields) : []), [activeEntry]);

	if (schemaQuery.data === undefined) {
		if (schemaQuery.isError) {
			return <SettingsLoadError onRetry={() => void schemaQuery.refetch()} />;
		}
		return (
			<div className="flex flex-col gap-3 pt-4">
				<Skeleton corner="control" height="control" motion="delayed" />
				<Skeleton corner="control" height="control" motion="delayed" />
			</div>
		);
	}

	if (activeEntry === null) {
		return (
			<PageCanvas>
				<div className="flex min-h-60 flex-1 items-center justify-center py-20">
					<EmptyState
						illustration={<MontiMotion state="empty" size="lg" />}
						title={m.settings.collections.empty.title}
						description={m.settings.collections.empty.description}
					/>
				</div>
			</PageCanvas>
		);
	}

	const [activeKey, activeCollection] = activeEntry;
	const schema = schemaQuery.data;

	return (
		<>
			<div className="flex flex-col gap-4 pt-4 pb-4">
				<div className="flex flex-wrap items-center gap-2">
					{collections.map(([key, col]) => {
						const active = key === activeKey;
						const count = Object.keys(col.fields).length;
						return (
							<Button
								key={key}
								variant={active ? "primary" : "secondary"}
								size="sm"
								aria-pressed={active}
								onClick={() => setSelectedKey(key)}
							>
								<span>{col.label ?? key}</span>
								<CountBadge tone={active ? "primary" : "neutral"}>{count}</CountBadge>
							</Button>
						);
					})}
				</div>

				<div className="flex flex-col gap-1">
					<div className="flex flex-wrap items-center gap-2">
						<h2 className="m-0 font-bold text-ink text-type-heading">{activeCollection.label ?? activeKey}</h2>
						<span className="font-mono text-ink-soft text-type-caption">{activeKey}</span>
						<Badge>{activeCollection.body ? m.settings.collections.body : m.settings.collections.fieldOnly}</Badge>
						<span className="text-ink-soft text-type-caption tabular-nums">
							{m.settings.collections.fields(described.length)}
						</span>
					</div>
					{activeCollection.description ? (
						<p className="m-0 text-ink-soft text-type-caption">{activeCollection.description}</p>
					) : null}
				</div>
			</div>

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
						</TableRow>
					</TableHeader>
					<TableBody>
						{described.map((field) => (
							<Fragment key={field.key}>
								<TableRow>
									<TableCell grow>
										<span className="flex min-w-0 items-center gap-1">
											<span className="min-w-0 truncate font-medium text-ink">{field.label}</span>
											{field.required ? (
												<>
													<span aria-hidden="true" className="font-semibold text-danger">
														*
													</span>
													<span className="sr-only">{m.settings.collections.required}</span>
												</>
											) : null}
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
										</TableRow>
									) : (
										branch.fields.map((sub) => (
											<TableRow key={`${field.key}:${branch.name}:${sub.key}`}>
												<TableCell grow>
													<span className="flex min-w-0 items-center gap-2 ps-4">
														<Badge>{branch.name}</Badge>
														<span className="min-w-0 truncate font-medium text-ink">{sub.label}</span>
														{sub.required ? (
															<>
																<span aria-hidden="true" className="font-semibold text-danger">
																	*
																</span>
																<span className="sr-only">{m.settings.collections.required}</span>
															</>
														) : null}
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
											</TableRow>
										))
									),
								)}
							</Fragment>
						))}
					</TableBody>
				</Table>
			</PageCanvas>
		</>
	);
}
