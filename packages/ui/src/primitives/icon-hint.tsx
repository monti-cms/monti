import type { LucideIcon } from "lucide-react";
import { Tooltip } from "../components/ui/tooltip.tsx";
import { focusRing } from "../lib/utils.ts";

export interface IconHintProps {
	icon: LucideIcon;
	/** 글자 대신 화면 낭독기가 읽는 이름. */
	label: string;
	/** 왜 붙었는지 알리는 말풍선. 가리키거나 키보드 초점이 닿으면 열린다. */
	hint: string;
}

/** 이름 옆에 글자 없이 붙는 상태 아이콘. 이름보다 앞서 보이지 않게 12px에 `ink-soft`보다 연한 `line-strong`으로 그린다. 눌리지 않고, 뜻은 말풍선이 알린다. */
export function IconHint({ icon: Glyph, label, hint }: IconHintProps) {
	return (
		<Tooltip label={hint} focusable>
			<span
				data-slot="icon-hint"
				role="img"
				aria-label={label}
				aria-description={hint}
				className={`inline-flex shrink-0 rounded-mark text-line-strong outline-none ${focusRing}`}
			>
				<Glyph data-slot="icon" className="size-3" strokeWidth={1.75} aria-hidden="true" />
			</span>
		</Tooltip>
	);
}
