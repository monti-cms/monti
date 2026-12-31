"use client";

import type { EditorBodySession, EditorCodeBlockProps, EditorMarkActionContext } from "@monti-cms/admin";
import { useRef } from "react";
import type { CodeBlockSettings } from "../../../code/types";
import { type CodeDraft, sourceLines } from "../../model/code-draft";
import type { CodeLines } from "../../model/code-lines";
import { CODE_REF, linkEdit } from "../../model/code-refs";

/** 본문이 코드 줄을 고르기를 기다린다는 약속. */
const CODE_LINE = "code-line";

/** 글 `range`를 이을 코드 줄을 고르기 시작한다. */
export const pickCodeLine = ({ body, range }: Pick<EditorMarkActionContext, "body" | "range">): void =>
	body.startMode({ kind: "pick-target", token: CODE_LINE, range, label: "연결할 코드 줄을 선택하세요" });

type Mode = EditorBodySession["mode"];

const lineMode = (mode: Mode) => (mode?.kind === "pick-target" && mode.token === CODE_LINE ? mode : null);

interface LineLinksInput {
	host: EditorCodeBlockProps;
	draft: CodeDraft;
	settings: CodeBlockSettings;
}

/** 이 코드의 줄과 본문 글자를 잇는다. 어느 쪽을 먼저 고르든 한 번의 변경으로 적는다. */
export function useLineLinks({ host, draft, settings }: LineLinksInput) {
	const { body, block, allowedCodeMarks, allowedProseMarks } = host;
	const canLink = settings.tools.links && allowedProseMarks.includes(CODE_REF);
	const waiting = canLink ? lineMode(body.mode) : null;
	const now = useRef<Mode>(null);
	now.current = body.mode;
	const link = (range: { from: number; to: number }, lines: CodeLines) =>
		body.applyEdit(
			linkEdit(body, range, { block: block.id, draft, lines: sourceLines(draft, lines), allowedCodeMarks }),
		);
	return {
		/** 본문이 줄을 고르기를 기다리는 중이다. */
		isWaiting: waiting !== null,
		/** 고른 줄을 기다리던 글에 잇는다. 고르는 사이에 그만두었으면 잇지 않는다. */
		take: (lines: CodeLines) => waiting !== null && now.current === waiting && link(waiting.range, lines),
		/** 고른 줄에 이을 본문 글자를 고르기 시작한다. 이을 수 없으면 없다. */
		askProse: canLink
			? (lines: CodeLines) =>
					body.startMode({
						kind: "pick-prose",
						label: "연결할 본문 글자를 선택하세요",
						actionLabel: "연결",
						onPick: (range) => void link(range, lines),
					})
			: undefined,
	};
}
