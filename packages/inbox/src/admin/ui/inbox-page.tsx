import type { AdminPluginPageProps } from "@monti-cms/admin";
import { Button, Chip, FileDropOverlay, Icon, PageHeader, PageShell, SegmentedControl, Toast } from "@monti-cms/ui";
import { Archive, Inbox, LayoutGrid, List, Tag } from "lucide-react";
import { type DragEvent, useEffect, useRef, useState } from "react";
import type { InboxListItem } from "./client.ts";
import { ComposerCard } from "./composer-card.tsx";
import { DetailDialog } from "./detail-dialog.tsx";
import { useInboxUi } from "./inbox-context.tsx";
import { HeaderSearch, InboxItems } from "./inbox-items.tsx";
import { useItemContextActions } from "./item-menu.tsx";
import { PromoteDialog, PromoteWarnings, usePromote } from "./promote.tsx";
import { useHasStorage, useInboxList } from "./queries.ts";
import { SelectionPanel } from "./selection-panel.tsx";
import { TagFilterButton } from "./tag-filter-menu.tsx";
import { useCapture } from "./use-capture.ts";
import { useFilters, useViewMode } from "./use-filters.ts";
import { usePicks } from "./use-picks.ts";

/** 화면 어디에든 파일을 끌어 놓는다. 저장소가 없는 사이트에서는 브라우저가 파일을 열어 화면을 떠나는 것만 막는다. */
function useFileDrop(enabled: boolean, onUpload: (files: readonly File[]) => void) {
	const [over, setOver] = useState(false);
	const carriesFiles = (event: DragEvent) => event.dataTransfer.types.includes("Files");
	return {
		over,
		handlers: {
			onDragOver: (event: DragEvent) => {
				if (!carriesFiles(event)) return;
				event.preventDefault();
				setOver(enabled);
			},
			onDragLeave: (event: DragEvent) => {
				if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) setOver(false);
			},
			onDrop: (event: DragEvent) => {
				if (!carriesFiles(event)) return;
				event.preventDefault();
				setOver(false);
				if (enabled) onUpload([...event.dataTransfer.files]);
			},
		},
	};
}

/** 열린 조각. 주소의 `?item=`을 따르고, 고치던 것이 있으면 옮기기 전에 묻는다. */
function useOpenItem(search: string) {
	const { api } = useInboxUi();
	const requested = new URLSearchParams(search).get("item");
	const [openId, setOpenId] = useState(requested);
	const leave = useRef(async () => true);
	const followed = useRef(requested);
	useEffect(() => {
		if (followed.current === requested) return;
		followed.current = requested;
		if (requested === null) return;
		void leave.current().then((left) => left && setOpenId(requested));
	}, [requested]);
	return {
		openId,
		leave,
		open: setOpenId,
		close: (options?: { navigated?: boolean }) => {
			setOpenId(null);
			if (!options?.navigated && requested !== null) api.navigate("/p/inbox/inbox", { replace: true });
		},
	};
}

interface PromoteTarget {
	items: readonly InboxListItem[];
	fromPicks: boolean;
}

