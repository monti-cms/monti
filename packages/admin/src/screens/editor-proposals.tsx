import { SuggestedText, SuggestionCard, SuggestionDiff, SuggestionMessage, ThinkingIndicator } from "@monti-cms/ui";
import { type ReactNode, type RefObject, useRef } from "react";
import { useAiDock } from "../entities/ai/api/ai-dock.tsx";
import type { Proposal, ProposalNote } from "../entities/ai/model/types.ts";
import { useMessages } from "../shared/i18n/i18n.tsx";

// 편집 화면의 AI 제안: 문단 글 사이에 선 제안 표시와, 표시를 누르면 문단 아래에 뜨는 제안 카드.

/** 제안을 받으면 문단 글이 어떻게 바뀌는지. */
export function acceptedText(text: string, proposal: Proposal): string {
	const at = text.indexOf(proposal.at);
	if (at < 0) return text;
	const keep = proposal.mode === "insert" ? proposal.at : "";
	return `${text.slice(0, at)}${proposal.after}${keep}${text.slice(at + proposal.at.length)}`;
}

/** 문단 글을 제안 자리에서 잘라, 글 조각과 제안 표시를 차례로 세운다. */
export function ProposalText({
	text,
	proposals,
	focused,
	onOpen,
}: {
	text: string;
	proposals: readonly Proposal[];
	focused: string | undefined;
	onOpen: (id: string) => void;
}) {
	const placed = proposals
		.map((proposal) => ({ proposal, at: text.indexOf(proposal.at) }))
		.filter((item) => item.at >= 0)
		.sort((a, b) => a.at - b.at);
	const parts: ReactNode[] = [];
	let cursor = 0;
	for (const { proposal, at } of placed) {
		if (at < cursor) continue;
		parts.push(text.slice(cursor, at));
		const common = {
			number: proposal.number,
			active: focused === proposal.id,
			onOpen: () => onOpen(proposal.id),
		};
		if (proposal.mode === "replace") {
			parts.push(<SuggestedText key={proposal.id} {...common} before={proposal.at} text={proposal.after} />);
			cursor = at + proposal.at.length;
		} else if (proposal.mode === "rewrite") {
			parts.push(<SuggestedText key={proposal.id} {...common} text={proposal.at} />);
			cursor = at + proposal.at.length;
		} else {
			parts.push(<SuggestedText key={proposal.id} {...common} />);
			cursor = at;
		}
	}
	parts.push(text.slice(cursor));
	return <>{parts}</>;
}

/** 이 말을 한 때(`방금` · `3분 전`). */
function useAgo() {
	const m = useMessages();
	return (at: number) => m.editor.ago(Date.now() - at);
}

function Note({ note, proposal, first }: { note: ProposalNote; proposal: Proposal; first: boolean }) {
	const m = useMessages();
	const ago = useAgo();
	if (note.from === "me") {
		return (
			<SuggestionMessage from="me" time={ago(note.at)}>
				<p className="m-0">{note.text}</p>
			</SuggestionMessage>
		);
	}
	const before = proposal.mode === "insert" ? undefined : proposal.at;
	return (
		<SuggestionMessage from="monti" time={ago(note.at)}>
			{first ? (
				<>
					<SuggestionDiff before={before} after={note.after} afterLabel={m.editor.card.insert} />
					<p className="m-0">{note.text}</p>
				</>
			) : (
				<>
					<p className="m-0">{note.text}</p>
					{note.after ? <SuggestionDiff after={note.after} afterLabel={m.editor.card.changed} /> : null}
				</>
			)}
		</SuggestionMessage>
	);
}

/**
 * 지금 보는 제안의 카드. 카드는 제안이 걸린 문단 아래에 뜨고, 머리 줄에서 아직 정하지 않은 제안 사이를 오간다.
 * 받거나 버리면 다음 제안으로 넘어가고, 남은 제안이 없으면 닫힌다.
 */
export function ProposalCard({
	pending,
	anchors,
	onAccept,
}: {
	/** 이 글에서 아직 정하지 않은 제안(번호 차례). */
	pending: readonly Proposal[];
	/** 문단 id마다 그 문단 요소. */
	anchors: ReadonlyMap<string, RefObject<HTMLElement | null>>;
	onAccept: (proposal: Proposal) => void;
}) {
	const ai = useAiDock();
	const m = useMessages();
	const empty = useRef<HTMLElement | null>(null);
	const index = pending.findIndex((proposal) => proposal.id === ai.focused);
	const proposal = pending[index];
	const move = (step: number) => {
		if (pending.length === 0) return;
		const next = pending[(index + step + pending.length) % pending.length];
		ai.focus(next?.id);
	};
	/** 정한 뒤에는 다음 제안(없으면 닫기). */
	const after = () => {
		const rest = pending.filter((item) => item.id !== proposal?.id);
		ai.focus(rest[index % Math.max(rest.length, 1)]?.id);
	};
	return (
		<SuggestionCard
			open={proposal !== undefined}
			onOpenChange={(open) => {
				if (!open) ai.focus(undefined);
			}}
			anchor={(proposal && anchors.get(proposal.blockId)) ?? empty}
			index={index + 1}
			total={pending.length}
			onPrevious={() => move(-1)}
			onNext={() => move(1)}
			number={proposal?.number ?? 0}
			label={proposal?.label ?? ""}
			busy={proposal?.thinking}
			onReject={() => {
				if (proposal === undefined) return;
				ai.settle(proposal.id, "rejected");
				after();
			}}
			onAccept={() => {
				if (proposal === undefined) return;
				onAccept(proposal);
				ai.settle(proposal.id, "accepted");
				after();
			}}
			onFollowUp={(text) => {
				if (proposal !== undefined) ai.followUp(proposal.id, text);
			}}
		>
			{proposal?.notes.map((note, at) => (
				<Note key={`${note.at}-${note.from}-${note.text}`} note={note} proposal={proposal} first={at === 0} />
			))}
			{proposal?.thinking ? (
				<SuggestionMessage from="monti">
					<ThinkingIndicator label={m.ai.thinking} />
				</SuggestionMessage>
			) : null}
		</SuggestionCard>
	);
}
