import type { BlockRenderProps } from "@monti-cms/render";
import { AlertCircle, AlertOctagon, AlertTriangle, Info, Lightbulb, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import type { z } from "zod";
import type { callout } from "../../blocks";
import { CALLOUT_TONES, type CalloutTone } from "../../values";

export type CalloutAttrs = z.input<typeof callout.attrs>;

export const TONE_ICONS: Readonly<Record<CalloutTone, LucideIcon>> = {
	note: AlertCircle,
	tip: Lightbulb,
	info: Info,
	warning: AlertTriangle,
	danger: AlertOctagon,
};

/** 허용한 종류. 그 밖의 값은 `note`다. */
export const toneOf = (tone: unknown): CalloutTone => CALLOUT_TONES.find((each) => each === tone) ?? "note";

/** 콜아웃의 상자. `head`가 있으면 아이콘과 나란히 서고 본문은 그 아래, 없으면 본문이 아이콘과 나란히 선다. */
export function CalloutBox({ tone, head, children }: { tone: CalloutTone; head?: ReactNode; children?: ReactNode }) {
	const ToneIcon = TONE_ICONS[tone];
	return (
		<div role="note" data-tone={tone} className="monti-block monti-block-callout">
			<ToneIcon aria-hidden="true" className="monti-block-callout-icon" />
			<div className="monti-block-callout-main">
				{head}
				{children}
			</div>
		</div>
	);
}

/** 노트, 팁, 정보, 경고, 위험을 담는 상자. */
export function Callout({ attrs, block, children }: BlockRenderProps<CalloutAttrs>) {
	return (
		<CalloutBox
			tone={toneOf(attrs.tone)}
			head={attrs.title ? <div className="monti-block-callout-title">{attrs.title}</div> : null}
		>
			{block.children?.length ? <div className="monti-block-callout-body">{children}</div> : null}
		</CalloutBox>
	);
}