/** `인박스` 페이지: 1줄 통합 도구 막대(상태 · 캡처 · 태그 필터 · 보기 전환), 카드/행 우클릭 메뉴, 하단 일괄 막대. */
export function InboxPage({ search = "" }: Pick<AdminPluginPageProps, "search">) {
	const { api, m } = useInboxUi();
	const [view, setView] = useViewMode();
	const { text, setText, tags, filters, filtered, toggleTag, clearTags, setStatus, clear } = useFilters();
	const list = useInboxList(api, filters);
	const capture = useCapture();
	const hasStorage = useHasStorage(api);
	const [savedNotice, setSavedNotice] = useState(false);
	const noticeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
	const notifyArchivedCapture = () => {
		if (filters.status !== "archived") return;
		setSavedNotice(true);
		clearTimeout(noticeTimer.current);
		noticeTimer.current = setTimeout(() => setSavedNotice(false), 3000);
	};
	useEffect(() => () => clearTimeout(noticeTimer.current), []);
	const drop = useFileDrop(hasStorage === true, (files) => capture.upload(files, notifyArchivedCapture));
	const promotion = usePromote();
	const [bulkBusy, setBulkBusy] = useState(false);
	const [actionError, setActionError] = useState<string>();
	const [promoteTarget, setPromoteTarget] = useState<PromoteTarget | null>(null);
	const switching = list.query.isPlaceholderData;
	const item = useOpenItem(search);
	const contextMenu = useItemContextActions({
		onOpen: (id) => {
			if (!switching) item.open(id);
		},
		onPromote: (target) => {
			promotion.reset();
			setPromoteTarget({ items: [target], fromPicks: false });
		},
		onMutated: (id) => picks.drop(id),
		onError: setActionError,
	});
	const picks = usePicks(bulkBusy || promotion.pending || contextMenu.busy || switching);
	const resetPromote = promotion.reset;
	useEffect(() => {
		setActionError(undefined);
		resetPromote();
		if (picks.ids.length === 0) setPromoteTarget((was) => (was?.fromPicks ? null : was));
	}, [picks.ids, resetPromote]);
	const toastMessage = savedNotice
		? m.savedToInbox
		: (actionError ?? (picks.ids.length > 100 ? m.bulkLimit : undefined));
	const toastIsError = !savedNotice && actionError !== undefined;
	const busy = bulkBusy || promotion.pending || contextMenu.busy;
	return (
		<>
			<section aria-label={m.title} className="relative flex h-full min-h-0 min-w-0 flex-1" {...drop.handlers}>
				<PageShell
					flushBottom
					header={
						<PageHeader
							title={m.title}
							meta={list.total === undefined ? undefined : m.count(list.total)}
							actions={<HeaderSearch value={text} onChange={setText} />}
						/>
					}
					floatingBar={
						picks.picking ? (
							<SelectionPanel
								picks={picks}
								promotion={promotion}
								status={filters.status}
								externalBusy={contextMenu.busy}
								onOpenPromote={() => {
									promotion.reset();
									setPromoteTarget({ items: picks.items, fromPicks: true });
								}}
								onBusyChange={setBulkBusy}
								onError={setActionError}
							/>
						) : undefined
					}
					toast={
						toastMessage ? (
							<Toast>
								<span role={toastIsError ? "alert" : "status"}>{toastMessage}</span>
							</Toast>
						) : undefined
					}
				>
					<div className="flex flex-1 flex-col gap-4 contain-inline-size">
						<div className="flex items-start gap-3">
							<div className="flex-none pt-1.5">
								<SegmentedControl
									iconOnly
									aria-label={m.status}
									value={filters.status}
									onValueChange={(next) => {
										if (busy) return;
										setStatus(next === "archived" ? "archived" : "inbox");
										picks.reset();
										setSavedNotice(false);
									}}
									options={[
										{ value: "inbox", label: <Icon icon={Inbox} size="sm" />, ariaLabel: m.title },
										{ value: "archived", label: <Icon icon={Archive} size="sm" />, ariaLabel: m.archived },
									]}
								/>
							</div>
							<div className="min-w-0 flex-1">
								<ComposerCard capture={capture} hasStorage={hasStorage} onCreated={notifyArchivedCapture} />
							</div>
							<div className="flex flex-none items-center gap-1.5 pt-1.5">
								{view === "masonry" ? (
									<TagFilterButton
										status={filters.status}
										selectedTags={tags}
										onToggleTag={toggleTag}
										onClearTags={clearTags}
									/>
								) : null}
								<SegmentedControl
									iconOnly
									aria-label={m.view}
									value={view}
									onValueChange={(next) => setView(next === "list" ? "list" : "masonry")}
									options={[
										{ value: "list", label: <Icon icon={List} size="sm" />, ariaLabel: m.list },
										{ value: "masonry", label: <Icon icon={LayoutGrid} size="sm" />, ariaLabel: m.masonry },
									]}
								/>
							</div>
						</div>
						{tags.length > 0 ? (
							<div className="flex max-h-20 flex-wrap items-center gap-1.5 overflow-y-auto">
								{tags.map((activeTag) => (
									<Chip
										key={activeTag}
										icon={Tag}
										onRemove={() => toggleTag(activeTag)}
										removeLabel={m.removeTag(activeTag)}
									>
										{activeTag}
									</Chip>
								))}
								{tags.length > 1 ? (
									<Button variant="quiet" size="xs" onClick={clearTags}>
										{m.clearTags}
									</Button>
								) : null}
							</div>
						) : null}
						<InboxItems
							list={list}
							emptyTitle={filters.status === "inbox" ? m.empty : m.emptyArchive}
							onClear={filtered ? clear : undefined}
							view={view}
							picks={picks}
							status={filters.status}
							selectedTags={tags}
							onToggleTag={toggleTag}
							onClearTags={clearTags}
							menuActions={contextMenu.actions}
							menuDisabled={switching || busy}
							onOpen={(id) => {
								if (!switching) item.open(id);
							}}
						/>
					</div>
				</PageShell>
				{drop.over ? <FileDropOverlay label={m.dropHere} /> : null}
				{contextMenu.dialog}
				<PromoteDialog
					open={promoteTarget !== null && promotion.made === undefined}
					promotion={promotion}
					count={promoteTarget?.items.length ?? 0}
					showIncludeBody={promoteTarget?.items.length === 1 && promoteTarget.items[0]?.has_body === true}
					onClose={() => {
						promotion.reset();
						setPromoteTarget(null);
					}}
					onPromote={(includeBody) => {
						if (!promoteTarget) return;
						void promotion.promote(
							promoteTarget.items.map((each) => each.id),
							{ includeBody },
						);
					}}
				/>
				<PromoteWarnings
					promotion={promotion}
					onClose={() => {
						const wasPicks = promoteTarget?.fromPicks ?? false;
						setPromoteTarget(null);
						if (wasPicks) picks.reset();
					}}
				/>
			</section>
			{item.openId !== null ? (
				<DetailDialog
					key={item.openId}
					id={item.openId}
					onClosed={item.close}
					onMutated={picks.drop}
					leave={item.leave}
				/>
			) : null}
		</>
	);
}
