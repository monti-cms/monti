import { type AdminPluginPageProps, isComposingKey } from "@monti-cms/admin";
import {
	Button,
	EmptyState,
	FileDropOverlay,
	LoadMore,
	MontiMotion,
	PageHeader,
	PageShell,
	SearchInput,
	Skeleton,
	Toast,
} from "@monti-cms/ui";
import { type DragEvent, type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { ComposerCard } from "./composer-card.tsx";
import { DetailDialog } from "./detail-dialog.tsx";
import { FilterBar } from "./filter-bar.tsx";
import { useInboxUi } from "./inbox-context.tsx";
import type { ItemsViewProps } from "./item-view.ts";
import { ListView } from "./list-view.tsx";
import { MasonryView } from "./masonry-view.tsx";
import { PromoteDialog, PromoteWarnings, usePromote } from "./promote.tsx";
import { useHasStorage, useInboxList } from "./queries.ts";
import { SelectionPanel } from "./selection-panel.tsx";
import { useCapture } from "./use-capture.ts";
import { useFilters, useViewMode } from "./use-filters.ts";
import { usePicks } from "./use-picks.ts";

/** 상단 헤더 우측 검색 전용 칸. 글 · 미디어 화면과 같은 폭과 한글 IME · Escape 지우기 규칙을 따른다. */
function HeaderSearch({ value, onChange }: { value: string; onChange: (next: string) => void }) {
	const { m } = useInboxUi();
	const onKeyDown = (event: KeyboardEvent) => {
		if (isComposingKey(event)) {
			if (event.key === "Enter") event.preventDefault();
			return;
		}
		if (event.key === "Escape" && !event.defaultPrevented && value !== "") {
			event.stopPropagation();
			onChange("");
		}
	};
	return (
		<form
			onSubmit={(event) => event.preventDefault()}
			onKeyDown={onKeyDown}
			className="w-56 min-w-40 max-w-full shrink"
		>
			<SearchInput
				name="q"
				size="md"
				maxLength={200}
				value={value}
				onValueChange={onChange}
				placeholder={m.search}
				aria-label={m.search}
				clearLabel={m.clear}
			/>
		</form>
	);
}

/** 조각들과, 목록이 비었거나 읽지 못했을 때의 안내. */
function Items({
	list: { query, items },
	emptyTitle,
	onClear,
	view,
	...itemsView
}: Omit<ItemsViewProps, "items"> & {
	list: ReturnType<typeof useInboxList>;
	emptyTitle: string;
	/** 걸어 둔 조건이 있으면 그것을 푸는 일. */
	onClear: (() => void) | undefined;
	view: "list" | "masonry";
}) {
	const { m } = useInboxUi();
	if (query.isPending) {
		return (
			<div role="status" aria-label={m.loading} className="grid h-36 grid-cols-4 gap-4">
				{["first", "second", "third", "fourth"].map((key) => (
					<Skeleton key={key} corner="control" motion="delayed" />
				))}
			</div>
		);
	}
	if (query.isError && items.length === 0) {
		return (
			<Notice
				state="problem"
				title={m.listError}
				action={<Button onClick={() => void query.refetch()}>{m.retry}</Button>}
			/>
		);
	}
	if (items.length === 0) {
		return onClear ? (
			<Notice state="search" title={m.noResult} action={<Button onClick={onClear}>{m.clearFilters}</Button>} />
		) : (
			<Notice state="empty" title={emptyTitle} />
		);
	}
	const View = view === "list" ? ListView : MasonryView;
	return (
		<div aria-busy={query.isPlaceholderData || undefined} className="flex flex-col gap-4">
			<View items={items} {...itemsView} />
			{query.hasNextPage ? (
				<LoadMore
					label={m.loadMore}
					retryLabel={m.retry}
					loading={query.isFetchingNextPage}
					paused={query.isFetching}
					error={query.isFetchNextPageError ? m.listError : undefined}
					loaded={items.length}
					onLoadMore={() => void query.fetchNextPage()}
				/>
			) : null}
		</div>
	);
}

function Notice({
	state,
	title,
	action,
}: {
	state: "empty" | "search" | "problem";
	title: string;
	action?: ReactNode;
}) {
	return (
		<div role={state === "problem" ? "alert" : "status"} className="flex flex-1 items-center justify-center py-10">
			<EmptyState illustration={<MontiMotion state={state} size="lg" />} title={title} action={action} />
		</div>
	);
}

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
			// 닫은 조각이 주소에 남으면 같은 링크로 다시 열 수 없다. 단, 초안 등 다른 경로로 이미 옮겼으면 덮어쓰지 않는다.
			if (!options?.navigated && requested !== null) api.navigate("/p/inbox/inbox", { replace: true });
		},
	};
}

