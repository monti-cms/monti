import { representativeTextFieldKey } from "@monti-cms/admin";
import { DetailItem, DetailList, ToolApprovalCard, type ToolApprovalStatus } from "@monti-cms/ui";
import { getToolName } from "ai";
import { type ApprovalRow, approvalDetails, MAX_ROWS } from "../model/approval-details.ts";
import type { ToolPart } from "../model/approvals.ts";
import { describeToolCall } from "../model/tools.ts";
import { useAi, useChatState } from "./ai-context.tsx";
import { useApprovalNames } from "./approval-names.ts";

/** 이름을 찾아 볼 대상의 최대 수. 그보다 많으면 `외 N개`로 센다. */
const MAX_NAMES = 2;

/** 도구의 상태를 상자의 상태로. 답을 보내는 동안에는 결과가 올 때까지 `pending`에 머문다. */
function statusOf(part: ToolPart, sending: boolean): ToolApprovalStatus {
	if (part.state === "approval-requested" || (part.state === "approval-responded" && sending)) return "pending";
	return part.approval?.approved === false || part.state === "output-denied" ? "rejected" : "approved";
}

/** 도구 입력에서 고른 대상과 줄들. ID는 이름으로, 필드 키는 스키마의 이름으로 바꾼다. */
function useApproval(part: ToolPart) {
	const { api, m } = useAi();
	const tool = getToolName(part);
	const details = approvalDetails(tool, part.input, api.language);
	const folderId = details.rows.find((row) => row.folderId !== undefined)?.folderId;
	const names = useApprovalNames(tool.split("_")[0], details.ids.slice(0, MAX_NAMES), folderId);
	const first = names.found.at(0);
	const schema = names.collections[details.collection ?? first?.collection ?? ""];
	// 새 글은 아직 ID가 없어, 입력에 든 대표 제목을 대상으로 보인다.
	const titleKey = tool === "entries_create" ? representativeTextFieldKey(schema?.fields) : undefined;
	const rows = details.rows.flatMap((row): (ApprovalRow & { text: string })[] => {
		if (row.key === titleKey) return [];
		const label = row.label ?? schema?.fields[row.key]?.label ?? row.key;
		return [{ ...row, label, text: row.value ?? names.folder ?? m.approval.otherFolder }];
	});
	const found =
		first !== undefined && details.ids.length > MAX_NAMES
			? m.approval.moreTargets(first.name, details.ids.length - 1)
			: names.found.map((item) => item.name).join(tool === "entries_replaceReferences" ? " → " : ", ");
	const created = details.rows.find((row) => row.key === titleKey)?.value;
	return {
		words: describeToolCall(tool, api.language),
		target: details.target ?? created ?? (found || undefined),
		href: details.ids.length === 1 ? first?.href : undefined,
		rows,
	};
}

/** 쓰기 도구 하나의 승인 상자. 무엇을 할지 묻고, 대상 이름과 바뀌는 값만 보인다. 답한 뒤에는 물음 대신 한 일의 이름이 선다. */
export function ApprovalCard({ part }: { part: ToolPart }) {
	const { store, api, m } = useAi();
	const { run, decisions, activeId, deletingId } = useChatState(store);
	const { words, target, href, rows } = useApproval(part);
	const id = part.approval?.id ?? "";
	const decided = decisions[id];
	const status = statusOf(part, run !== null && decided !== undefined);
	const waiting = status === "pending" && run === null && decided !== undefined;
	const answer = (approved: boolean) => void store.decide(id, approved, api.invalidate);
	return (
		<ToolApprovalCard
			title={status === "pending" ? words.question : words.title}
			target={target}
			aside={waiting ? m.waitingOthers : undefined}
			status={status}
			choice={decided === undefined ? undefined : decided ? "approved" : "rejected"}
			disabled={run !== null || (activeId !== null && activeId === deletingId)}
			danger={words.danger}
			onOpen={
				href === undefined
					? undefined
					: () => {
							window.location.hash = href;
						}
			}
			openLabel={m.approval.open}
			approveLabel={m.approve}
			rejectLabel={m.reject}
			approvedLabel={m.approved}
			rejectedLabel={m.rejected}
			onApprove={() => answer(true)}
			onReject={() => answer(false)}
		>
			{rows.length === 0 ? undefined : (
				<>
					<DetailList>
						{rows.slice(0, MAX_ROWS).map((row) => (
							<DetailItem key={row.key} label={row.label}>
								{row.text}
							</DetailItem>
						))}
					</DetailList>
					{rows.length > MAX_ROWS ? (
						<p className="m-0 text-ink-soft text-type-caption">{m.approval.more(rows.length - MAX_ROWS)}</p>
					) : null}
				</>
			)}
		</ToolApprovalCard>
	);
}
