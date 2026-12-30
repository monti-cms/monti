import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { MediaItem } from "../../../data/types.ts";
import { AdminClientError } from "../../../shared/api/client.ts";
import { useAdminClient, useUploadTransport } from "../../../shared/api/provider.tsx";
import type { UploadProgress } from "../../../shared/api/upload-transport.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { useCanReadMedia } from "../../schema/ui/use-can-read-media.ts";
import { mediaQueries } from "../api/queries.ts";
import { uploadMediaFile } from "../api/upload.ts";

/** 화면 하나가 함께 보는 미디어: 목록 앞쪽 200건에, 이 화면에서 고르거나 올린 파일을 더한 것. */
interface MediaLibrary {
	items: ReadonlyMap<string, MediaItem>;
	/** 방금 올린 이미지의 미리보기(`blob:`). 올린 주소가 열리기를 기다리지 않고 바로 보인다. */
	previews: ReadonlyMap<string, string>;
	/** 목록을 다 읽어, 없는 id를 `media.get`으로 확인해도 되는지. */
	settled: boolean;
	/** 저장소가 없는 사이트인지. 미디어를 읽지 않는다. */
	unavailable: boolean;
	remember: (items: readonly MediaItem[]) => void;
	/** 파일을 올리고 등록해 바로 쓸 수 있게 기억한다. `signal`이 끊기면 실패로 끝난다. */
	upload: (
		file: File,
		options: { folderId: string | null; onProgress?: UploadProgress; signal?: AbortSignal },
	) => Promise<MediaItem>;
}

const MediaLibraryContext = createContext<MediaLibrary | null>(null);

export function useMediaLibrary(): MediaLibrary {
	const library = useContext(MediaLibraryContext);
	if (library === null) throw new Error("MediaLibraryProvider 안에서만 쓸 수 있다");
	return library;
}

/** 올린 이미지의 `blob:` 미리보기를 쥐고 있다가 화면을 떠날 때 놓아준다. */
function useUploadPreviews() {
	const [previews, setPreviews] = useState<ReadonlyMap<string, string>>(new Map());
	const urls = useRef<string[]>([]);
	useEffect(
		() => () => {
			for (const url of urls.current) URL.revokeObjectURL(url);
		},
		[],
	);
	const addPreview = useCallback((id: string, file: File) => {
		if (!file.type.startsWith("image/")) return;
		const url = URL.createObjectURL(file);
		urls.current.push(url);
		setPreviews((was) => new Map(was).set(id, url));
	}, []);
	return { previews, addPreview };
}

/** 글 편집 화면에 미디어 조회와 업로드를 준다. 미디어 필드 · 본문 블록 · 피커가 함께 쓴다. */
export function MediaLibraryProvider({ children }: { children: ReactNode }) {
	const client = useAdminClient();
	const transport = useUploadTransport();
	const queryClient = useQueryClient();
	const canRead = useCanReadMedia();
	const list = useQuery({ ...mediaQueries.list(client, { limit: 200, offset: 0 }), enabled: canRead === true });
	const [known, setKnown] = useState<ReadonlyMap<string, MediaItem>>(new Map());
	const { previews, addPreview } = useUploadPreviews();

	const remember = useCallback((items: readonly MediaItem[]) => {
		setKnown((was) => new Map([...was, ...items.map((item) => [item.id, item] as const)]));
	}, []);
	const upload = useCallback<MediaLibrary["upload"]>(
		async (file, options) => {
			const item = await uploadMediaFile(client, file, {
				...options,
				transport,
				// 올리기를 그만둔 뒤에 등록이 끝나도 기억한다.
				onRegistered: (registered) => {
					remember([registered]);
					void queryClient.invalidateQueries({ queryKey: mediaQueries.all });
				},
			});
			// 기다린 경우에만 미리보기를 만든다. 그만둔 뒤에는 놓아줄 곳 없는 `blob:` 주소가 생기지 않는다.
			addPreview(item.id, file);
			return item;
		},
		[addPreview, client, queryClient, remember, transport],
	);
	const items = useMemo(
		() => new Map([...(list.data?.items ?? []).map((item) => [item.id, item] as const), ...known]),
		[known, list.data?.items],
	);
	const settled = !list.isPending;
	const unavailable = canRead === false;
	const library = useMemo(
		() => ({ items, previews, settled, unavailable, remember, upload }),
		[items, previews, remember, settled, unavailable, upload],
	);
	return <MediaLibraryContext value={library}>{children}</MediaLibraryContext>;
}

/** 글이 가리키는 미디어 하나의 지금 모습. */
export interface MediaRef {
	status: "none" | "loading" | "found" | "missing" | "error";
	item?: MediaItem;
	preview?: string;
}

/** `id`의 미디어를 찾는다. 목록에 없으면 `media.get`으로 확인하고, `NOT_FOUND`일 때만 `missing`이다. */
export function useMediaRef(id: unknown): MediaRef {
	const client = useAdminClient();
	const { items, previews, settled, unavailable } = useMediaLibrary();
	const mediaId = typeof id === "string" && id !== "" ? id : null;
	const listed = mediaId === null ? undefined : items.get(mediaId);
	const detail = useQuery({
		...mediaQueries.detail(client, mediaId ?? ""),
		enabled: mediaId !== null && settled && listed === undefined,
		retry: false,
	});
	if (mediaId === null) return { status: "none" };
	const item = listed ?? detail.data;
	if (item) return { status: "found", item, preview: previews.get(mediaId) };
	if (unavailable) return { status: "error" };
	if (!detail.error) return { status: "loading" };
	const gone = detail.error instanceof AdminClientError && detail.error.code === "NOT_FOUND";
	return { status: gone ? "missing" : "error" };
}

/** 목록에 있는 미디어와, 목록에 없어 하나씩 확인한 `ids`의 조회. */
function useMediaDetails(ids: readonly string[]) {
	const client = useAdminClient();
	const { items, settled, unavailable } = useMediaLibrary();
	const unlisted = [...new Set(ids)].filter((id) => !items.has(id));
	const details = useQueries({
		queries: unlisted.map((id) => ({ ...mediaQueries.detail(client, id), enabled: settled, retry: false })),
	});
	return { items, unavailable, unlisted: unlisted.map((id, index) => ({ id, detail: details[index] })) };
}

/** 미디어 파일의 이름, id로. 목록에 없으면 하나씩 확인하고, 확인하는 동안은 `불러오는 중`이다. 찾을 수 없는 id는 빠진다. */
export function useMediaNames(ids: readonly string[]): ReadonlyMap<string, string> {
	const m = useMessages();
	const { items, unavailable, unlisted } = useMediaDetails(ids);
	const names = new Map([...items.values()].map((item) => [item.id, item.filename]));
	for (const { id, detail } of unlisted) {
		const name = detail?.isPending && !unavailable ? m.list.loading : detail?.data?.filename;
		if (name !== undefined) names.set(id, name);
	}
	return names;
}

/** `ids`의 미디어를 차례대로. 목록에 없으면 하나씩 확인하고, 아직 모르거나 찾을 수 없는 id는 빠진다. */
export function useMediaItems(ids: readonly string[]): MediaItem[] {
	const { items, unlisted } = useMediaDetails(ids);
	const found = new Map(unlisted.map(({ id, detail }) => [id, detail?.data]));
	return ids.flatMap((id) => items.get(id) ?? found.get(id) ?? []);
}