/** `인박스` 페이지: 헤더 검색과 빠른 캡처를 분리하고, 표준 체크박스 · 하단 일괄 막대로 정리한다. */
export function InboxPage({ search = "" }: Pick<AdminPluginPageProps, "search">) {
	const { api, m } = useInboxUi();
	const [view, setView] = useViewMode();
	const { text, setText, filters, filtered, setTag, setStatus, clear } = useFilters();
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
	const [bulkError, setBulkError] = useState<string>();
	const [askingPromote, setAskingPromote] = useState(false);
	// 상태·검색 전환 중 이전 목록(`isPlaceholderData`)이 남아 있을 때는 선택·해제를 잠가 잘못된 조각 삭제를 막는다.
	const switching = list.query.isPlaceholderData;
	const picks = usePicks(bulkBusy || promotion.pending || switching);
	const item = useOpenItem(search);
	const resetPromote = promotion.reset;
	// 고른 조각이 바뀌면 이전 오류를 지우고, 선택이 비면 승격 창도 닫는다.
	useEffect(() => {
		setBulkError(undefined);
		resetPromote();
		if (picks.ids.length === 0) setAskingPromote(false);
	}, [picks.ids, resetPromote]);
	const toastMessage = savedNotice ? m.savedToInbox : (bulkError ?? (picks.ids.length > 100 ? m.bulkLimit : undefined));
	const toastIsError = !savedNotice && bulkError !== undefined;
	return (
		<>
			{/* 상세 창은 이 칸 밖에 둔다. 창의 본문에 놓은 파일이 여기까지 올라와 조각이 하나 더 생기지 않게 한다. */}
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
								onOpenPromote={() => {
									promotion.reset();
									setAskingPromote(true);
								}}
								onBusyChange={setBulkBusy}
								onError={setBulkError}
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
					{/* 끊기지 않는 긴 글이 화면을 옆으로 밀지 않게, 너비는 담긴 것이 아니라 화면이 정한다. */}
					<div className="flex flex-1 flex-col gap-4 contain-inline-size">
						<ComposerCard capture={capture} hasStorage={hasStorage} onCreated={notifyArchivedCapture} />
						<FilterBar
							status={filters.status}
							onStatusChange={(next) => {
								if (bulkBusy || promotion.pending) return;
								setStatus(next);
								picks.reset();
								setSavedNotice(false);
							}}
							tag={filters.tag}
							onTagChange={setTag}
							view={view}
							onViewChange={setView}
						/>
						<Items
							list={list}
							emptyTitle={filters.status === "inbox" ? m.empty : m.emptyArchive}
							onClear={filtered ? clear : undefined}
							view={view}
							picks={picks}
							onOpen={(id) => {
								if (!switching) item.open(id);
							}}
						/>
					</div>
				</PageShell>
				{drop.over ? <FileDropOverlay label={m.dropHere} /> : null}
				<PromoteDialog
					open={askingPromote && promotion.made === undefined}
					promotion={promotion}
					count={picks.ids.length}
					showIncludeBody={picks.ids.length === 1 && picks.items[0]?.has_body === true}
					onClose={() => {
						promotion.reset();
						setAskingPromote(false);
					}}
					onPromote={(includeBody) => void promotion.promote(picks.ids, { includeBody })}
				/>
				<PromoteWarnings
					promotion={promotion}
					onClose={() => {
						setAskingPromote(false);
						picks.reset();
					}}
				/>
			</section>
			{item.openId !== null ? (
				<DetailDialog key={item.openId} id={item.openId} onClosed={item.close} leave={item.leave} />
			) : null}
		</>
	);
}
