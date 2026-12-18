import { Button, Icon } from "@monti-cms/ui";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useRef } from "react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { FolderCollapseToggleState } from "./use-folder-collapse.ts";

/** 접힌 폴더를 펼치고 접는 버튼. 접으면 버튼을 화면 안으로 데려와 읽던 자리를 잃지 않게 한다. */
export function FolderCollapseButton({ toggle }: { toggle: FolderCollapseToggleState }) {
	const m = useMessages();
	const ref = useRef<HTMLButtonElement>(null);
	return (
		<Button
			ref={ref}
			variant="quiet"
			size="sm"
			aria-expanded={toggle.expanded}
			onClick={() => {
				const collapsing = toggle.expanded;
				toggle.onToggle();
				if (collapsing) requestAnimationFrame(() => ref.current?.scrollIntoView({ block: "nearest" }));
			}}
		>
			<Icon icon={toggle.expanded ? ChevronUp : ChevronDown} size="sm" />
			{toggle.expanded ? m.list.collapseFolders : m.list.showAllFolders(toggle.total)}
		</Button>
	);
}
