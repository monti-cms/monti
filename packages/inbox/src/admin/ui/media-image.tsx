import { Icon } from "@monti-cms/ui";
import { Image } from "lucide-react";
import { useInboxUi } from "./inbox-context.tsx";
import { useMediaFile } from "./queries.ts";

/** 미디어 그림 하나. 크기를 미리 알려 불러오는 동안 카드가 움직이지 않는다. */
export function MediaImage({ id, cover = false }: { id: string; cover?: boolean }) {
	const { api } = useInboxUi();
	const file = useMediaFile(api, id);
	// 아직 읽는 중이거나 지워진 파일이어도 그림뿐인 카드가 높이를 잃어 사라지지 않게 자리를 지킨다.
	if (!file) {
		return (
			<span className={cover ? "contents" : "grid h-36 w-full place-items-center"}>
				<Icon icon={Image} size={cover ? "sm" : "md"} />
			</span>
		);
	}
	return (
		<img
			src={file.url}
			alt=""
			loading="lazy"
			width={file.width ?? undefined}
			height={file.height ?? undefined}
			draggable={false}
			className={cover ? "size-full object-cover" : "block h-auto w-full"}
		/>
	);
}
