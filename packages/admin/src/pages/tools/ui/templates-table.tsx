import {
	Button,
	ContextMenu,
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
import { Ellipsis, FileText } from "lucide-react";
import type { ReactNode } from "react";
import type { Schema, Template } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { DATE_COLUMN_FLOORS } from "../../../shared/lib/column-widths.ts";
import {
	type ActiveFilterChip,
	DataTableActiveFilters,
	SelectColumnFilter,
	SortColumnButton,
	useResizableColumns,
} from "../../../shared/ui/data-table.tsx";
import type { SortOrder, TemplateSortKey } from "../model/tools-model.ts";

const TEMPLATE_COLUMNS = [
	{ id: "name", defaultSize: 380, minPx: 160 },
	{ id: "collection", defaultSize: 160, minPx: 112 },
	{ id: "updated_at", defaultSize: 140, ...DATE_COLUMN_FLOORS },
] as const;

interface TemplateRowActions {
	onEdit: (item: Template) => void;
	onDelete: (item: Template) => void;
}

function TemplateRowMenuItems({
	item,
	disabled,
	actions,
}: {
	item: Template;
	disabled: boolean;
	actions: TemplateRowActions;
}) {
	const m = useMessages();
	return (
		<>
			<MenuItem disabled={disabled} onClick={() => actions.onEdit(item)}>
				{m.templates.edit}
			</MenuItem>
			<MenuSeparator />
			<MenuItem danger disabled={disabled} onClick={() => actions.onDelete(item)}>
				{m.templates.remove}
			</MenuItem>
		</>
	);
}

export interface TemplatesTableProps {
	items: readonly Template[];
	schema: Schema | undefined;
	collectionFilter: string | null;
	collectionOptions: readonly { value: string; label: string }[];
	sort: TemplateSortKey;
	order: SortOrder;
	columnWidths?: Readonly<Record<string, number>>;
	pending: boolean;
	emptyState?: ReactNode;
	actions: TemplateRowActions;
	onSelectCollection: (collection: string | null) => void;
	onSelectSort: (key: TemplateSortKey) => void;
	onResizeColumns: (widths: Record<string, number>) => void;
	onResetColumnWidths: () => void;
}

export function TemplatesTable({
	items,
	schema,
	collectionFilter,
	collectionOptions,
	sort,
	order,
	columnWidths,
	pending,
	emptyState,
	actions,
	onSelectCollection,
	onSelectSort,
	onResizeColumns,
	onResetColumnWidths,
}: TemplatesTableProps) {
	const m = useMessages();
	const { tableRef, getHeadProps } = useResizableColumns({
		columns: TEMPLATE_COLUMNS,
		savedWidths: columnWidths,
		onResize: onResizeColumns,
		onReset: onResetColumnWidths,
		fixedColsPx: 44,
	});
	const collectionLabel = (key: string) => schema?.collections[key]?.label ?? key;
	const ariaSort = (key: TemplateSortKey) => (sort === key ? (order === "asc" ? "ascending" : "descending") : "none");

	const filterOptions = [{ value: "__all__", label: m.templates.collectionAll }, ...collectionOptions];
	const activeChips: ActiveFilterChip[] =
		collectionFilter === null
			? []
			: [
					{
						id: "collection",
						label: m.templates.collectionFilter,
						value: collectionLabel(collectionFilter),
						removeLabel: m.list.filterRemove(collectionLabel(collectionFilter)),
						onRemove: () => onSelectCollection(null),
					},
				];

	return (
		<PageCanvas>
			<DataTableActiveFilters
				chips={activeChips}
				clearAllLabel={m.list.filterClear}
				onClearAll={() => onSelectCollection(null)}
			/>
			<Table ref={tableRef} layout="fixed" bleed>
				<TableHeader>
					<TableRow>
						<TableHead
							interactive
							aria-sort={ariaSort("name")}
							{...getHeadProps(0, m.list.resizeColumn(m.templates.columns.name))}
						>
							<SortColumnButton
								label={m.templates.columns.name}
								active={sort === "name"}
								order={order}
								onClick={() => onSelectSort("name")}
							/>
						</TableHead>
						<TableHead interactive {...getHeadProps(1, m.list.resizeColumn(m.templates.columns.collection))}>
							<SelectColumnFilter
								label={m.templates.columns.collection}
								ariaLabel={m.templates.collectionFilter}
								value={collectionFilter ?? "__all__"}
								active={collectionFilter !== null}
								options={filterOptions}
								onSelect={(value) => onSelectCollection(value === "__all__" ? null : value)}
							/>
						</TableHead>
						<TableHead
							interactive
							aria-sort={ariaSort("updated_at")}
							{...getHeadProps(2, m.list.resizeColumn(m.templates.columns.updated))}
						>
							<SortColumnButton
								label={m.templates.columns.updated}
								active={sort === "updated_at"}
								order={order}
								onClick={() => onSelectSort("updated_at")}
							/>
						</TableHead>
						<TableHead compact aria-label={m.list.more} />
					</TableRow>
				</TableHeader>
				<TableBody>
					{items.length === 0
						? null
						: items.map((item) => (
								<ContextMenu
									key={item.id}
									trigger={
										<TableRow interactive onClick={() => actions.onEdit(item)}>
											<TableCell grow>
												<span className="flex min-w-0 items-center gap-2">
													<Icon icon={FileText} size="sm" />
													<span className="min-w-0 truncate font-medium text-ink">{item.name}</span>
												</span>
											</TableCell>
											<TableCell>
												<span className="text-ink-soft">{collectionLabel(item.collection)}</span>
											</TableCell>
											<TableCell>
												<span className="text-ink-soft tabular-nums">{m.format.date(item.updated_at)}</span>
											</TableCell>
											<TableCell compact onClick={(event) => event.stopPropagation()}>
												<Menu
													align="end"
													trigger={
														<Button variant="quiet" size="xs" iconOnly aria-label={m.templates.more(item.name)}>
															<Icon icon={Ellipsis} size="sm" />
														</Button>
													}
												>
													<TemplateRowMenuItems item={item} disabled={pending} actions={actions} />
												</Menu>
											</TableCell>
										</TableRow>
									}
								>
									<TemplateRowMenuItems item={item} disabled={pending} actions={actions} />
								</ContextMenu>
							))}
				</TableBody>
			</Table>
			{items.length === 0 && emptyState ? (
				<div className="flex min-h-60 flex-1 items-center justify-center py-16">{emptyState}</div>
			) : null}
		</PageCanvas>
	);
}
