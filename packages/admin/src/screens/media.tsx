import {
	BulkActionBar,
	Button,
	Checkbox,
	ConfirmDialog,
	EmptyState,
	Field,
	FloatingPanel,
	Icon,
	Input,
	Menu,
	MenuItem,
	SearchInput,
	Select,
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
	ToggleButton,
	Tooltip,
} from "@monti-cms/ui";
import { useNavigate, useSearch } from "@tanstack/react-router";
import {
	ArrowDown,
	ArrowUp,
	Check,
	ChevronDown,
	ChevronRight,
	Copy,
	FileText,
	Film,
	Folder,
	FolderPlus,
	LayoutGrid,
	List,
	Music,
	Trash2,
	Upload,
} from "lucide-react";
import { type DragEvent, type MouseEvent, useEffect, useRef, useState } from "react";
import type { MediaDetail } from "../data/types.ts";
import { titleOf } from "../entities/entry/model/entry.ts";
import { folderPath } from "../entities/folder/model/tree.ts";
import { mediaUsesOf } from "../entities/media/model/uses.ts";
import { useFixtures, useUpdateFixtures } from "../shared/api/provider.tsx";
import { useMessages } from "../shared/i18n/i18n.tsx";
import { usePref } from "../shared/settings/prefs.ts";
import { useToast } from "../shared/ui/toast.ts";
import { MoveFolderMenu, NewFolderDialog } from "./folder-dialog.tsx";
import { AdminFrame, PageHeader, PageToast } from "./frame.tsx";

// 미디어: 폴더 칸과 파일 칸을 격자·목록으로 전환해 보고, 종류·쓰임으로 거르며, 파일을 누르면 오른쪽에 파일 상세가 선다.

const isImage = (file: MediaDetail) => file.mime_type.startsWith("image/");
const isAudioVideo = (file: MediaDetail) => file.mime_type.startsWith("video/") || file.mime_type.startsWith("audio/");

/** 이미지가 아닌 파일의 아이콘: 영상 · 소리 · 그 밖의 문서. */
const fileIcon = (file: MediaDetail) =>
	file.mime_type.startsWith("video/") ? Film : file.mime_type.startsWith("audio/") ? Music : FileText;

/** 파일 종류를 짧게(`PNG`, `PDF`). */
const kindOf = (file: MediaDetail) => (file.filename.split(".").pop() ?? file.mime_type).toUpperCase();

