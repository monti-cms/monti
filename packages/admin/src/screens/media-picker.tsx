import { Button, Icon } from "@monti-cms/shared-ui";
import { Dialog, EmptyState, SearchInput } from "@monti-cms/ui";
import { Folder } from "lucide-react";
import { useState } from "react";
import { useFixtures } from "../app/demo.tsx";
import type { MediaDetail } from "../data/types.ts";
import { useMessages } from "../i18n/i18n.tsx";

// 미디어 보관함 고르기 창: 에디터 `/` 그림 넣기와 글 설정의 대표 이미지 바꾸기가 함께 쓴다.

export function MediaPickerDialog({
	open,
	onOpenChange,
	onPick,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	onPick: (file: MediaDetail) => void;
}) {
	const m = useMessages();
	const fixtures = useFixtures();
	const [query, setQuery] = useState("");
	const [folderId, setFolderId] = useState<string | null>(null);

	const folders = fixtures.folders.filter((folder) => folder.scope === "media" && folder.parent_id === folderId);
	const needle = query.trim().toLowerCase();
	const images = fixtures.media.filter((file) => {
		if (!file.mime_type.startsWith("image/")) return false;
		if (needle !== "") return file.filename.toLowerCase().includes(needle);
		return folderId === null ? true : file.folder_id === folderId;
	});

	const close = () => {
		setQuery("");
		setFolderId(null);
		onOpenChange(false);
	};

	return (
		<Dialog
			open={open}
			onOpenChange={(next) => (next ? onOpenChange(true) : close())}
			title={m.nav.media}
			actions={
				<Button variant="quiet" onClick={close}>
					{m.cancel}
				</Button>
			}
		>
			<div className="flex flex-col gap-3">
				<div className="flex items-center gap-2">
					<div className="flex-1">
						<SearchInput size="sm" value={query} onValueChange={setQuery} placeholder={m.media.search} />
					</div>
					{folderId !== null ? (
						<Button variant="quiet" size="sm" onClick={() => setFolderId(null)}>
							{m.media.root}
						</Button>
					) : null}
				</div>
				{needle === "" && folders.length > 0 ? (
					<div className="flex flex-wrap gap-1.5">
						{folders.map((folder) => (
							<Button key={folder.id} variant="secondary" size="sm" onClick={() => setFolderId(folder.id)}>
								<Icon icon={Folder} size="sm" />
								{folder.name}
							</Button>
						))}
					</div>
				) : null}
				{images.length === 0 ? (
					<EmptyState title={m.media.empty.title} description={m.media.empty.description} />
				) : (
					<div className="grid max-h-80 grid-cols-3 gap-2.5 overflow-y-auto p-0.5">
						{images.map((file) => (
							<button
								key={file.id}
								type="button"
								onClick={() => {
									onPick(file);
									close();
								}}
								className="group flex cursor-pointer flex-col gap-1.5 rounded-lg border border-divider bg-surface-1 p-1.5 text-start font-sans outline-none hover:border-control-ring focus-visible:outline-2 focus-visible:outline-focus"
							>
								<span className="flex aspect-video w-full overflow-hidden rounded-sm bg-field">
									<img src={file.url} alt={file.filename} loading="lazy" className="size-full object-cover" />
								</span>
								<span className="truncate text-ink text-type-caption">{file.filename}</span>
							</button>
						))}
					</div>
				)}
			</div>
		</Dialog>
	);
}
