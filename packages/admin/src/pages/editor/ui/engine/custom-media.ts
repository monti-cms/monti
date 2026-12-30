import { isSafeUrl, type RenderMedia } from "@monti-cms/render";
import { useMediaItems } from "../../../../entities/media/ui/media-library.tsx";

const idsOf = (value: unknown): string[] =>
	(Array.isArray(value) ? value : [value]).filter((id): id is string => typeof id === "string" && id !== "");

/** `ids`의 미디어 중 주소가 안전한 것만 차례대로. */
export const useSafeMedia = (ids: readonly string[]): RenderMedia[] =>
	useMediaItems(ids).filter((item) => isSafeUrl(item.url));

/** 맞춤 블록의 `mediaId` · `mediaIds`가 가리키는 미디어. 블로그의 `<MontiDoc />`처럼 안전한 것만 넘긴다. */
export function useBlockMedia(attrs: Readonly<Record<string, unknown>>): {
	media?: RenderMedia;
	mediaList?: RenderMedia[];
} {
	const [media] = useSafeMedia(typeof attrs.mediaId === "string" ? idsOf(attrs.mediaId) : []);
	const list = useSafeMedia(Array.isArray(attrs.mediaIds) ? idsOf(attrs.mediaIds) : []);
	return { media, mediaList: Array.isArray(attrs.mediaIds) ? list : undefined };
}
