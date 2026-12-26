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
import { Ellipsis, KeyRound } from "lucide-react";
import type { ApiKey } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { SortColumnButton, useResizableColumns } from "../../../shared/ui/data-table.tsx";
import { type ApiKeySortKey, maskKeyLast4, type SortOrder } from "../model/tools-model.ts";

const KEY_COLUMNS = [
	{ id: "name", defaultSize: 300, minPx: 140 },
	{ id: "service", defaultSize: 160, minPx: 100 },
	{ id: "key", defaultSize: 160, minPx: 100 },
	{ id: "created_at", defaultSize: 140, minPx: 100 },
] as const;

interface KeyRowActions {
	onCheck: (item: ApiKey) => void;
	onEdit: (item: ApiKey) => void;
	onDelete: (item: ApiKey) => void;
}

/** 행 우클릭과 `…` 메뉴가 공유하는 API 키 메뉴 항목. */
function KeyRowMenuItems({ item, disabled, actions }: { item: ApiKey; disabled: boolean; actions: KeyRowActions }) {
	const m = useMessages();
	return (
		<>
			<MenuItem disabled={disabled} onClick={() => actions.onCheck(item)}>
				{m.keys.check}
			</MenuItem>
			<MenuItem disabled={disabled} onClick={() => actions.onEdit(item)}>
				{m.keys.edit}
			</MenuItem>
			<MenuSeparator />
			<MenuItem danger disabled={disabled} onClick={() => actions.onDelete(item)}>
				{m.keys.remove}
			</MenuItem>
		</>
	);
}

export interface KeysTableProps {
	items: readonly ApiKey[];
	sort: ApiKeySortKey;
	order: SortOrder;
	columnWidths?: Readonly<Record<string, number>>;
	pending: boolean;
	actions: KeyRowActions;
	onSelectSort: (key: ApiKeySortKey) => void;
	onResizeColumns: (widths: Record<string, number>) => void;
	onResetColumnWidths: () => void;
}

export function KeysTable({
	items,
	sort,
	order,
	columnWidths,
	pending,
	actions,
	onSelectSort,
	onResizeColumns,
	onResetColumnWidths,
}: KeysTableProps) {
	const m = useMessages();
	const { tableRef, getHeadProps } = useResizableColumns({
		columns: KEY_COLUMNS,
		savedWidths: columnWidths,
		onResize: onResizeColumns,
		onReset: onResetColumnWidths,
		fixedColsPx: 44,
	});
	const ariaSort = (key: ApiKeySortKey) => (sort === key ? (order === "asc" ? "ascending" : "descending") : "none");

	return (
		<PageCanvas>
			<Table ref={tableRef} layout="fixed" bleed>
				<TableHeader>
					<TableRow>
						<TableHead
							interactive
							aria-sort={ariaSort("name")}
							{...getHeadProps(0, m.list.resizeColumn(m.keys.columns.name))}
						>
							<SortColumnButton
								label={m.keys.columns.name}
								active={sort === "name"}
								order={order}
								onClick={() => onSelectSort("name")}
							/>
						</TableHead>
						<TableHead
							interactive
							aria-sort={ariaSort("service")}
							{...getHeadProps(1, m.list.resizeColumn(m.keys.columns.service))}
						>
							<SortColumnButton
								label={m.keys.columns.service}
								active={sort === "service"}
								order={order}
								onClick={() => onSelectSort("service")}
							/>
						</TableHead>
						<TableHead {...getHeadProps(2, m.list.resizeColumn(m.keys.columns.key))}>{m.keys.columns.key}</TableHead>
						<TableHead
							interactive
							aria-sort={ariaSort("created_at")}
							{...getHeadProps(3, m.list.resizeColumn(m.keys.columns.created))}
						>
							<SortColumnButton
								label={m.keys.columns.created}
								active={sort === "created_at"}
								order={order}
								onClick={() => onSelectSort("created_at")}
							/>
						</TableHead>
						<TableHead compact aria-label={m.list.more} />
					</TableRow>
				</TableHeader>
				<TableBody>
					{items.map((item) => (
						<ContextMenu
							key={item.id}
							trigger={
								<TableRow>
									<TableCell grow>
										<span className="flex min-w-0 items-center gap-2">
											<Icon icon={KeyRound} size="sm" />
											<span className="min-w-0 truncate font-medium text-ink">{item.name}</span>
										</span>
									</TableCell>
									<TableCell>
										<span className="text-ink-soft">{item.service}</span>
									</TableCell>
									<TableCell>
										<span className="font-mono tabular-nums">{maskKeyLast4(item.last4)}</span>
									</TableCell>
									<TableCell>
										<span className="text-ink-soft tabular-nums">{m.format.date(item.created_at)}</span>
									</TableCell>
									<TableCell compact>
										<Menu
											align="end"
											trigger={
												<Button variant="quiet" size="xs" iconOnly aria-label={m.keys.more(item.name)}>
													<Icon icon={Ellipsis} size="sm" />
												</Button>
											}
										>
											<KeyRowMenuItems item={item} disabled={pending} actions={actions} />
										</Menu>
									</TableCell>
								</TableRow>
							}
						>
							<KeyRowMenuItems item={item} disabled={pending} actions={actions} />
						</ContextMenu>
					))}
				</TableBody>
			</Table>
		</PageCanvas>
	);
}
