"use client";

import type { EditorMarkCardProps } from "@monti-cms/admin";
import { FloatingBar, FloatingBarButton, FloatingBarSeparator, Icon } from "@monti-cms/ui";
import { ArrowRight, Code2, Link2, TriangleAlert, Unlink } from "lucide-react";
import type { z } from "zod";
import { languageName } from "../../code/highlight";
import { resolveCodeBlock } from "../../code/notation/resolve";
import type { ResolvedCodeRef } from "../../code/types";
import type { codeRef } from "../../marks";
import { codeBlockIn, isBrokenRef, reachOf, unlinkEdit } from "../model/code-refs";
import { canLinkCode } from "../model/editor-settings";
import { PLAIN_TEXT } from "./code/code-body";
import { pickCodeLine } from "./code/use-line-links";

export type CodeRefAttrs = z.input<typeof codeRef.attrs>;

const LINKED = "코드 연결";

/** 연결이 닿는 코드의 이름과 줄. */
function placeOf(doc: EditorMarkCardProps["body"]["doc"], { block, start, end }: ResolvedCodeRef): string {
	const target = codeBlockIn(doc, block);
	const { title, language } = target ? resolveCodeBlock(target) : {};
	const name = title || (language ? languageName(language) : PLAIN_TEXT);
	return `${name} · ${end - start > 1 ? `${start + 1}–${end}` : end}번째 줄`;
}

/** 커서가 코드 연결에 있을 때 뜨는 카드. 가리키는 줄로 가거나, 다시 잇거나, 푼다. */
export function CodeRefCard({ attrs, range, body, site, close }: EditorMarkCardProps<CodeRefAttrs>) {
	const spot = reachOf(body, attrs);
	const isBroken = isBrokenRef(body, attrs);
	const summary = spot ? placeOf(body.doc, spot) : isBroken ? "끊긴 코드 연결" : LINKED;
	return (
		<FloatingBar label={LINKED}>
			<span className="monti-block-ref-place" data-broken={isBroken || undefined}>
				<Icon icon={isBroken ? TriangleAlert : Code2} />
				<span title={summary}>{summary}</span>
			</span>
			<FloatingBarSeparator />
			{spot ? (
				<FloatingBarButton
					label="코드로 이동"
					onClick={() => body.revealBlock(spot.block, { start: spot.start, end: spot.end })}
				>
					<Icon icon={ArrowRight} />
				</FloatingBarButton>
			) : null}
			{canLinkCode(site) ? (
				<FloatingBarButton label="다시 연결" onClick={() => pickCodeLine({ body, range })}>
					<Icon icon={Link2} />
				</FloatingBarButton>
			) : null}
			<FloatingBarButton label="연결 해제" onClick={() => body.applyEdit(unlinkEdit(body, range)) && close()}>
				<Icon icon={Unlink} />
			</FloatingBarButton>
		</FloatingBar>
	);
}
