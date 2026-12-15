import { Button, Icon, Menu, MenuItem } from "@monti-cms/ui";
import { Check, ChevronDown } from "lucide-react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { MediaKind } from "../model/media-file.ts";
import { MEDIA_KIND_OPTIONS, mediaKindOptionLabel } from "../model/media-kind.ts";

export interface MediaKindMenuProps {
	kind: MediaKind | "all";
	size?: "sm" | "md";
	onSelectKind: (kind: MediaKind | "all") => void;
}

/** 격자 보기의 `종류` 필터 메뉴. */
export function MediaKindMenu({ kind, size = "md", onSelectKind }: MediaKindMenuProps) {
	const m = useMessages();
	return (
		<Menu
			align="end"
			trigger={
				<Button variant="secondary" size={size} aria-label={m.media.kindFilter}>
					<span>{kind === "all" ? m.media.kindFilter : mediaKindOptionLabel(m, kind)}</span>
					<Icon icon={ChevronDown} size="sm" soft />
				</Button>
			}
		>
			{MEDIA_KIND_OPTIONS.map((option) => (
				<MenuItem key={option} onClick={() => onSelectKind(option)}>
					<span className="flex-1">{mediaKindOptionLabel(m, option)}</span>
					<span className="inline-flex w-4 shrink-0 justify-end">
						{option === kind ? <Icon icon={Check} size="sm" /> : null}
					</span>
				</MenuItem>
			))}
		</Menu>
	);
}
