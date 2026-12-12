import { Button, Icon, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@monti-cms/shared-ui";
import { ConfirmDialog, FloatingPanel, SearchInput } from "@monti-cms/ui";
import { Copy, File, FileText, Film, LayoutGrid, List, type LucideIcon, Music, Plus, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import type { Folder, MediaDetail } from "../../data/types.ts";
import { useMessages } from "../../i18n/i18n.tsx";
import { Choice, CountFilter, MontiEmpty, ScreenPage, useAsk } from "../page.tsx";

export type MediaLayout = "grid" | "list";

/** 파일을 쓰는 글 하나: 보이는 제목과 그 글의 편집 주소. */
interface MediaUse {
	id: string;
	title: string;
	href: string;
}

/** 폴더 거르기의 `전체`. */
export const ALL_FOLDERS = "all";

export interface MediaViewProps {
	/** 지금 폴더 · 찾는 말에 맞는 파일. */
	items: readonly MediaDetail[];
	/** 라이브러리의 파일 수(머리의 `11개`). */
	total: number;
	/** 미디어 폴더(`scope === "media"`). */
	folders: readonly Folder[];
	/** 폴더마다의 파일 수. `all`은 전체다. */
	counts: Readonly<Record<string, number>>;
	/** 고른 폴더 id, 또는 `all`. */
	folder: string;
	onFolderChange: (folder: string) => void;
	query: string;
	onQueryChange: (query: string) => void;
	layout: MediaLayout;
	onLayoutChange: (layout: MediaLayout) => void;
	/** `파일 상세`에 연 파일. */
	selected?: MediaDetail;
	/** 연 파일을 쓰는 글. */
	uses: readonly MediaUse[];
	/** 파일을 누르면 그 id, 패널을 닫으면 `undefined`. */
	onSelect: (id: string | undefined) => void;
	onUpload: () => void;
	onCopyUrl: (item: MediaDetail) => void;
	/** 확인 창에서 `삭제`를 누른 뒤에 부른다. */
	onDelete: (id: string) => void;
	/** 바닥에 잠깐 뜨는 완료 알림. */
	toast?: string;
	/** 머리 끝 칸: Monti AI 알약. */
	headerEnd?: ReactNode;
}

const isImage = (item: MediaDetail) => item.mime_type.startsWith("image/");

function fileIcon(mime: string): LucideIcon {
	if (mime.startsWith("video/")) return Film;
	if (mime.startsWith("audio/")) return Music;
	if (mime.startsWith("text/") || mime === "application/pdf") return FileText;
	return File;
}

/** 파일의 그림: 그림 파일은 그 그림, 아니면 종류 아이콘. `thumb`는 목록의 작은 네모다. */
function Preview({ item, shape }: { item: MediaDetail; shape: "card" | "thumb" | "detail" }) {
	const box = {
		card: "aspect-video w-full rounded-lg object-cover",
		thumb: "size-8 rounded-md object-cover",
		detail: "aspect-video w-full rounded-lg object-contain",
	}[shape];
	if (isImage(item)) return <img src={item.url} alt="" loading="lazy" className={`block bg-field ${box}`} />;
	return (
		<span className={`flex items-center justify-center bg-field text-label ${box}`}>
			<Icon icon={fileIcon(item.mime_type)} size={shape === "thumb" ? "md" : "lg"} />
		</span>
	);
}

/**
 * 미디어: 머리(제목 · 개수 · 찾기 · 격자/목록 · `+ 파일 올리기` · Monti AI), 폴더 거르기, 파일 격자나 목록.
 * 파일을 누르면 오른쪽에 `파일 상세` 패널이 열리고, 거기서 주소를 복사하거나 확인 창을 거쳐 삭제한다.
 */
export function MediaView(props: MediaViewProps) {
	const messages = useMessages();
	const t = messages.media;
	const deleting = useAsk<MediaDetail>();
	const filtered = props.query !== "" || props.folder !== ALL_FOLDERS;
	return (
		<ScreenPage
			title={messages.pages.media}
			count={t.count(props.total)}
			actions={<HeaderActions {...props} />}
			headerEnd={props.headerEnd}
			toast={props.toast}
			aside={
				props.selected ? (
					<Detail
						item={props.selected}
						uses={props.uses}
						onClose={() => props.onSelect(undefined)}
						onCopyUrl={props.onCopyUrl}
						onDelete={deleting.ask}
					/>
				) : null
			}
		>
			<CountFilter
				label={t.folders}
				value={props.folder}
				onValueChange={props.onFolderChange}
				options={[
					{ value: ALL_FOLDERS, label: t.all, count: props.counts[ALL_FOLDERS] ?? 0 },
					...props.folders.map((folder) => ({
						value: folder.id,
						label: folder.name,
						count: props.counts[folder.id] ?? 0,
					})),
				]}
			/>
			{props.items.length === 0 ? (
				<MontiEmpty
					title={filtered ? t.noMatch.title : t.empty.title}
					description={filtered ? t.noMatch.description : t.empty.description}
				/>
			) : props.layout === "grid" ? (
				<Grid {...props} />
			) : (
				<MediaTable {...props} />
			)}
			<ConfirmDialog
				open={deleting.open}
				onOpenChange={(open) => {
					if (!open) deleting.close();
				}}
				title={t.removeTitle(deleting.subject?.filename ?? "")}
				description={t.removeNote}
				confirmLabel={t.remove}
				cancelLabel={messages.cancel}
				danger
				onConfirm={() => {
					if (deleting.subject !== undefined) props.onDelete(deleting.subject.id);
					deleting.close();
				}}
			/>
		</ScreenPage>
	);
}

function HeaderActions({ query, onQueryChange, layout, onLayoutChange, onUpload }: MediaViewProps) {
	const t = useMessages().media;
	return (
		<>
			<div className="w-60">
				<SearchInput size="lg" value={query} onValueChange={onQueryChange} placeholder={t.search} />
			</div>
			<Choice
				label={t.layout}
				value={layout}
				onValueChange={onLayoutChange}
				options={[
					{ value: "grid", label: <LayoutLabel icon={LayoutGrid} label={t.grid} /> },
					{ value: "list", label: <LayoutLabel icon={List} label={t.list} /> },
				]}
			/>
			<Button variant="primary" size="lg" onClick={onUpload}>
				<Icon icon={Plus} />
				{t.upload}
			</Button>
		</>
	);
}

function LayoutLabel({ icon, label }: { icon: LucideIcon; label: string }) {
	return (
		<span className="inline-flex items-center gap-1.5">
			<Icon icon={icon} />
			{label}
		</span>
	);
}

/** 파일의 한 줄 요약: 크기(px)가 있으면 그것과 용량. */
function metaOf(item: MediaDetail, size: (bytes: number) => string): string {
	const dimensions = item.width !== null && item.height !== null ? `${item.width}×${item.height} · ` : "";
	return `${dimensions}${size(item.size)}`;
}

function Grid({ items, selected, onSelect }: MediaViewProps) {
	const messages = useMessages();
	return (
		<div className="@container pb-6">
			<ul className="m-0 grid list-none @2xl:grid-cols-3 @4xl:grid-cols-4 @6xl:grid-cols-5 grid-cols-2 gap-3 p-0">
				{items.map((item) => (
					<li key={item.id} className="min-w-0">
						<button
							type="button"
							aria-pressed={selected?.id === item.id}
							data-selected={selected?.id === item.id || undefined}
							onClick={() => onSelect(item.id)}
							className="flex w-full min-w-0 cursor-pointer flex-col gap-2 rounded-xl border border-border bg-surface-1 p-2 text-start font-sans text-ink outline-none transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-2 data-selected:bg-selected"
						>
							<Preview item={item} shape="card" />
							<span className="flex min-w-0 flex-col gap-0.5 px-1 pb-1">
								<span className="truncate font-semibold text-type-body">{item.filename}</span>
								<span className="truncate text-label text-type-caption tabular-nums">
									{metaOf(item, messages.format.size)}
								</span>
							</span>
						</button>
					</li>
				))}
			</ul>
		</div>
	);
}

function MediaTable({ items, selected, onSelect }: MediaViewProps) {
	const messages = useMessages();
	const t = messages.media;
	return (
		<div className="pb-6">
			<Table>
				<TableHeader>
					<TableRow>
						<TableHead compact>
							<span className="sr-only">{t.columns.preview}</span>
						</TableHead>
						<TableHead grow>{t.columns.name}</TableHead>
						<TableHead>{t.columns.type}</TableHead>
						<TableHead align="end">{t.columns.size}</TableHead>
						<TableHead>{t.columns.updated}</TableHead>
					</TableRow>
				</TableHeader>
				<TableBody>
					{items.map((item) => (
						<TableRow key={item.id} selected={selected?.id === item.id}>
							<TableCell compact>
								<Preview item={item} shape="thumb" />
							</TableCell>
							<TableCell grow>
								<button
									type="button"
									onClick={() => onSelect(item.id)}
									className="-ms-1.5 inline-flex h-8 max-w-full cursor-pointer items-center rounded-md border-0 bg-transparent px-1.5 font-sans font-semibold text-ink text-type-body outline-none hover:bg-hover focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-2"
								>
									<span className="truncate">{item.filename}</span>
								</button>
							</TableCell>
							<TableCell>
								<span className="font-mono text-label text-type-label">{item.mime_type}</span>
							</TableCell>
							<TableCell align="end">
								<span className="text-label tabular-nums">{messages.format.size(item.size)}</span>
							</TableCell>
							<TableCell>
								<span className="text-label tabular-nums">{messages.format.date(item.updated_at)}</span>
							</TableCell>
						</TableRow>
					))}
				</TableBody>
			</Table>
		</div>
	);
}

/** 상세의 한 줄: 왼쪽 이름, 오른쪽 값. */
function Fact({ label, children }: { label: string; children: ReactNode }) {
	return (
		<div className="flex items-baseline justify-between gap-3">
			<dt className="flex-none text-label">{label}</dt>
			<dd className="m-0 min-w-0 truncate text-end tabular-nums">{children}</dd>
		</div>
	);
}

/** 오른쪽 `파일 상세` 패널: 큰 그림, 이름, 종류 · 크기 · 용량 · 올린 날, 쓰는 글, 주소 복사 · 삭제. */
function Detail({
	item,
	uses,
	onClose,
	onCopyUrl,
	onDelete,
}: {
	item: MediaDetail;
	uses: readonly MediaUse[];
	onClose: () => void;
	onCopyUrl: (item: MediaDetail) => void;
	onDelete: (item: MediaDetail) => void;
}) {
	const messages = useMessages();
	const t = messages.media;
	return (
		<FloatingPanel
			title={t.detail}
			width="sm"
			onClose={onClose}
			closeLabel={t.closeDetail}
			footer={
				<div className="flex justify-between gap-2">
					<Button variant="secondary" onClick={() => onCopyUrl(item)}>
						<Icon icon={Copy} />
						{t.copyUrl}
					</Button>
					<Button variant="danger" onClick={() => onDelete(item)}>
						<Icon icon={Trash2} />
						{t.remove}
					</Button>
				</div>
			}
		>
			<div className="flex flex-col gap-4">
				<Preview item={item} shape="detail" />
				<p className="m-0 break-all font-semibold text-type-body">{item.filename}</p>
				<dl className="m-0 flex flex-col gap-2 text-type-menu">
					<Fact label={t.type}>
						<span className="font-mono">{item.mime_type}</span>
					</Fact>
					{item.width !== null && item.height !== null ? (
						<Fact label={t.dimensions}>
							{item.width}×{item.height}
						</Fact>
					) : null}
					<Fact label={t.size}>{messages.format.size(item.size)}</Fact>
					<Fact label={t.created}>{messages.format.date(item.created_at)}</Fact>
				</dl>
				<section className="flex flex-col gap-2 border-divider border-t pt-4">
					<h3 className="m-0 font-semibold text-type-menu">{t.uses}</h3>
					{uses.length === 0 ? (
						<p className="m-0 text-label text-type-menu">{t.noUses}</p>
					) : (
						<ul className="m-0 flex list-none flex-col gap-1 p-0">
							{uses.map((use) => (
								<li key={use.id} className="min-w-0">
									<a
										href={use.href}
										className="block truncate rounded-xs text-ink text-type-menu no-underline outline-none hover:underline focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-2"
									>
										{use.title}
									</a>
								</li>
							))}
						</ul>
					)}
				</section>
			</div>
		</FloatingPanel>
	);
}