export function MediaScreen() {
	const m = useMessages();
	const fixtures = useFixtures();
	const update = useUpdateFixtures();
	const navigate = useNavigate();
	const search = useSearch({ from: "/frame/media" });
	const [listView, setListView] = usePref("listView");
	const [toast, notify] = useToast();
	const [query, setQuery] = useState("");
	const [kindFilter, setKindFilter] = useState<"all" | "image" | "media" | "other">("all");
	const [usageFilter, setUsageFilter] = useState<"all" | "used" | "unused">("all");
	const [sortBy, setSortBy] = useState<"created" | "name">("created");
	const [sortDir, setSortDir] = useState<"desc" | "asc">("desc");
	const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
	const [creatingFolder, setCreatingFolder] = useState(false);
	const [dropZone, setDropZone] = useState<string | null>(null);
	const [confirmTrash, setConfirmTrash] = useState<{ ids: ReadonlySet<string>; usesCount: number } | null>(null);
	const upload = useRef<HTMLInputElement>(null);
	const folderId = search.folder ?? null;
	const go = (next: { folder?: string; file?: string }) => navigate({ to: "/media", search: next });

	const scopeKey = `${folderId ?? ""}\0${query}\0${kindFilter}\0${usageFilter}`;
	useEffect(() => {
		void scopeKey;
		setPicked(new Set());
	}, [scopeKey]);

	const path = folderPath(fixtures.folders, search.folder);
	const folders = fixtures.folders.filter((folder) => folder.scope === "media" && folder.parent_id === folderId);
	const mediaFolders = fixtures.folders.filter((folder) => folder.scope === "media");
	const inFolder = (id: string) => fixtures.media.filter((file) => file.folder_id === id).length;
	const needle = query.trim().toLowerCase();
	const filteredFiles = fixtures.media.filter((file) => {
		const inScope = needle === "" ? file.folder_id === folderId : file.filename.toLowerCase().includes(needle);
		if (!inScope) return false;
		if (kindFilter === "image" && !isImage(file)) return false;
		if (kindFilter === "media" && !isAudioVideo(file)) return false;
		if (kindFilter === "other" && (isImage(file) || isAudioVideo(file))) return false;
		const usesCount = mediaUsesOf(fixtures, file.id).length;
		if (usageFilter === "used" && usesCount === 0) return false;
		if (usageFilter === "unused" && usesCount > 0) return false;
		return true;
	});
	const files = [...filteredFiles].sort((a, b) => {
		const diff =
			sortBy === "name" ? a.filename.localeCompare(b.filename, "ko") : a.created_at.getTime() - b.created_at.getTime();
		return sortDir === "asc" ? diff : -diff;
	});
	const activeFilterCount = (kindFilter !== "all" ? 1 : 0) + (usageFilter !== "all" ? 1 : 0);
	const allPicked = files.length > 0 && files.every((file) => picked.has(file.id));
	const pick = (id: string, on: boolean) =>
		setPicked((prev) => {
			const next = new Set(prev);
			if (on) next.add(id);
			else next.delete(id);
			return next;
		});
	const keepCard = (event: MouseEvent) => event.stopPropagation();

	const movePicked = (targetFolder: string | null) => {
		update((prev) => ({
			...prev,
			media: prev.media.map((file) => (picked.has(file.id) ? { ...file, folder_id: targetFolder } : file)),
		}));
		setPicked(new Set());
		notify(m.media.moved);
	};

	const executeTrash = (ids: ReadonlySet<string>) => {
		update((prev) => ({
			...prev,
			media: prev.media.filter((file) => !ids.has(file.id)),
			trashedMedia: [...prev.media.filter((file) => ids.has(file.id)), ...prev.trashedMedia],
			trash: [
				...prev.media
					.filter((file) => ids.has(file.id))
					.map((file) => ({ kind: "media" as const, id: file.id, name: file.filename, trashed_at: new Date() })),
				...prev.trash,
			],
		}));
		if (search.file && ids.has(search.file)) go({ folder: search.folder });
		setPicked(new Set());
		notify(m.media.removed);
	};

	const requestTrash = (ids: ReadonlySet<string>) => {
		const usesCount = fixtures.media
			.filter((file) => ids.has(file.id))
			.reduce((sum, file) => sum + mediaUsesOf(fixtures, file.id).length, 0);
		if (usesCount > 0) {
			setConfirmTrash({ ids, usesCount });
			return;
		}
		executeTrash(ids);
	};

	const open = fixtures.media.find((file) => file.id === search.file);

	const add = (dropped: readonly File[], targetFolder: string | null = folderId) => {
		if (dropped.length === 0) return;
		const now = new Date();
		const added: MediaDetail[] = dropped.map((file) => {
			const id = crypto.randomUUID();
			return {
				id,
				key: id,
				folder_id: targetFolder,
				filename: file.name,
				mime_type: file.type || "application/octet-stream",
				size: file.size,
				width: null,
				height: null,
				created_at: now,
				updated_at: now,
				url: URL.createObjectURL(file),
				uses: [],
			};
		});
		update((prev) => ({ ...prev, media: [...added, ...prev.media] }));
		notify(m.media.uploaded(added.length));
	};

	const onMainDragOver = (event: DragEvent<HTMLDivElement>) => {
		if (!event.dataTransfer.types.includes("Files")) return;
		event.preventDefault();
		setDropZone("main");
	};
	const onMainDragLeave = (event: DragEvent<HTMLDivElement>) => {
		if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropZone(null);
	};
	const onMainDrop = (event: DragEvent<HTMLDivElement>) => {
		event.preventDefault();
		setDropZone(null);
		add([...event.dataTransfer.files], folderId);
	};

	const title =
		path.length === 0 ? (
			m.nav.media
		) : (
			<span className="flex items-center gap-1.5">
				<button
					type="button"
					onClick={() => go({})}
					className="cursor-pointer border-0 bg-transparent p-0 font-sans text-muted text-type-title hover:text-ink"
				>
					{m.nav.media}
				</button>
				{path.map((folder, index) => (
					<span key={folder.id} className="flex items-center gap-1.5">
						<span className="text-muted">
							<Icon icon={ChevronRight} />
						</span>
						{index === path.length - 1 ? (
							folder.name
						) : (
							<button
								type="button"
								onClick={() => go({ folder: folder.id })}
								className="cursor-pointer border-0 bg-transparent p-0 font-sans text-muted text-type-title hover:text-ink"
							>
								{folder.name}
							</button>
						)}
					</span>
				))}
			</span>
		);

	return (
		<AdminFrame
			aside={
				open === undefined ? null : (
					<FileDetail
						key={open.id}
						file={open}
						onClose={() => go({ folder: search.folder })}
						notify={notify}
						onRequestTrash={() => requestTrash(new Set([open.id]))}
					/>
				)
			}
		>
			<PageHeader title={title} count={m.media.count(files.length)}>
				<div className="w-60">
					<SearchInput size="lg" placeholder={m.media.search} value={query} onValueChange={setQuery} />
				</div>
				<Button variant="secondary" size="lg" onClick={() => setCreatingFolder(true)}>
					<Icon icon={FolderPlus} />
					{m.media.newFolder}
				</Button>
				<Button variant="primary" size="lg" onClick={() => upload.current?.click()}>
					<Icon icon={Upload} />
					{m.media.upload}
				</Button>
				<input
					ref={upload}
					type="file"
					multiple
					hidden
					onChange={(event) => {
						add([...(event.target.files ?? [])]);
						event.target.value = "";
					}}
				/>
			</PageHeader>
			{/* biome-ignore lint/a11y/noStaticElementInteractions: 파일 끌어 놓기 영역. */}
			<div
				className="flex flex-1 flex-col gap-5 pt-4 pb-6"
				onDragOver={onMainDragOver}
				onDragLeave={onMainDragLeave}
				onDrop={onMainDrop}
			>
				{dropZone === "main" ? (
					<div className="rounded-xl border border-primary border-dashed bg-primary-soft/50 px-4 py-3 text-center font-medium text-primary-soft-ink text-type-body">
						{m.media.dropHint}
					</div>
				) : null}
				<div className="flex flex-wrap items-center justify-between gap-2">
					<div className="flex items-center gap-1.5">
						<Menu
							trigger={
								<Button variant={kindFilter === "all" ? "quiet" : "secondary"} size="sm">
									{kindFilter === "all"
										? m.media.kindFilter
										: kindFilter === "image"
											? m.media.kindImage
											: kindFilter === "media"
												? m.media.kindMedia
												: m.media.kindDocument}
									<Icon icon={ChevronDown} size="sm" />
								</Button>
							}
						>
							{(
								[
									{ value: "all", label: m.media.kindAll },
									{ value: "image", label: m.media.kindImage },
									{ value: "media", label: m.media.kindMedia },
									{ value: "other", label: m.media.kindDocument },
								] as const
							).map((option) => (
								<MenuItem key={option.value} onClick={() => setKindFilter(option.value)}>
									{kindFilter === option.value ? <Icon icon={Check} size="sm" /> : <span className="size-3.5" />}
									{option.label}
								</MenuItem>
							))}
						</Menu>
						<Menu
							trigger={
								<Button variant={usageFilter === "all" ? "quiet" : "secondary"} size="sm">
									{usageFilter === "all"
										? m.media.usageFilter
										: usageFilter === "used"
											? m.media.usageUsed
											: m.media.usageUnused}
									<Icon icon={ChevronDown} size="sm" />
								</Button>
							}
						>
							{(
								[
									{ value: "all", label: m.media.usageAll },
									{ value: "used", label: m.media.usageUsed },
									{ value: "unused", label: m.media.usageUnused },
								] as const
							).map((option) => (
								<MenuItem key={option.value} onClick={() => setUsageFilter(option.value)}>
									{usageFilter === option.value ? <Icon icon={Check} size="sm" /> : <span className="size-3.5" />}
									{option.label}
								</MenuItem>
							))}
						</Menu>
						{activeFilterCount > 0 ? (
							<Button
								variant="quiet"
								size="sm"
								onClick={() => {
									setKindFilter("all");
									setUsageFilter("all");
								}}
							>
								{m.list.filterClear}
							</Button>
						) : null}
					</div>
					<div className="flex items-center gap-1">
						<Button
							variant="quiet"
							size="sm"
							onClick={() => {
								if (sortBy === "created") {
									if (sortDir === "desc") setSortDir("asc");
									else {
										setSortBy("name");
										setSortDir("asc");
									}
								} else if (sortDir === "asc") {
									setSortDir("desc");
								} else {
									setSortBy("created");
									setSortDir("desc");
								}
							}}
						>
							<Icon icon={sortDir === "asc" ? ArrowUp : ArrowDown} size="sm" />
							{sortBy === "created" ? m.media.sortNewest : m.media.sortName}
						</Button>
						<Tooltip label={m.media.viewGrid}>
							<ToggleButton
								size="sm"
								iconOnly
								aria-label={m.media.viewGrid}
								pressed={listView.mediaLayout === "grid"}
								onClick={() => setListView({ ...listView, mediaLayout: "grid" })}
							>
								<Icon icon={LayoutGrid} size="sm" />
							</ToggleButton>
						</Tooltip>
						<Tooltip label={m.media.viewList}>
							<ToggleButton
								size="sm"
								iconOnly
								aria-label={m.media.viewList}
								pressed={listView.mediaLayout === "list"}
								onClick={() => setListView({ ...listView, mediaLayout: "list" })}
							>
								<Icon icon={List} size="sm" />
							</ToggleButton>
						</Tooltip>
					</div>
				</div>

				{needle === "" && activeFilterCount === 0 && folders.length > 0 ? (
					<ul className="m-0 grid list-none grid-cols-4 gap-4 p-0">
						{folders.map((folder) => (
							<li key={folder.id}>
								<button
									type="button"
									data-drop={dropZone === folder.id || undefined}
									onClick={() => go({ folder: folder.id })}
									onDragOver={(event) => {
										if (!event.dataTransfer.types.includes("Files")) return;
										event.preventDefault();
										event.stopPropagation();
										setDropZone(folder.id);
									}}
									onDrop={(event) => {
										event.preventDefault();
										event.stopPropagation();
										setDropZone(null);
										add([...event.dataTransfer.files], folder.id);
									}}
									className="flex h-9 w-full cursor-pointer items-center gap-2.5 rounded-lg border border-border bg-surface-1 px-3.5 font-sans text-ink text-type-body hover:bg-hover data-drop:border-primary data-drop:bg-primary-soft"
								>
									<span className="text-label">
										<Icon icon={Folder} />
									</span>
									<span className="min-w-0 flex-1 truncate text-start">{folder.name}</span>
									<span className="text-muted tabular-nums">{inFolder(folder.id)}</span>
								</button>
							</li>
						))}
					</ul>
				) : null}
				{files.length === 0 && (needle !== "" || activeFilterCount > 0 || folders.length === 0) ? (
					needle === "" && activeFilterCount === 0 ? (
						<EmptyState title={m.media.empty.title} description={m.media.empty.description} />
					) : (
						<EmptyState title={m.media.noMatch.title} description={m.media.noMatch.description} />
					)
				) : listView.mediaLayout === "list" ? (
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead compact>
									<Checkbox
										aria-label={m.media.selectAll}
										checked={allPicked}
										indeterminate={picked.size > 0 && !allPicked}
										onCheckedChange={(on) => setPicked(new Set(on ? files.map((file) => file.id) : []))}
									/>
								</TableHead>
								<TableHead grow>{m.media.name}</TableHead>
								<TableHead>{m.media.type}</TableHead>
								<TableHead>{m.media.size}</TableHead>
								<TableHead>{m.media.uses}</TableHead>
								<TableHead>{m.media.created}</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{files.map((file) => {
								const checked = picked.has(file.id);
								return (
									<TableRow
										key={file.id}
										selected={checked || file.id === search.file}
										onClick={() => go({ folder: search.folder, file: file.id })}
									>
										<TableCell compact>
											{/* biome-ignore lint/a11y/noStaticElementInteractions: 줄 열기 클릭만 막는다. */}
											{/* biome-ignore lint/a11y/useKeyWithClickEvents: 키보드는 체크박스가 받는다. */}
											<span className="inline-flex" onClick={keepCard}>
												<Checkbox
													aria-label={m.media.select(file.filename)}
													checked={checked}
													onCheckedChange={(on) => pick(file.id, on)}
												/>
											</span>
										</TableCell>
										<TableCell grow>
											<span className="flex min-w-0 items-center gap-2.5">
												<span className="flex size-7 flex-none items-center justify-center overflow-hidden rounded-sm bg-field text-muted">
													{isImage(file) ? (
														<img src={file.url} alt="" className="size-full object-cover" />
													) : (
														<Icon icon={fileIcon(file)} size="sm" />
													)}
												</span>
												<button
													type="button"
													className="min-w-0 cursor-pointer truncate border-0 bg-transparent p-0 font-medium font-sans text-ink outline-none focus-visible:underline"
												>
													{file.filename}
												</button>
											</span>
										</TableCell>
										<TableCell>
											<span className="text-label text-type-caption">{kindOf(file)}</span>
										</TableCell>
										<TableCell>
											<span className="text-label tabular-nums">{m.format.size(file.size)}</span>
										</TableCell>
										<TableCell>
											<span className="text-label">{m.media.usedBy(mediaUsesOf(fixtures, file.id).length)}</span>
										</TableCell>
										<TableCell>
											<span className="text-label tabular-nums">{m.format.date(file.created_at)}</span>
										</TableCell>
									</TableRow>
								);
							})}
						</TableBody>
					</Table>
				) : (
					<ul className="m-0 grid list-none grid-cols-4 gap-x-4 gap-y-6 p-0">
						{files.map((file) => {
							const checked = picked.has(file.id);
							return (
								<li key={file.id} className="group/card relative">
									{/* biome-ignore lint/a11y/noStaticElementInteractions: 카드 열기 클릭만 막는다. */}
									{/* biome-ignore lint/a11y/useKeyWithClickEvents: 키보드는 체크박스가 받는다. */}
									<span
										onClick={keepCard}
										data-checked={checked || undefined}
										className="absolute start-2 top-2 z-10 inline-flex rounded-sm bg-surface-0/90 p-0.5 opacity-0 transition-opacity focus-within:opacity-100 group-hover/card:opacity-100 data-checked:opacity-100"
									>
										<Checkbox
											aria-label={m.media.select(file.filename)}
											checked={checked}
											onCheckedChange={(on) => pick(file.id, on)}
										/>
									</span>
									<button
										type="button"
										data-selected={file.id === search.file || checked || undefined}
										onClick={() => go({ folder: search.folder, file: file.id })}
										className="group flex w-full cursor-pointer flex-col gap-2 rounded-xl border-0 bg-transparent p-0 text-start font-sans outline-none focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-solid focus-visible:outline-offset-2"
									>
										<span className="flex aspect-video w-full items-center justify-center overflow-hidden rounded-xl bg-field text-label transition-shadow group-hover:ring-1 group-hover:ring-control-ring group-data-selected:ring-2 group-data-selected:ring-ink">
											{isImage(file) ? (
												<img src={file.url} alt="" className="size-full object-cover" />
											) : (
												<span className="flex flex-col items-center gap-1.5">
													<Icon icon={fileIcon(file)} size="lg" />
													<span className="rounded-xs bg-surface-1 px-1.5 py-0.5 font-mono font-semibold text-label text-type-caption">
														{kindOf(file)}
													</span>
												</span>
											)}
										</span>
										<span className="flex min-w-0 flex-col">
											<span className="truncate text-ink text-type-body">{file.filename}</span>
											<span className="truncate text-label text-type-caption">
												{isImage(file) && file.width !== null ? `${file.width}×${file.height}` : kindOf(file)}
												{" · "}
												{m.media.usedBy(mediaUsesOf(fixtures, file.id).length)}
											</span>
										</span>
									</button>
								</li>
							);
						})}
					</ul>
				)}
			</div>
			<div className="pointer-events-none sticky bottom-6 flex justify-center *:pointer-events-auto">
				<BulkActionBar count={picked.size} onClear={() => setPicked(new Set())} clearLabel={m.list.bulk.clear}>
					<MoveFolderMenu folders={mediaFolders} rootLabel={m.media.root} onMove={movePicked} />
					<Button variant="danger" onClick={() => requestTrash(picked)}>
						<Icon icon={Trash2} />
						{m.media.remove}
					</Button>
				</BulkActionBar>
			</div>
			<NewFolderDialog
				open={creatingFolder}
				onOpenChange={setCreatingFolder}
				scope="media"
				parentId={folderId}
				onCreated={() => notify(m.list.folderCreated)}
			/>
			<ConfirmDialog
				open={confirmTrash !== null}
				onOpenChange={(next) => {
					if (!next) setConfirmTrash(null);
				}}
				title={m.media.deleteUsedTitle}
				description={m.media.deleteUsedNote(confirmTrash?.usesCount ?? 0)}
				confirmLabel={m.media.remove}
				cancelLabel={m.cancel}
				danger
				onConfirm={() => {
					if (confirmTrash) executeTrash(confirmTrash.ids);
					setConfirmTrash(null);
				}}
			/>
			<PageToast toast={toast} />
		</AdminFrame>
	);
}

