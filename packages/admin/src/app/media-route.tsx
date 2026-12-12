import { useNavigate, useSearch } from "@tanstack/react-router";
import { useState } from "react";
import type { MediaDetail } from "../data/types.ts";
import { useMessages } from "../i18n/i18n.tsx";
import { ALL_FOLDERS, MediaView } from "../screens/media/view.tsx";
import { usePref } from "../settings/prefs.ts";
import { AiLauncher } from "./ai-dock.tsx";
import { titleOf, useFixtures, useToast, useUpdateFixtures } from "./demo.tsx";

// 미디어의 데모 컨테이너: 폴더와 연 파일은 주소(`#/media?folder&file`)에, 격자/목록은 개인 설정에 둔다.
// 올리기는 데모 파일 하나를 더하고, 삭제는 파일을 휴지통으로 옮긴다(사이드바의 개수도 함께 바뀐다).
// 서버가 오면 `media.upload` · `media.delete` Operation이 맡는다.

/** 폴더(`all`이면 모두)와 찾는 말(파일 이름, 대소문자 무시)에 맞는 파일. */
export function filterMedia(files: readonly MediaDetail[], folder: string, query: string): MediaDetail[] {
	const words = query.trim().toLowerCase();
	return files.filter(
		(file) =>
			(folder === ALL_FOLDERS || file.folder_id === folder) &&
			(words === "" || file.filename.toLowerCase().includes(words)),
	);
}

/** 데모의 새 파일: 그림 네 장을 돌려 쓴다. */
function uploaded(serial: number, folder: string | null): MediaDetail {
	const now = new Date();
	const id = crypto.randomUUID();
	return {
		id,
		key: id,
		folder_id: folder,
		filename: `upload-${serial}.png`,
		mime_type: "image/png",
		size: 320_000 + serial * 1_024,
		width: 1600,
		height: 900,
		created_at: now,
		updated_at: now,
		url: `/fixture-media/picture-${(serial % 4) + 1}.svg`,
		uses: [],
	};
}

export function MediaRoute() {
	const fixtures = useFixtures();
	const update = useUpdateFixtures();
	const messages = useMessages();
	const navigate = useNavigate();
	const search = useSearch({ from: "/frame/media" });
	const [listView, setListView] = usePref("listView");
	const [query, setQuery] = useState("");
	const [serial, setSerial] = useState(1);
	const [toast, notify] = useToast();

	const folders = fixtures.folders.filter((folder) => folder.scope === "media");
	const folder = folders.some((candidate) => candidate.id === search.folder)
		? (search.folder ?? ALL_FOLDERS)
		: ALL_FOLDERS;
	const selected = fixtures.media.find((file) => file.id === search.file);
	const go = (next: { folder?: string; file?: string }) =>
		navigate({
			to: "/media",
			search: { folder: next.folder === ALL_FOLDERS ? undefined : next.folder, file: next.file },
		});

	return (
		<MediaView
			items={filterMedia(fixtures.media, folder, query)}
			total={fixtures.media.length}
			folders={folders}
			counts={Object.fromEntries([
				[ALL_FOLDERS, fixtures.media.length],
				...folders.map((candidate) => [candidate.id, filterMedia(fixtures.media, candidate.id, "").length]),
			])}
			folder={folder}
			onFolderChange={(next) => go({ folder: next, file: search.file })}
			query={query}
			onQueryChange={setQuery}
			layout={listView.mediaLayout}
			onLayoutChange={(mediaLayout) => setListView({ ...listView, mediaLayout })}
			selected={selected}
			uses={(selected?.uses ?? []).flatMap((use) => {
				const entry = fixtures.entries.find((candidate) => candidate.id === use.source_id);
				if (entry === undefined) return [];
				return [
					{
						id: `${entry.id}:${use.field_path}`,
						title: titleOf(entry) || messages.list.untitled,
						href: `#/c/${encodeURIComponent(entry.collection)}/${entry.id}`,
					},
				];
			})}
			onSelect={(file) => go({ folder, file })}
			onUpload={() => {
				const file = uploaded(serial, folder === ALL_FOLDERS ? null : folder);
				setSerial(serial + 1);
				update((prev) => ({ ...prev, media: [file, ...prev.media] }));
				notify(messages.media.uploaded);
			}}
			onCopyUrl={(item) => {
				navigator.clipboard?.writeText(new URL(item.url, window.location.href).href).catch(() => {});
				notify(messages.media.copied);
			}}
			onDelete={(id) => {
				const file = fixtures.media.find((candidate) => candidate.id === id);
				if (file === undefined) return;
				update((prev) => ({
					...prev,
					media: prev.media.filter((candidate) => candidate.id !== id),
					trash: [{ kind: "media", id, name: file.filename, trashed_at: new Date() }, ...prev.trash],
					trashedMedia: [file, ...prev.trashedMedia],
				}));
				go({ folder });
				notify(messages.media.removed);
			}}
			toast={toast}
			headerEnd={<AiLauncher />}
		/>
	);
}
