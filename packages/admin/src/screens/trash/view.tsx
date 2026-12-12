import {
	Button,
	Checkbox,
	Icon,
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@monti-cms/shared-ui";
import { BulkActionBar, ConfirmDialog } from "@monti-cms/ui";
import { FileText, Folder, Image, type LucideIcon, RotateCcw, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import type { TrashItem } from "../../data/types.ts";
import { useMessages } from "../../i18n/i18n.tsx";
import { MontiEmpty, ScreenPage, useAsk, withPicked } from "../page.tsx";

export interface TrashViewProps {
	/** 휴지통의 것들(최근에 지운 것부터). */
	items: readonly TrashItem[];
	/** 고른 것의 id. */
	selected: ReadonlySet<string>;
	onSelectedChange: (selected: ReadonlySet<string>) => void;
	onRestore: (ids: readonly string[]) => void;
	/** 확인 창에서 `영구 삭제`를 누른 뒤에 부른다. */
	onDeleteForever: (ids: readonly string[]) => void;
	/** 확인 창에서 `휴지통 비우기`를 누른 뒤에 부른다. */
	onEmptyTrash: () => void;
	/** 바닥에 잠깐 뜨는 완료 알림. */
	toast?: string;
	/** 머리 끝 칸: Monti AI 알약. */
	headerEnd?: ReactNode;
}

const KIND_ICON: Record<TrashItem["kind"], LucideIcon> = { entry: FileText, folder: Folder, media: Image };

/** 되묻는 일: 고른 것(또는 한 줄)을 영구 삭제, 또는 휴지통 전체를 비우기. */
type Asking = { kind: "remove"; ids: readonly string[] } | { kind: "empty" };

/**
 * 휴지통: 머리(제목 · 개수 · `휴지통 비우기` · Monti AI), 지운 것의 표(고르기 · 이름 · 종류 · 지운 날 · 복원 · 영구 삭제),
 * 고르면 아래에 뜨는 일괄 작업 막대. 영구 삭제와 비우기는 확인 창으로 한 번 더 묻는다. 비었으면 빈 상태가 선다.
 */
export function TrashView({
	items,
	selected,
	onSelectedChange,
	onRestore,
	onDeleteForever,
	onEmptyTrash,
	toast,
	headerEnd,
}: TrashViewProps) {
	const messages = useMessages();
	const t = messages.trash;
	const asking = useAsk<Asking>();
	const chosen = items.filter((item) => selected.has(item.id)).map((item) => item.id);
	const allChosen = items.length > 0 && chosen.length === items.length;
	const subject = asking.subject;
	const confirm = () => {
		if (subject?.kind === "empty") onEmptyTrash();
		else if (subject !== undefined) onDeleteForever(subject.ids);
		asking.close();
	};
	return (
		<ScreenPage
			title={messages.pages.trash}
			count={t.count(items.length)}
			actions={
				items.length > 0 ? (
					<Button variant="danger" size="lg" onClick={() => asking.ask({ kind: "empty" })}>
						<Icon icon={Trash2} />
						{t.empty}
					</Button>
				) : null
			}
			headerEnd={headerEnd}
			toast={toast}
		>
			{items.length === 0 ? (
				<MontiEmpty title={t.blank.title} description={t.blank.description} />
			) : (
				<div className="pb-14">
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead compact>
									<Checkbox
										aria-label={t.selectAll}
										checked={allChosen}
										indeterminate={chosen.length > 0 && !allChosen}
										onCheckedChange={(on) => onSelectedChange(new Set(on ? items.map((item) => item.id) : []))}
									/>
								</TableHead>
								<TableHead grow>{t.columns.name}</TableHead>
								<TableHead>{t.columns.kind}</TableHead>
								<TableHead>{t.columns.trashed}</TableHead>
								<TableHead compact />
							</TableRow>
						</TableHeader>
						<TableBody>
							{items.map((item) => (
								<TrashRow
									key={item.id}
									item={item}
									picked={selected.has(item.id)}
									onPick={(on) => onSelectedChange(withPicked(selected, item.id, on))}
									onRestore={() => onRestore([item.id])}
									onRemove={() => asking.ask({ kind: "remove", ids: [item.id] })}
								/>
							))}
						</TableBody>
					</Table>
				</div>
			)}
			<div className="pointer-events-none sticky bottom-6 -mt-14 flex justify-center *:pointer-events-auto">
				<BulkActionBar
					count={chosen.length}
					onClear={() => onSelectedChange(new Set())}
					clearLabel={messages.list.bulk.clear}
				>
					<Button variant="quiet" onClick={() => onRestore(chosen)}>
						<Icon icon={RotateCcw} />
						{t.restore}
					</Button>
					<Button variant="danger" onClick={() => asking.ask({ kind: "remove", ids: chosen })}>
						<Icon icon={Trash2} />
						{t.remove}
					</Button>
				</BulkActionBar>
			</div>
			<ConfirmDialog
				open={asking.open}
				onOpenChange={(open) => {
					if (!open) asking.close();
				}}
				title={subject?.kind === "remove" ? t.removeTitle(subject.ids.length) : t.emptyTitle}
				description={subject?.kind === "remove" ? t.removeNote : t.emptyNote(items.length)}
				confirmLabel={subject?.kind === "remove" ? t.remove : t.empty}
				cancelLabel={messages.cancel}
				danger
				onConfirm={confirm}
			/>
		</ScreenPage>
	);
}

function TrashRow({
	item,
	picked,
	onPick,
	onRestore,
	onRemove,
}: {
	item: TrashItem;
	picked: boolean;
	onPick: (on: boolean) => void;
	onRestore: () => void;
	onRemove: () => void;
}) {
	const messages = useMessages();
	const t = messages.trash;
	const name = item.name ?? t.untitled;
	return (
		<TableRow selected={picked}>
			<TableCell compact>
				<Checkbox aria-label={t.select(name)} checked={picked} onCheckedChange={onPick} />
			</TableCell>
			<TableCell grow>
				<span
					data-untitled={item.name === null || undefined}
					className="flex min-w-0 items-center gap-2 font-semibold data-untitled:font-normal data-untitled:text-muted"
				>
					<Icon icon={KIND_ICON[item.kind]} />
					<span className="min-w-0 truncate">{name}</span>
				</span>
			</TableCell>
			<TableCell>
				<span className="text-label">{t.kinds[item.kind]}</span>
			</TableCell>
			<TableCell>
				<span className="text-label tabular-nums">{messages.format.date(item.trashed_at)}</span>
			</TableCell>
			<TableCell compact>
				<span className="flex items-center gap-1">
					<Button variant="quiet" size="sm" onClick={onRestore}>
						{t.restore}
					</Button>
					<Button variant="danger" size="sm" onClick={onRemove}>
						{t.remove}
					</Button>
				</span>
			</TableCell>
		</TableRow>
	);
}