/** 오른쪽의 파일 상세: 미리보기, 이름 · 폴더(고칠 수 있다), 정보, 쓰는 곳, 주소 복사 · 휴지통으로. */
function FileDetail({
	file,
	onClose,
	notify,
	onRequestTrash,
}: {
	file: MediaDetail;
	onClose: () => void;
	notify: (message: string) => void;
	onRequestTrash: () => void;
}) {
	const m = useMessages();
	const fixtures = useFixtures();
	const update = useUpdateFixtures();
	const navigate = useNavigate();
	const dot = file.filename.lastIndexOf(".");
	const [base, extension] = dot > 0 ? [file.filename.slice(0, dot), file.filename.slice(dot)] : [file.filename, ""];
	const [name, setName] = useState(base);
	const change = (next: Partial<MediaDetail>) =>
		update((prev) => ({
			...prev,
			media: prev.media.map((item) => (item.id === file.id ? { ...item, ...next, updated_at: new Date() } : item)),
		}));
	const folders = fixtures.folders.filter((folder) => folder.scope === "media");
	const users = mediaUsesOf(fixtures, file.id);

	return (
		<FloatingPanel
			title={<span className="truncate">{file.filename}</span>}
			width="md"
			onClose={onClose}
			closeLabel={m.media.closeDetail}
			footer={
				<div className="flex items-center gap-2">
					<Button
						variant="secondary"
						onClick={() => {
							void navigator.clipboard?.writeText(new URL(file.url, location.href).href);
							notify(m.media.copied);
						}}
					>
						<Icon icon={Copy} />
						{m.media.copyUrl}
					</Button>
					<span className="ms-auto">
						<Button variant="danger" onClick={onRequestTrash}>
							<Icon icon={Trash2} />
							{m.media.remove}
						</Button>
					</span>
				</div>
			}
		>
			<div className="flex flex-col gap-6">
				<span className="flex aspect-video w-full items-center justify-center overflow-hidden rounded-xl bg-field text-muted">
					{isImage(file) ? (
						<img src={file.url} alt={file.filename} className="size-full object-contain" />
					) : (
						<Icon icon={fileIcon(file)} size="lg" />
					)}
				</span>
				<div className="flex flex-col gap-4">
					<Field label={m.media.name}>
						<Input
							value={name}
							onChange={(event) => setName(event.target.value)}
							onBlur={() => {
								const next = `${name.trim() || base}${extension}`;
								if (next !== file.filename) change({ filename: next });
							}}
						/>
					</Field>
					<Field label={m.media.folder}>
						<Select
							aria-label={m.media.folder}
							value={file.folder_id ?? "root"}
							onValueChange={(next) => change({ folder_id: next === "root" || next === null ? null : next })}
							options={[
								{ value: "root", label: m.media.root },
								...folders.map((folder) => ({ value: folder.id, label: folder.name })),
							]}
						/>
					</Field>
				</div>
				<dl className="m-0 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-type-body">
					<dt className="text-label">{m.media.type}</dt>
					<dd className="m-0">{file.mime_type}</dd>
					<dt className="text-label">{m.media.size}</dt>
					<dd className="m-0">
						{file.width !== null ? `${file.width}×${file.height} · ` : ""}
						{m.format.size(file.size)}
					</dd>
					<dt className="text-label">{m.media.created}</dt>
					<dd className="m-0 tabular-nums">{m.format.date(file.created_at)}</dd>
				</dl>
				<section className="flex flex-col gap-2">
					<h3 className="m-0 text-type-heading">{m.media.uses}</h3>
					{users.length === 0 ? (
						<p className="m-0 text-muted text-type-body">{m.media.noUses}</p>
					) : (
						<ul className="m-0 flex list-none flex-col p-0">
							{users.map((entry) => (
								<li key={entry.id}>
									<button
										type="button"
										onClick={() =>
											navigate({ to: "/c/$collection/$id", params: { collection: entry.collection, id: entry.id } })
										}
										className="flex h-8 w-full cursor-pointer items-center rounded-md border-0 bg-transparent px-2 text-start font-sans text-ink text-type-body hover:bg-hover"
									>
										<span className="truncate">{titleOf(entry)}</span>
									</button>
								</li>
							))}
						</ul>
					)}
				</section>
			</div>
		</FloatingPanel>
	);
}
