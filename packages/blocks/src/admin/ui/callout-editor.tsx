"use client";

import type { EditorBlockViewProps } from "@monti-cms/admin";
import { Callout, type CalloutAttrs, CalloutBox, TONE_ICONS, toneOf } from "../../react/ui/callout";
import { CALLOUT_TONES, type CalloutTone } from "../../values";
import { InlineText } from "./inline-text";
import { ToolButton } from "./tool-button";

const TONE_LABELS: Readonly<Record<CalloutTone, string>> = {
	note: "노트",
	tip: "팁",
	info: "정보",
	warning: "경고",
	danger: "위험",
};

/** 본문에서 고치는 콜아웃. */
export function CalloutEditor(props: EditorBlockViewProps<CalloutAttrs>) {
	const { attrs, children, readOnly, selected, childAt = null, setAttrs } = props;
	if (readOnly) return <Callout {...props} />;
	const tone = toneOf(attrs.tone);
	const head = (
		<div className="monti-block-callout-head">
			<div className="monti-block-callout-title">
				<InlineText
					value={attrs.title ?? ""}
					label="콜아웃 제목"
					placeholder="제목"
					onCommit={(title) => setAttrs({ title: title || undefined })}
				/>
			</div>
			<fieldset
				className="monti-block-tools"
				aria-label="콜아웃 종류"
				data-active={selected || childAt !== null || undefined}
			>
				{CALLOUT_TONES.map((each) => (
					<ToolButton
						key={each}
						icon={TONE_ICONS[each]}
						label={TONE_LABELS[each]}
						pressed={each === tone}
						onClick={() => setAttrs({ tone: each })}
					/>
				))}
			</fieldset>
		</div>
	);
	return (
		<CalloutBox tone={tone} head={head}>
			<div className="monti-block-callout-body">{children}</div>
		</CalloutBox>
	);
}
