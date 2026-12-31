"use client";

import type { EditorBlockViewProps } from "@monti-cms/admin";
import { Button } from "@monti-cms/ui";
import { ChevronRight } from "lucide-react";
import { useId, useRef, useState } from "react";
import { Collapsible, type CollapsibleAttrs, NO_TITLE } from "../../react/ui/collapsible";
import { InlineText } from "./inline-text";
import { useRevealed } from "./use-revealed";

/** 본문에서 고치는 접는 글. 접힌 동안에도 커서가 안으로 들어가면 펼친다. */
export function CollapsibleEditor(props: EditorBlockViewProps<CollapsibleAttrs>) {
	const { attrs, children, readOnly, selected, childAt = null, setAttrs } = props;
	const [open, setOpen] = useState(Boolean(attrs.defaultOpen) || childAt !== null);
	const [before, setBefore] = useState(childAt);
	const bodyId = useId();
	const box = useRef<HTMLDivElement>(null);
	useRevealed(box, () => setOpen(true));
	if (before !== childAt) {
		setBefore(childAt);
		if (childAt !== null) setOpen(true);
	}
	if (readOnly) return <Collapsible {...props} />;
	return (
		<div ref={box} className="monti-block monti-block-collapsible" data-open={open || undefined}>
			<div className="monti-block-collapsible-head">
				<button
					type="button"
					className="monti-block-collapsible-toggle"
					aria-label={open ? "접기" : "펼치기"}
					aria-expanded={open}
					aria-controls={bodyId}
					onClick={() => setOpen(!open)}
				>
					<ChevronRight aria-hidden="true" className="monti-block-collapsible-icon" />
				</button>
				<InlineText
					value={attrs.title ?? ""}
					label="접는 글 제목"
					placeholder={NO_TITLE}
					onCommit={(title) => setAttrs({ title: title || undefined })}
				/>
				<div className="monti-block-tools" data-active={selected || childAt !== null || undefined}>
					<Button
						variant={attrs.defaultOpen ? "secondary" : "quiet"}
						size="xs"
						aria-pressed={Boolean(attrs.defaultOpen)}
						onClick={() => setAttrs({ defaultOpen: attrs.defaultOpen ? undefined : true })}
					>
						처음 펼침
					</Button>
				</div>
			</div>
			<div id={bodyId} className="monti-block-collapsible-body" hidden={!open}>
				{children}
			</div>
		</div>
	);
}
