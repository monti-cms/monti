import {
	EntryStatus,
	LocaleCodes,
	MenuItem,
	MenuSeparator,
	MenuSub,
	RowActions,
	RowCheck,
	RowMore,
	RowTitle,
	TableCell,
	TableRow,
} from "@monti-cms/shared-ui";
import { Document, Folder as FolderIcon, Launch, TrashCan, Upload, ViewOff } from "@monti-cms/shared-ui/icons";
import type { Entry, Folder } from "../../data/types.ts";
import { fullDate, shortDate } from "../../format/date.ts";
import { useMessages } from "../../i18n/i18n.tsx";
import type { ListColumn } from "./columns.ts";

/** 폴더로 옮기기 메뉴의 한 줄: 폴더 트리를 깊이와 함께 편 것. */
export interface FolderChoice {
	id: string | null;
	name: string;
	depth: number;
}

/** 행을 그리는 데 드는 것(행마다 같다). */
export interface RowContext {
	columns: readonly ListColumn[];
	now: Date;
	/** 관계 값의 이름(가리키는 글 id → 제목). */
	names: Readonly<Record<string, string>>;
	/** 언어 코드 → 관리자 화면 언어로 된 이름. */
	localeName: (code: string) => string;
	entryHref: (id: string) => string;
	folderHref: (id: string | null) => string;
	folderTree: readonly FolderChoice[];
	onMove: (ids: readonly string[], folder: string | null) => void;
	onPublish: (ids: readonly string[]) => void;
	onUnpublish: (ids: readonly string[]) => void;
	onTrash: (ids: readonly string[]) => void;
}

/** 폴더 트리를 옮기기 메뉴의 행으로(맨 위가 먼저). 행은 깊이만큼 공백 대신 "· "로 들여 쓴다. */
function FolderMenu({ ctx, ids, current }: { ctx: RowContext; ids: readonly string[]; current?: string | null }) {
	const t = useMessages().list;
	return (
		<MenuSub label={t.moveTo} icon={<FolderIcon />}>
			{ctx.folderTree.map((folder) => (
				<MenuItem
					key={folder.id ?? "top"}
					disabled={current !== undefined && folder.id === current}
					onSelect={() => ctx.onMove(ids, folder.id)}
				>
					{`${"· ".repeat(folder.depth)}${folder.id === null ? t.top : folder.name}`}
				</MenuItem>
			))}
		</MenuSub>
	);
}

const valueText = (value: unknown, names: Readonly<Record<string, string>>): string => {
	const list = Array.isArray(value) ? value : value === null || value === undefined || value === "" ? [] : [value];
	return list.map((id) => names[String(id)] ?? String(id)).join(", ");
};

function Cell({ column, entry, ctx }: { column: ListColumn; entry: Entry; ctx: RowContext }) {
	const t = useMessages().list;
	const state = entry.locales[entry.source_locale] ?? "draft";
	switch (column.kind) {
		case "status":
			return (
				<TableCell>
					<EntryStatus status={state} quiet>
						{t.status[state]}
					</EntryStatus>
				</TableCell>
			);
		case "title": {
			const title = String(entry.fields.title ?? entry.fields.name ?? "");
			return (
				<RowTitle
					title={title === "" ? t.untitled : title}
					untitled={title === ""}
					address={entry.slug ?? undefined}
					href={ctx.entryHref(entry.id)}
				/>
			);
		}
		case "relation":
		case "text": {
			const text =
				column.kind === "text"
					? String(entry.fields[column.field] ?? "")
					: valueText(entry.fields[column.field], ctx.names);
			return (
				<TableCell truncate tone="subtle">
					{text === "" ? t.none : text}
				</TableCell>
			);
		}
		case "locale": {
			const codes = [entry.source_locale, ...Object.keys(entry.locales).filter((code) => code !== entry.source_locale)];
			const names = codes
				.map((code) => `${ctx.localeName(code)}${entry.locales[code] === "changed" ? `(${t.changedName})` : ""}`)
				.join(", ");
			return (
				<TableCell>
					<LocaleCodes
						codes={codes.map((code) => ({ code, changed: entry.locales[code] === "changed" }))}
						names={names}
					/>
				</TableCell>
			);
		}
		case "date": {
			const date = entry[column.id];
			return (
				<TableCell truncate mono tone="muted" whole={date === null ? undefined : fullDate(date)}>
					{date === null ? t.none : shortDate(date, ctx.now)}
				</TableCell>
			);
		}
	}
}

