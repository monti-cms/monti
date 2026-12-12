import {
	BulkActionBar,
	Button,
	Checkbox,
	ConfirmDialog,
	EmptyState,
	FloatingPanel,
	Icon,
	Menu,
	MenuItem,
	SearchInput,
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@monti-cms/ui";
import { useNavigate } from "@tanstack/react-router";
import { Check, ChevronDown, Ellipsis, FileText, Folder, RotateCcw, Trash2 } from "lucide-react";
import { type MouseEvent, useEffect, useState } from "react";
import type { TrashItem } from "../data/types.ts";
import type { Fixtures } from "../fixtures/scenarios.ts";
import { useFixtures, useUpdateFixtures } from "../shared/api/provider.tsx";
import { useMessages } from "../shared/i18n/i18n.tsx";
import { ReadingDoc } from "../shared/ui/reading-doc.tsx";
import { useToast } from "../shared/ui/toast.ts";
import { AdminFrame, PageHeader, PageToast } from "./frame.tsx";

// 휴지통: 지운 글 · 폴더 · 파일. 줄을 누르면 옆 패널에서 읽기 전용으로 내용을 확인하고, 복원(글은 항상 초안 상태)하거나 영구 삭제한다.

const keyOf = (item: TrashItem) => `${item.kind}:${item.id}`;
const MS_PER_DAY = 86_400_000;
const daysLeft = (trashedAt: Date) => Math.max(0, 30 - Math.floor((Date.now() - trashedAt.getTime()) / MS_PER_DAY));
const keepRow = (event: MouseEvent) => event.stopPropagation();

/** 고른 항목을 휴지통에서 빼고, 복원이면 원래 자리로 돌려 놓는다. 글은 자동 발행하지 않고 초안으로 되살린다. */
function takeOut(prev: Fixtures, keys: ReadonlySet<string>, restore: boolean): Fixtures {
	const hit = (kind: TrashItem["kind"], id: string) => keys.has(`${kind}:${id}`);
	const restoredEntries = prev.trashedEntries
		.filter((entry) => hit("entry", entry.id))
		.map((entry) => ({
			...entry,
			locales: Object.fromEntries(Object.keys(entry.locales).map((code) => [code, "draft" as const])),
			published_at: null,
		}));
	const restoredMedia = prev.trashedMedia.filter((file) => hit("media", file.id));
	const restoredFolders = prev.trashedFolders.filter((folder) => hit("folder", folder.id));
	return {
		...prev,
		trash: prev.trash.filter((item) => !keys.has(keyOf(item))),
		trashedEntries: prev.trashedEntries.filter((entry) => !hit("entry", entry.id)),
		trashedMedia: prev.trashedMedia.filter((file) => !hit("media", file.id)),
		trashedFolders: prev.trashedFolders.filter((folder) => !hit("folder", folder.id)),
		entries: restore ? [...restoredEntries, ...prev.entries] : prev.entries,
		media: restore ? [...restoredMedia, ...prev.media] : prev.media,
		folders: restore ? [...restoredFolders, ...prev.folders] : prev.folders,
	};
}

export function TrashScreen() {
	const m = useMessages();
	const fixtures = useFixtures();
	const update = useUpdateFixtures();
	const navigate = useNavigate();
	const [toast, notify] = useToast();
	const [query, setQuery] = useState("");
	const [kindFilter, setKindFilter] = useState<"all" | TrashItem["kind"]>("all");
	const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
	const [previewing, setPreviewing] = useState<TrashItem | null>(null);
	/** 영구 삭제를 확인하는 중인 항목들(`all`은 비우기). */
	const [confirming, setConfirming] = useState<ReadonlySet<string> | "all" | undefined>(undefined);

	const needle = query.trim().toLowerCase();
	const scopeKey = `${kindFilter}\0${needle}`;
	useEffect(() => {
		void scopeKey;
		setPicked(new Set());
	}, [scopeKey]);
	const items = fixtures.trash.filter((item) => {
		if (kindFilter !== "all" && item.kind !== kindFilter) return false;
		if (needle !== "" && !(item.name ?? m.trash.untitled).toLowerCase().includes(needle)) return false;
		return true;
	});
	const allPicked = items.length > 0 && items.every((item) => picked.has(keyOf(item)));

	const restore = (keys: ReadonlySet<string>) => {
		let action: { label: string; onClick: () => void } | undefined;
		if (keys.size === 1) {
			const [onlyKey] = [...keys];
			const entry = fixtures.trashedEntries.find((item) => `entry:${item.id}` === onlyKey);
			const file = fixtures.trashedMedia.find((item) => `media:${item.id}` === onlyKey);
			if (entry) {
				action = {
					label: m.trash.openRestored,
					onClick: () => navigate({ to: "/c/$collection/$id", params: { collection: entry.collection, id: entry.id } }),
				};
			} else if (file) {
				action = {
					label: m.trash.openRestored,
					onClick: () => navigate({ to: "/media", search: { file: file.id } }),
				};
			}
		}
		update((prev) => takeOut(prev, keys, true));
		setPicked(new Set());
		if (previewing && keys.has(keyOf(previewing))) setPreviewing(null);
		notify(m.trash.restored(keys.size), action);
	};
	const remove = (keys: ReadonlySet<string>) => {
		const emptying = keys.size === fixtures.trash.length;
		update((prev) => takeOut(prev, keys, false));
		setPicked(new Set());
		if (previewing && keys.has(keyOf(previewing))) setPreviewing(null);
		notify(emptying ? m.trash.emptied : m.trash.removed(keys.size));
	};
	const confirmKeys = confirming === "all" ? new Set(fixtures.trash.map(keyOf)) : (confirming ?? new Set<string>());

	const activePreview =
		previewing && fixtures.trash.some((item) => keyOf(item) === keyOf(previewing)) ? previewing : null;

	return (
		<AdminFrame
			aside={
				activePreview ? (
					<TrashPreview
						item={activePreview}
						onClose={() => setPreviewing(null)}
						onRestore={() => restore(new Set([keyOf(activePreview)]))}
						onRemove={() => setConfirming(new Set([keyOf(activePreview)]))}
					/>
				) : null
			}
		>
			<PageHeader title={m.nav.trash} count={m.trash.count(items.length)}>
				{fixtures.trash.length > 0 ? (
					<>
						<div className="w-56">
							<SearchInput size="lg" placeholder={m.trash.search} value={query} onValueChange={setQuery} />
						</div>
						<Button variant="danger" onClick={() => setConfirming("all")}>
							{m.trash.empty}
						</Button>
					</>
				) : null}
			</PageHeader>
			<div className="flex flex-1 flex-col gap-4 pt-4 pb-6">
				{fixtures.trash.length > 0 ? (
					<div className="flex items-center gap-2">
						<Menu
							trigger={
								<Button variant={kindFilter === "all" ? "quiet" : "secondary"} size="sm">
									{kindFilter === "all" ? m.trash.kindAll : m.trash.kinds[kindFilter]}
									<Icon icon={ChevronDown} size="sm" />
								</Button>
							}
						>
							{(["all", "entry", "folder", "media"] as const).map((kind) => (
								<MenuItem key={kind} onClick={() => setKindFilter(kind)}>
									{kindFilter === kind ? <Icon icon={Check} size="sm" /> : <span className="size-3.5" />}
									{kind === "all" ? m.trash.kindAll : m.trash.kinds[kind]}
								</MenuItem>
							))}
						</Menu>
					</div>
				) : null}

				{items.length === 0 ? (
					<EmptyState title={m.trash.blank.title} description={m.trash.blank.description} />
				) : (
					<Table layout="fixed" fixedColumnsWidth={88}>
						<TableHeader>
							<TableRow>
								<TableHead compact>
									<Checkbox
										aria-label={m.trash.selectAll}
										checked={allPicked}
										indeterminate={picked.size > 0 && !allPicked}
										onCheckedChange={(on) => setPicked(new Set(on ? items.map(keyOf) : []))}
									/>
								</TableHead>
								<TableHead grow widthPercent={52}>
									{m.trash.columns.name}
								</TableHead>
								<TableHead widthPercent={14}>{m.trash.columns.kind}</TableHead>
								<TableHead widthPercent={17}>{m.trash.columns.expires}</TableHead>
								<TableHead widthPercent={17}>{m.trash.columns.trashed}</TableHead>
								<TableHead compact />
							</TableRow>
						</TableHeader>
						<TableBody>
							{items.map((item) => {
								const key = keyOf(item);
								const name = item.name ?? m.trash.untitled;
								const selected = picked.has(key) || (activePreview !== null && keyOf(activePreview) === key);
								return (
									<TableRow key={key} selected={selected} onClick={() => setPreviewing(item)}>
										<TableCell compact>
											{/* biome-ignore lint/a11y/noStaticElementInteractions: 줄 열기 클릭만 막는다. */}
											{/* biome-ignore lint/a11y/useKeyWithClickEvents: 키보드는 체크박스가 받는다. */}
											<span className="inline-flex" onClick={keepRow}>
												<Checkbox
													aria-label={m.trash.select(name)}
													checked={picked.has(key)}
													onCheckedChange={(on) =>
														setPicked((prev) => {
															const next = new Set(prev);
															if (on) next.add(key);
															else next.delete(key);
															return next;
														})
													}
												/>
											</span>
										</TableCell>
										<TableCell grow>
											<button
												type="button"
												data-untitled={item.name === null || undefined}
												className="cursor-pointer border-0 bg-transparent p-0 text-start font-sans font-semibold text-ink outline-none focus-visible:underline data-untitled:text-muted"
											>
												{name}
											</button>
										</TableCell>
										<TableCell>{m.trash.kinds[item.kind]}</TableCell>
										<TableCell>
											<span className="text-label tabular-nums">{m.trash.daysLeft(daysLeft(item.trashed_at))}</span>
										</TableCell>
										<TableCell>
											<span className="text-label tabular-nums">{m.format.date(item.trashed_at)}</span>
										</TableCell>
										<TableCell compact>
											{/* biome-ignore lint/a11y/noStaticElementInteractions: 줄 열기 클릭만 막는다. */}
											{/* biome-ignore lint/a11y/useKeyWithClickEvents: 키보드는 버튼이 받는다. */}
											<span className="inline-flex" onClick={keepRow}>
												<Menu
													align="end"
													trigger={
														<Button variant="quiet" size="sm" iconOnly aria-label={m.trash.more(name)}>
															<Icon icon={Ellipsis} />
														</Button>
													}
												>
													<MenuItem onClick={() => restore(new Set([key]))}>{m.trash.restore}</MenuItem>
													<MenuItem danger onClick={() => setConfirming(new Set([key]))}>
														{m.trash.remove}
													</MenuItem>
												</Menu>
											</span>
										</TableCell>
									</TableRow>
								);
							})}
						</TableBody>
					</Table>
				)}
			</div>
			<div className="pointer-events-none sticky bottom-6 flex justify-center *:pointer-events-auto">
				<BulkActionBar count={picked.size} onClear={() => setPicked(new Set())} clearLabel={m.list.bulk.clear}>
					<Button variant="quiet" onClick={() => restore(picked)}>
						{m.trash.restore}
					</Button>
					<Button variant="danger" onClick={() => setConfirming(picked)}>
						{m.trash.remove}
					</Button>
				</BulkActionBar>
			</div>
			<ConfirmDialog
				open={confirming !== undefined}
				onOpenChange={(open) => {
					if (!open) setConfirming(undefined);
				}}
				title={confirming === "all" ? m.trash.emptyTitle : m.trash.removeTitle(confirmKeys.size)}
				description={confirming === "all" ? m.trash.emptyNote(fixtures.trash.length) : m.trash.removeNote}
				confirmLabel={confirming === "all" ? m.trash.empty : m.trash.remove}
				cancelLabel={m.cancel}
				danger
				onConfirm={() => {
					remove(confirmKeys);
					setConfirming(undefined);
				}}
			/>
			<PageToast toast={toast} />
		</AdminFrame>
	);
}

/** 휴지통 항목 읽기 전용 미리보기 패널. */
function TrashPreview({
	item,
	onClose,
	onRestore,
	onRemove,
}: {
	item: TrashItem;
	onClose: () => void;
	onRestore: () => void;
	onRemove: () => void;
}) {
	const m = useMessages();
	const fixtures = useFixtures();
	const entry = item.kind === "entry" ? fixtures.trashedEntries.find((e) => e.id === item.id) : undefined;
	const media = item.kind === "media" ? fixtures.trashedMedia.find((f) => f.id === item.id) : undefined;
	const doc = entry?.body;

	return (
		<FloatingPanel
			title={<span className="truncate">{item.name ?? m.trash.untitled}</span>}
			width="md"
			onClose={onClose}
			closeLabel={m.trash.previewClose}
			footer={
				<div className="flex items-center gap-2">
					<Button variant="secondary" onClick={onRestore}>
						<Icon icon={RotateCcw} size="sm" />
						{m.trash.restore}
					</Button>
					<span className="ms-auto">
						<Button variant="danger" onClick={onRemove}>
							<Icon icon={Trash2} size="sm" />
							{m.trash.remove}
						</Button>
					</span>
				</div>
			}
		>
			<div className="flex flex-col gap-5">
				<dl className="m-0 grid grid-cols-[auto_1fr] gap-x-5 gap-y-1.5 text-type-label">
					<dt className="text-muted">{m.trash.columns.kind}</dt>
					<dd className="m-0 text-ink">{m.trash.kinds[item.kind]}</dd>
					<dt className="text-muted">{m.trash.columns.expires}</dt>
					<dd className="m-0 text-ink tabular-nums">{m.trash.daysLeft(daysLeft(item.trashed_at))}</dd>
					<dt className="text-muted">{m.trash.columns.trashed}</dt>
					<dd className="m-0 text-ink tabular-nums">{m.format.date(item.trashed_at)}</dd>
				</dl>
				{media ? (
					<div className="flex flex-col gap-3">
						<span className="flex aspect-video w-full items-center justify-center overflow-hidden rounded-xl bg-field text-muted">
							{media.mime_type.startsWith("image/") ? (
								<img src={media.url} alt={media.filename} className="size-full object-contain" />
							) : (
								<Icon icon={FileText} size="lg" />
							)}
						</span>
						<span className="text-label text-type-caption">
							{media.mime_type} · {m.format.size(media.size)}
						</span>
					</div>
				) : entry ? (
					<div className="flex flex-col gap-3 border-divider border-t pt-4">
						{entry.slug ? <span className="font-mono text-muted text-type-caption">/{entry.slug}</span> : null}
						{doc ? (
							<ReadingDoc doc={doc} />
						) : (
							<p className="m-0 text-muted text-type-body">
								{typeof entry.fields.summary === "string" && entry.fields.summary
									? entry.fields.summary
									: m.trash.kinds.entry}
							</p>
						)}
					</div>
				) : (
					<div className="flex items-center gap-2 rounded-lg border border-border bg-surface-1 px-3 py-2.5 text-label text-type-body">
						<Icon icon={Folder} />
						<span>{item.name ?? m.trash.untitled}</span>
					</div>
				)}
			</div>
		</FloatingPanel>
	);
}
