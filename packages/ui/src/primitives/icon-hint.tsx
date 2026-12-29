import type { LucideIcon } from "lucide-react";
import { Tooltip } from "../components/ui/tooltip.tsx";
import { focusRing } from "../lib/utils.ts";
import { Icon } from "./icon.tsx";

export interface IconHintProps {
	icon: LucideIcon;
	/** 글자 대신 화면 낭독기가 읽는 이름. */
	label: string;
	/** 왜 붙었는지 알리는 말풍선. 가리키거나 키보드 초점이 닿으면 열린다. */
	hint: string;
}

/** 이름 옆에 글자 없이 붙는 흐린 상태 아이콘(14px). 눌리지 않고, 뜻은 말풍선이 알린다. */
export function IconHint({ icon, label, hint }: IconHintProps) {
	return (
		<Tooltip label={hint} focusable>
			<span
				data-slot="icon-hint"
				role="img"
				aria-label={label}
				aria-description={hint}
				className={`inline-flex shrink-0 rounded-mark text-ink-soft outline-none ${focusRing}`}
			>
				<Icon icon={icon} size="sm" />
			</span>
		</Tooltip>
	);
}