/** 글 한 줄: 체크, 열마다의 칸, 끝의 ⋯(열기 · 새 탭 │ 폴더로 │ 발행 · 발행 취소 │ 휴지통으로). */
export function EntryRow({
	entry,
	ctx,
	selected,
	onSelect,
}: {
	entry: Entry;
	ctx: RowContext;
	selected: boolean;
	onSelect: (checked: boolean) => void;
}) {
	const t = useMessages().list;
	const state = entry.locales[entry.source_locale];
	const title = String(entry.fields.title ?? entry.fields.name ?? "") || t.untitled;
	const ids = [entry.id];
	return (
		<TableRow selected={selected}>
			<RowCheck checked={selected} onCheckedChange={onSelect} label={t.select(title)} />
			{ctx.columns.map((column) => (
				<Cell key={column.id} column={column} entry={entry} ctx={ctx} />
			))}
			<RowActions>
				<RowMore
					label={t.rowMore}
					menu={
						<>
							<MenuItem icon={<Document />} onSelect={() => window.location.assign(ctx.entryHref(entry.id))}>
								{t.open}
							</MenuItem>
							<MenuItem icon={<Launch />} onSelect={() => window.open(ctx.entryHref(entry.id), "_blank", "noopener")}>
								{t.openNewTab}
							</MenuItem>
							<MenuSeparator />
							<FolderMenu ctx={ctx} ids={ids} current={entry.folder_id} />
							<MenuSeparator />
							{state !== "published" && (
								<MenuItem icon={<Upload />} onSelect={() => ctx.onPublish(ids)}>
									{t.publish}
								</MenuItem>
							)}
							{state !== "draft" && (
								<MenuItem icon={<ViewOff />} onSelect={() => ctx.onUnpublish(ids)}>
									{t.unpublish}
								</MenuItem>
							)}
							<MenuSeparator />
							<MenuItem variant="danger" icon={<TrashCan />} shortcut={["Delete"]} onSelect={() => ctx.onTrash(ids)}>
								{t.toTrash}
							</MenuItem>
						</>
					}
				/>
			</RowActions>
		</TableRow>
	);
}

/** 폴더 한 줄(또는 "상위 폴더로"): 상태 칸과 체크 칸은 비우고, 제목 칸에 폴더 아이콘과 이름. */
export function FolderRow({
	folder,
	ctx,
	up,
	onTrashFolder,
}: {
	folder: Folder | null;
	ctx: RowContext;
	/** "상위 폴더로" 행: `folder`는 갈 곳(맨 위면 `null`). */
	up?: boolean;
	onTrashFolder?: (folder: Folder) => void;
}) {
	const t = useMessages().list;
	const name = up ? t.up : (folder?.name ?? "");
	return (
		<TableRow>
			<TableCell />
			{ctx.columns.map((column) =>
				column.kind === "title" ? (
					<RowTitle key={column.id} folder title={name} href={ctx.folderHref(folder?.id ?? null)} />
				) : (
					<TableCell key={column.id} />
				),
			)}
			<RowActions>
				{!up && folder && (
					<RowMore
						label={t.rowMore}
						menu={
							<>
								<MenuItem icon={<FolderIcon />} onSelect={() => window.location.assign(ctx.folderHref(folder.id))}>
									{t.open}
								</MenuItem>
								<MenuSeparator />
								<MenuItem variant="danger" icon={<TrashCan />} onSelect={() => onTrashFolder?.(folder)}>
									{t.toTrash}
								</MenuItem>
							</>
						}
					/>
				)}
			</RowActions>
		</TableRow>
	);
}
