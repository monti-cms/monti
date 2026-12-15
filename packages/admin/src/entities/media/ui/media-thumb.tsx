import { Icon } from "@monti-cms/ui";
import { File as FileIcon, Film, Music } from "lucide-react";
import type { MediaItem } from "../../../data/types.ts";

function fileIconOf(mimeType: string) {
	if (mimeType.startsWith("video/")) return Film;
	if (mimeType.startsWith("audio/")) return Music;
	return FileIcon;
}

/** 타일에 들어가는 미디어 한 장: 이미지는 채워 보이고 나머지는 종류 아이콘이다. `preview`는 방금 올린 파일의 미리보기 주소다. */
export function MediaThumb({ item, preview }: { item: MediaItem; preview?: string }) {
	if (item.mime_type.startsWith("image/")) {
		return (
			<img src={preview ?? item.url} alt="" loading="lazy" draggable={false} className="h-full w-full object-cover" />
		);
	}
	return (
		<span className="text-ink-soft">
			<Icon icon={fileIconOf(item.mime_type)} size="lg" />
		</span>
	);
}
