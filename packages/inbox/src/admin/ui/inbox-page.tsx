import type { AdminPluginPageProps } from "@monti-cms/admin";
import { Button, Chip, FileDropOverlay, Icon, PageHeader, PageShell, SegmentedControl, Toast } from "@monti-cms/ui";
import { Archive, Inbox, LayoutGrid, List, Tag } from "lucide-react";
import { type DragEvent, useEffect, useRef, useState } from "react";
import { ComposerCard } from "./composer-card.tsx";
import { DetailDialog } from "./detail-dialog.tsx";
import { DraftTrayButton, DraftTrayPanel } from "./draft-tray.tsx";
import { useInboxUi } from "./inbox-context.tsx";
import { HeaderSearch, InboxItems } from "./inbox-items.tsx";
import { useItemContextActions } from "./item-menu.tsx";
import { useHasStorage, useInboxList } from "./queries.ts";
import { SelectionPanel } from "./selection-panel.tsx";
import { TagFilterButton } from "./tag-filter-menu.tsx";
import { useCapture } from "./use-capture.ts";
import { useDraftTray } from "./use-draft-tray.ts";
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
		close: () => {
			setOpenId(null);
			if (requested !== null) api.navigate("/p/inbox/inbox", { replace: true });
		},
	};
}

/** 본문 아래에 3초 동안 뜨는 알림. */
function useNotice() {
	const [notice, setNotice] = useState<string>();
	const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
	useEffect(() => () => clearTimeout(timer.current), []);
	const show = (message: string) => {
		setNotice(message);
		clearTimeout(timer.current);
		timer.current = setTimeout(() => setNotice(undefined), 3000);
	};
	return { notice, show, hide: () => setNotice(undefined) };
}

/** `인박스` 페이지: 1줄 통합 도구 막대(상태 · 캡처 · 태그 필터 · 보기 전환), 카드/행 우클릭 메뉴, 하단 일괄 막대, 오른쪽 초안 바구니. */
export function InboxPage({ search = "" }: Pick<AdminPluginPageProps, "search">) {
	const { api, m } = useInboxUi();
	const [view, setView] = useViewMode();
	const { text, setText, tags, filters, filtered, toggleTag, clearTags, setStatus, clear } = useFilters();
	const list = useInboxList(api, filters);
	const capture = useCapture();
	const hasStorage = useHasStorage(api);
	const { notice, show: showNotice, hide: hideNotice } = useNotice();
	const notifyArchivedCapture = () => {
		if (filters.status === "archived") showNotice(m.savedToInbox);
	};
	const drop = useFileDrop(hasStorage === true, (files) => capture.upload(files, notifyArchivedCapture));
	const tray = useDraftTray();
	const [trayOpen, setTrayOpen] = useState(false);
	const [bulkBusy, setBulkBusy] = useState(false);
	// 고른 것이 바뀌면 앞선 실패는 지난 일이므로, 실패한 때의 선택을 함께 쥐었다가 달라지면 지운다.
	const [failed, setFailed] = useState<{ message: string; ids: readonly string[] }>();
	const setActionError = (message: string | undefined) => setFailed(message ? { message, ids: picks.ids } : undefined);
	const switching = list.query.isPlaceholderData;
	const item = useOpenItem(search);
	const contextMenu = useItemContextActions({
		onOpen: (id) => {
			if (!switching) item.open(id);
		},
		onToggleTray: (target) => {
			if (!tray.toggle(target)) showNotice(m.trayLimit);
		},
		onMutated: (id) => picks.drop(id),
		onError: setActionError,
	});
	const busy = bulkBusy || contextMenu.busy;
	const picks = usePicks(busy || switching);
	/** 고른 것을 담고 체크를 푼다. 자리가 없어 담지 못한 것은 고른 채로 남긴다. */
	const addPicksToTray = () => {
		const leftOut = new Set(tray.add(picks.items).map((each) => each.id));
		for (const id of picks.ids) if (!leftOut.has(id)) picks.drop(id);
		if (leftOut.size > 0) showNotice(m.trayLimit);
	};
	if (failed && failed.ids !== picks.ids) setFailed(undefined);
	const toastMessage = notice ?? failed?.message ?? (picks.ids.length > 100 ? m.bulkLimit : undefined);
	const toastIsError = notice === undefined && failed !== undefined;
	return (
		<>
			<section aria-label={m.title} className="relative flex h-full min-h-0 min-w-0 flex-1" {...drop.handlers}>
				<PageShell
					flushBottom
					header={
						<PageHeader
							title={m.title}
							meta={list.total === undefined ? undefined : m.count(list.total)}
							actions={
								<>
									<HeaderSearch value={text} narrow={trayOpen} onChange={setText} />
									<DraftTrayButton open={trayOpen} onToggle={() => setTrayOpen((was) => !was)} />
								</>
							}
						/>
					}
					sidePanel={trayOpen ? <DraftTrayPanel onOpen={item.open} onClose={() => setTrayOpen(false)} /> : undefined}
					floatingBar={
						picks.picking ? (
							<SelectionPanel
								picks={picks}
								status={filters.status}
								externalBusy={contextMenu.busy}
								onAddToTray={addPicksToTray}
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
										hideNotice();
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
			</section>
			{item.openId !== null ? (
				<DetailDialog
					id={item.openId}
					ids={list.items.map((each) => each.id)}
					onClosed={item.close}
					onMoved={item.open}
					onMutated={picks.drop}
					leave={item.leave}
				/>
			) : null}
		</>
	);
}
