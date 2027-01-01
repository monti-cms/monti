import { Button, DetailItem, DetailList, Icon, SectionStack, StackSection, ToggleButton, Tooltip } from "@monti-cms/ui";
import { Archive, ArchiveRestore, BookmarkCheck, BookmarkPlus, ChevronLeft, ChevronRight, Trash2 } from "lucide-react";
import type { Neighbors } from "../model/neighbors.ts";
import type { InboxDetail } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import type { ItemSession, ItemState } from "./item-session.ts";
import { PinButton } from "./item-tools.tsx";
import { LinkedEntries } from "./linked-entries.tsx";
import { TagEditor } from "./tag-editor.tsx";

// 상세 창의 곁 구역: 조각을 정리하는 단추 · 정보 · 태그 · 연결된 글과 앞뒤로 넘기는 줄. 어떤 조각이든 같은 자리에 선다.

/** 글감으로 담고 빼는 단추. 이름은 그대로 두고 눌린 상태로 담겼음을 알린다. */
export function TrayToggle({ kept, disabled, onToggle }: { kept: boolean; disabled: boolean; onToggle: () => void }) {
	const { m } = useInboxUi();
	return (
		<ToggleButton size="sm" pressed={kept} aria-label={m.trayAdd} disabled={disabled} onClick={onToggle}>
			<span className="flex items-center gap-1.5">
				<Icon icon={kept ? BookmarkCheck : BookmarkPlus} size="sm" />
				{kept ? m.kept : m.trayAdd}
			</span>
		</ToggleButton>
	);
}

export function SideTools({
	item,
	disabled,
	onTogglePin,
	onToggleStatus,
	onRemove,
}: {
	item: InboxDetail;
	disabled: boolean;
	onTogglePin: () => void;
	onToggleStatus: () => void;
	onRemove: () => void;
}) {
	const { m } = useInboxUi();
	const inInbox = item.status === "inbox";
	const move = inInbox ? m.archive : m.restore;
	return (
		<>
			<PinButton item={item} disabled={disabled} onToggle={onTogglePin} />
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

/** 고친 것이 있으면 `저장` 단추, 저장한 뒤에는 저장했다는 말. 둘 다 없으면 비어 있다. */
function SaveState({
	state: { draft, saved, saving, stored, failure },
	busy,
	onSave,
}: {
	state: ItemState;
	busy: boolean;
	onSave: () => void;
}) {
	const { m } = useInboxUi();
	const dirty = draft !== saved || failure !== undefined;
	return (
		<>
			{dirty ? (
				<Button size="xs" loading={saving} disabled={busy} onClick={onSave}>
					{saving ? m.saving : m.save}
				</Button>
			) : null}
			<span role="status" className="shrink-0 text-ink-soft text-type-label empty:hidden">
				{stored && !dirty ? m.saved : null}
			</span>
		</>
	);
}

/** 곁 구역의 몸: 정보 · 태그 · 연결된 글. 연결된 글이 없으면 그 구역도 없다. */
export function SideDetails({
	item,
	state,
	session,
	busy,
	onOpenEntry,
}: {
	item: InboxDetail;
	state: ItemState;
	session: ItemSession;
	busy: boolean;
	/** 연결된 글의 화면 경로로 떠난다. */
	onOpenEntry: (path: string) => void;
}) {
	const { api, m } = useInboxUi();
	const createdAt = new Intl.DateTimeFormat(api.language, { dateStyle: "medium" }).format(new Date(item.created_at));
	const save = () => void session.save().catch(() => {});
	return (
		<SectionStack>
			<StackSection size="sm" title={m.info} action={<SaveState state={state} busy={busy} onSave={save} />}>
				<DetailList>
					<DetailItem label={m.created}>
						<span className="tabular-nums">{createdAt}</span>
					</DetailItem>
					<DetailItem label={m.status}>{item.status === "inbox" ? m.title : m.archived}</DetailItem>
				</DetailList>
			</StackSection>
			<StackSection size="sm" title={m.tags}>
				<TagEditor tags={state.draft.tags} disabled={busy} onChange={(tags) => session.change({ tags })} />
			</StackSection>
			{item.entries.length > 0 ? (
				<StackSection size="sm" title={m.linkedEntries}>
					<LinkedEntries entries={item.entries} onOpen={onOpenEntry} />
				</StackSection>
			) : null}
		</SectionStack>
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
