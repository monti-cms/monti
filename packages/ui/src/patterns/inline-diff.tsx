import { Check, TriangleAlert, X } from "lucide-react";
import { useId } from "react";
import { AiMark, AiText, Button, Icon } from "../foundation.ts";

// 편집기 여백의 AI 제안(docs/refactor/admin.md 2장): 지금 열린 글을 고치려는 entries_update 승인 요청을 본문 옆에 투영해
// 바로 비교하고 적용 · 거절한다. 그사이 편집자가 직접 저장해 제안이 낡았으면 충돌 띠가 선다(확인 방식은 어드민·AI 연결 설계가 정한다).

export type InlineDiffStatus = "pending" | "applied" | "rejected";

export interface InlineDiffProps {
	/** 바뀌는 칸의 이름(`요약` · `본문 2번째 문단`). */
	label: string;
	before: string;
	after: string;
	/** 있으면 머리 아래에 충돌 띠가 선다(`그사이 이 칸을 직접 고쳤어요`). */
	conflictMessage?: string;
	/** 답하기 전에는 `pending`(버튼이 선다), 답한 뒤에는 `applied` · `rejected`(답이 글로 선다). */
	status?: InlineDiffStatus;
	onApply?: () => void;
	onReject?: () => void;
}

type DiffLine = { kind: "same" | "removed" | "added"; text: string };

/** 줄 단위 차이: 가장 긴 공통 줄 묶음(LCS)을 남기고, 앞 글에만 있는 줄은 뺀 줄, 뒤 글에만 있는 줄은 더한 줄로 본다. */
function diffLines(before: string, after: string): DiffLine[] {
	const a = before.split("\n");
	const b = after.split("\n");
	const table = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
	for (let i = a.length - 1; i >= 0; i--) {
		for (let j = b.length - 1; j >= 0; j--) {
			const row = table[i] as number[];
			row[j] =
				a[i] === b[j]
					? ((table[i + 1] as number[])[j + 1] as number) + 1
					: Math.max((table[i + 1] as number[])[j] as number, row[j + 1] as number);
		}
	}
	const lines: DiffLine[] = [];
	let i = 0;
	let j = 0;
	while (i < a.length && j < b.length) {
		if (a[i] === b[j]) {
			lines.push({ kind: "same", text: a[i] as string });
			i++;
			j++;
		} else if (((table[i + 1] as number[])[j] as number) >= ((table[i] as number[])[j + 1] as number)) {
			lines.push({ kind: "removed", text: a[i] as string });
			i++;
		} else {
			lines.push({ kind: "added", text: b[j] as string });
			j++;
		}
	}
	for (; i < a.length; i++) lines.push({ kind: "removed", text: a[i] as string });
	for (; j < b.length; j++) lines.push({ kind: "added", text: b[j] as string });
	return lines;
}

const LINE = {
	same: "text-label",
	removed: "bg-error/10 text-error before:content-['−']",
	added: "bg-status-published-bg text-status-published before:content-['+']",
} as const;

const ANSWERED = {
	applied: { icon: Check, text: "적용함" },
	rejected: { icon: X, text: "거절함" },
} as const;

/**
 * AI 제안 카드. `AI 제안` 머리와 칸 이름, 줄마다 뺀 줄(붉은 바탕 · `−`)과 더한 줄(초록 바탕 · `+`), 그리고 `적용` · `거절` 버튼이 선다.
 * 색만으로 알리지 않도록 줄 앞에 `−` · `+`를 두고, 화면 읽기 프로그램에는 <del> · <ins>로 읽힌다.
 */
export function InlineDiff({
	label,
	before,
	after,
	conflictMessage,
	status = "pending",
	onApply,
	onReject,
}: InlineDiffProps) {
	const titleId = useId();
	const lines = diffLines(before, after);
	return (
		<section
			data-slot="inline-diff"
			data-status={status}
			aria-labelledby={titleId}
			className="flex w-full min-w-0 flex-col gap-2.5 rounded-xl border border-border bg-surface-1 p-3 font-sans text-ink text-type-control shadow-1"
		>
			<header id={titleId} className="flex min-w-0 items-center gap-1.5">
				<AiMark />
				<span className="font-semibold">
					<AiText>AI 제안</AiText>
				</span>
				<span aria-hidden="true" className="text-muted">
					·
				</span>
				<span className="min-w-0 truncate text-label">{label}</span>
			</header>
			{conflictMessage ? (
				<p
					data-slot="inline-diff-conflict"
					role="alert"
					className="m-0 flex items-start gap-1.5 rounded-md bg-status-changed-bg px-2.5 py-1.5 text-status-changed text-type-caption"
				>
					<span className="flex pt-px">
						<Icon icon={TriangleAlert} size="sm" />
					</span>
					{conflictMessage}
				</p>
			) : null}
			<div data-slot="inline-diff-lines" className="flex min-w-0 flex-col overflow-hidden rounded-md leading-relaxed">
				{(() => {
					const seen = new Map<string, number>();
					return lines.map((line) => {
						const Tag = line.kind === "removed" ? "del" : line.kind === "added" ? "ins" : "span";
						const base = `${line.kind}:${line.text}`;
						const count = (seen.get(base) ?? 0) + 1;
						seen.set(base, count);
						return (
							<Tag
								key={`${base}\0${count}`}
								data-kind={line.kind}
								className={`wrap-break-word relative block min-h-lh whitespace-pre-wrap ps-6 pe-2 no-underline before:absolute before:start-2 before:select-none ${LINE[line.kind]}`}
							>
								{line.text === "" ? "\n" : line.text}
							</Tag>
						);
					});
				})()}
			</div>
			{status === "pending" ? (
				<div data-slot="inline-diff-actions" className="flex items-center justify-end gap-2">
					<Button variant="quiet" size="sm" onClick={onReject}>
						거절
					</Button>
					<Button variant="primary" size="sm" onClick={onApply}>
						적용
					</Button>
				</div>
			) : (
				<p
					data-slot="inline-diff-actions"
					className="m-0 flex items-center justify-end gap-1 text-label text-type-caption"
				>
					<Icon icon={ANSWERED[status].icon} size="sm" />
					{ANSWERED[status].text}
				</p>
			)}
		</section>
	);
}
