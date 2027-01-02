"use client";

import type { MarkRenderProps } from "@monti-cms/render";
import { createContext, type ReactNode, useContext, useId, useState } from "react";
import type { z } from "zod";
import type { Mark } from "../../code/types";
import type { codeFold } from "../../marks";
import { type LabelProps, labelOf } from "../labels";
import type { CodePiece } from "../model/code-view";
import { type CodeLeaves, drawPieces } from "./code-pieces";
import { usePopover } from "./use-popover";
import { useTip } from "./use-tip";

/** 접어 둔 글자. `…`을 누르면 그 자리에서 펼친다. */
function FoldedText({ open, children, labels }: { open: boolean; children: ReactNode } & LabelProps) {
	const [isOpen, setOpen] = useState(open);
	const label = labelOf(labels, isOpen ? "collapseFold" : "expandFold");
	return (
		<span className="monti-block-code-fold">
			{isOpen ? children : null}
			<button
				key="toggle"
				type="button"
				className="monti-block-code-fold-button"
				data-token={isOpen ? undefined : ""}
				aria-expanded={isOpen}
				aria-label={label}
				title={label}
				onClick={() => setOpen(!isOpen)}
			>
				{isOpen ? "‹" : "…"}
			</button>
		</span>
	);
}

/** 글에 붙은 `codeFold` 마크. */
export const CodeFoldMark = ({
	attrs,
	children,
	labels,
}: MarkRenderProps<z.input<typeof codeFold.attrs>> & LabelProps) => (
	<FoldedText open={attrs.open === true} labels={labels}>
		{children}
	</FoldedText>
);

/** 코드 안에서 접어 둔 글자. */
export const CodeFold = ({ open, pieces, labels }: { open: boolean; pieces: CodePiece[] } & LabelProps) => (
	<FoldedText open={open} labels={labels}>
		{drawPieces(pieces, CODE_LEAVES, labels)}
	</FoldedText>
);

/** 코드 안에서 설명이 붙은 글자. 코드 상자가 넘친 것을 자르므로 말풍선은 모든 것 위에 띄운다. */
export function CodeTip({
	note,
	number,
	pieces,
	labels,
}: { note: string; number: number; pieces: CodePiece[] } & LabelProps) {
	const id = useId();
	const { root, open, tabIndex, handlers } = useTip();
	const bubble = usePopover<HTMLSpanElement>(open, root);
	return (
		<span ref={root} {...handlers}>
			<span className="monti-block-code-tip" data-number={number} tabIndex={tabIndex} aria-describedby={id}>
				{drawPieces(pieces, CODE_LEAVES, labels)}
			</span>
			<span ref={bubble} role="tooltip" id={id} popover="manual" className="monti-block-code-bubble">
				{note}
			</span>
		</span>
	);
}

/** 사이트의 마크를 감싸 그리는 함수. 관리자 화면의 발행본만 준다. */
export const SiteMarkContext = createContext<((mark: Mark, children: ReactNode) => ReactNode) | undefined>(undefined);

/** 코드 안에서 사이트가 더한 마크가 걸린 글자. */
const CodeSite = ({ mark, children }: { mark: Mark; children: ReactNode }) =>
	useContext(SiteMarkContext)?.(mark, children) ?? children;

export const CODE_LEAVES: CodeLeaves = { Fold: CodeFold, Tip: CodeTip, Site: CodeSite };
