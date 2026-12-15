import type { Messages } from "../../../shared/i18n/ko.ts";
import type { MediaKind } from "./media-file.ts";

/** 종류 필터의 선택지. */
export const MEDIA_KIND_OPTIONS: readonly (MediaKind | "all")[] = ["all", "image", "video", "audio", "file"];

/** 종류 필터 선택지의 이름. */
export function mediaKindOptionLabel(m: Messages, value: MediaKind | "all"): string {
	if (value === "image") return m.media.kindImage;
	if (value === "video") return m.media.kindVideo;
	if (value === "audio") return m.media.kindAudio;
	if (value === "file") return m.media.kindFile;
	return m.media.kindAll;
}
