import { Button, Icon, StackSection, ToggleButton, Tooltip } from "@monti-cms/ui";
import { Archive, ArchiveRestore, ChevronLeft, ChevronRight, FileCheck2, FilePlus2, Trash2 } from "lucide-react";
import type { Neighbors } from "../model/neighbors.ts";
import type { InboxDetail } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import type { ItemSession, ItemState } from "./item-session.ts";
import { LinkedEntries } from "./linked-entries.tsx";
import { TagEditor } from "./tag-editor.tsx";

// 상세 창의 곁 구역: 조각을 정리하는 단추 · 태그 · 연결된 글과 앞뒤로 넘기는 줄. 어떤 조각이든 같은 자리에 선다.

/** 글감으로 담고 빼는 단추. 이름은 그대로 두고 눌린 상태로 담겼음을 알린다. */
export function TrayToggle({ kept, disabled, onToggle }: { kept: boolean; disabled: boolean; onToggle: () => void }) {
	const { m } = useInboxUi();
	return (
		<ToggleButton size="sm" pressed={kept} aria-label={m.trayAdd} disabled={disabled} onClick={onToggle}>
			<span className="flex items-center gap-1.5">
				<Icon icon={kept ? FileCheck2 : FilePlus2} size="sm" />
				{kept ? m.kept : m.trayAdd}
			</span>
		</ToggleButton>
	);
}

export function SideTools({
	status,
	disabled,
	onToggleStatus,
	onRemove,
}: {
	status: InboxDetail["status"];
	disabled: boolean;
	onToggleStatus: () => void;
	onRemove: () => void;
}) {
	const { m } = useInboxUi();
	const inInbox = status === "inbox";
	const move = inInbox ? m.archive : m.restore;
	return (
		<>
			<Tooltip label={move}>
				<Button variant="quiet" size="sm" iconOnly aria-label={move} disabled={disabled} onClick={onToggleStatus}>
					<Icon icon={inInbox ? Archive : ArchiveRestore} size="sm" />
				</Button>
			</Tooltip>
			<Tooltip label={m.remove}>
				<Button variant="quiet" size="sm" iconOnly aria-label={m.remove} disabled={disabled} onClick={onRemove}>
					<Icon icon={Trash2} size="sm" />
				</Button>
			</Tooltip>
		</>
	);
}

/** 모은 날 · 상태와, 그 오른쪽의 `저장` 단추(고친 것이 있을 때)나 저장했다는 말. */
function SaveLine({
	item,
	state: { draft, saved, saving, stored, failure },
	busy,
	onSave,
}: {
	item: InboxDetail;
	state: ItemState;
	busy: boolean;
	onSave: () => void;
}) {
	const { api, m } = useInboxUi();
	const dirty = draft !== saved || failure !== undefined;
	const createdAt = new Intl.DateTimeFormat(api.language, { dateStyle: "medium" }).format(new Date(item.created_at));
	return (
		<div className="flex min-h-6 items-center justify-between gap-2 text-ink-soft text-type-label">
			<span className="min-w-0 truncate tabular-nums">
				{createdAt} · {item.status === "inbox" ? m.title : m.archived}
			</span>
			{dirty ? (
				<Button size="xs" loading={saving} disabled={busy} onClick={onSave}>
					{saving ? m.saving : m.save}
				</Button>
			) : null}
			<span role="status" className="shrink-0 empty:hidden">
				{stored && !dirty ? m.saved : null}
			</span>
		</div>
	);
}

export function SideDetails({
	item,
	state,
	session,
	busy,
}: {
	item: InboxDetail;
	state: ItemState;
	session: ItemSession;
	busy: boolean;
}) {
	const { m } = useInboxUi();
	return (
		<div className="flex flex-col gap-6">
			<SaveLine item={item} state={state} busy={busy} onSave={() => void session.save().catch(() => {})} />
			<StackSection title={m.tags}>
				<TagEditor tags={state.draft.tags} disabled={busy} onChange={(tags) => session.change({ tags })} />
			</StackSection>
			{item.entries.length > 0 ? (
				<StackSection title={m.linkedEntries}>
					<LinkedEntries entries={item.entries} />
				</StackSection>
			) : null}
		</div>
	);
}

/** 목록에서의 자리와 앞뒤 조각으로 넘기는 단추. 끝에 닿아도 단추가 초점을 잃지 않아 반대로 바로 돌아갈 수 있다. */
export function StepBar({
	place: { position, total, previous, next },
	disabled,
	onMove,
}: {
	place: Neighbors;
	disabled: boolean;
	onMove: (id: string) => void;
}) {
	const { m } = useInboxUi();
	const steps = [
		{ label: m.previousItem, icon: ChevronLeft, id: previous },
		{ label: m.nextItem, icon: ChevronRight, id: next },
	];
	return (
		<div className="flex items-center gap-1">
			<span aria-live="polite" className="flex-1 text-ink-soft text-type-label tabular-nums">
				{position} / {total}
			</span>
			{steps.map(({ label, icon, id }) => (
				<Tooltip key={label} label={label} keepOnClick>
					<Button
						variant="quiet"
						size="sm"
						iconOnly
						focusableWhenDisabled
						aria-label={label}
						disabled={disabled || id === undefined}
						onClick={() => id !== undefined && onMove(id)}
					>
						<Icon icon={icon} size="sm" />
					</Button>
				</Tooltip>
			))}
		</div>
	);
}
