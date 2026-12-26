import { Button, CompareRow, Dialog } from "@monti-cms/ui";
import type { ReactNode } from "react";
import type { Collection } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { withOccurrenceKeys } from "../../../shared/lib/occurrence-keys.ts";
import type { ConflictDiff } from "../model/editor-model.ts";

export interface ConflictDialogProps {
	open: boolean;
	diff: ConflictDiff | null;
	collection: Collection | undefined;
	pending: boolean;
	onLoadLatest: () => void;
	onKeepMine: () => void;
	onOpenChange: (open: boolean) => void;
}

function formatDiffValue(value: unknown): string {
	if (value === undefined || value === null || value === "") return "—";
	if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return String(value);
	return JSON.stringify(value);
}

/** 본문 비교 칸의 줄들. 비었으면 `—`. */
function ConflictBodyLines({ lines }: { lines: readonly string[] }) {
	if (lines.length === 0) return "—";
	return withOccurrenceKeys(lines).map(({ key, line }) => (
		<p key={key} className="m-0">
			{line}
		</p>
	));
}

/** 글·템플릿 동시 수정 비교 대화창의 공통 틀. */
export function ConflictDialogShell({
	open,
	pending,
	hasDiff,
	bodyDiff,
	onLoadLatest,
	onKeepMine,
	onOpenChange,
	children,
}: {
	open: boolean;
	pending: boolean;
	hasDiff: boolean;
	bodyDiff?: { mine: readonly string[]; latest: readonly string[] };
	onLoadLatest: () => void;
	onKeepMine: () => void;
	onOpenChange: (open: boolean) => void;
	children: ReactNode;
}) {
	const m = useMessages();
	return (
		<Dialog
			open={open}
			onOpenChange={onOpenChange}
			title={m.editor.conflict.title}
			actions={
				<>
					<Button variant="quiet" size="md" disabled={pending} onClick={onLoadLatest}>
						{m.editor.conflict.loadLatest}
					</Button>
					<Button variant="primary" size="md" disabled={pending} onClick={onKeepMine}>
						{m.editor.conflict.keepMine}
					</Button>
				</>
			}
		>
			{hasDiff ? (
				<div className="flex max-h-96 flex-col gap-3 overflow-y-auto">
					<div className="grid grid-cols-2 gap-3 text-type-label">
						<div className="font-semibold text-ink">{m.editor.conflict.mine}</div>
						<div className="font-semibold text-ink">{m.editor.conflict.latest}</div>
					</div>
					{children}
					{bodyDiff ? (
						<CompareRow
							label={m.editor.body}
							mine={<ConflictBodyLines lines={bodyDiff.mine} />}
							latest={<ConflictBodyLines lines={bodyDiff.latest} />}
						/>
					) : null}
				</div>
			) : null}
		</Dialog>
	);
}

/** 동시 수정(`CONFLICT`) 시 내 수정본과 서버 최신본을 나란히 비교하고 해결 방향을 고른다. */
export function ConflictDialog({
	open,
	diff,
	collection,
	pending,
	onLoadLatest,
	onKeepMine,
	onOpenChange,
}: ConflictDialogProps) {
	const m = useMessages();
	return (
		<ConflictDialogShell
			open={open}
			pending={pending}
			hasDiff={diff !== null}
			bodyDiff={diff?.bodyChanged ? { mine: diff.mineBodyLines, latest: diff.latestBodyLines } : undefined}
			onLoadLatest={onLoadLatest}
			onKeepMine={onKeepMine}
			onOpenChange={onOpenChange}
		>
			{diff?.slugChanged ? (
				<CompareRow
					label={m.editor.panel.slug}
					mono
					mine={formatDiffValue(diff.mineSlug)}
					latest={formatDiffValue(diff.latestSlug)}
				/>
			) : null}
			{diff?.fields.map((item) => (
				<CompareRow
					key={item.key}
					label={collection?.fields[item.key]?.label ?? item.key}
					mine={formatDiffValue(item.mine)}
					latest={formatDiffValue(item.latest)}
				/>
			))}
		</ConflictDialogShell>
	);
}
