import { Button, Dialog } from "@monti-cms/ui";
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
			{diff ? (
				<div className="flex max-h-96 flex-col gap-3 overflow-y-auto">
					<div className="grid grid-cols-2 gap-3 text-type-label">
						<div className="font-semibold text-ink">{m.editor.conflict.mine}</div>
						<div className="font-semibold text-ink">{m.editor.conflict.latest}</div>
					</div>
					{diff.slugChanged ? (
						<div className="flex flex-col gap-1 border-line-soft border-t pt-2.5">
							<span className="font-semibold text-ink-soft text-type-caption">{m.editor.panel.slug}</span>
							<div className="grid grid-cols-2 gap-3 text-type-menu">
								<div className="rounded-control bg-fill p-2.5 font-mono text-ink">{formatDiffValue(diff.mineSlug)}</div>
								<div className="rounded-control p-2.5 font-mono text-ink-soft ring-1 ring-line ring-inset">
									{formatDiffValue(diff.latestSlug)}
								</div>
							</div>
						</div>
					) : null}
					{diff.fields.map((item) => (
						<div key={item.key} className="flex flex-col gap-1 border-line-soft border-t pt-2.5">
							<span className="font-semibold text-ink-soft text-type-caption">
								{collection?.fields[item.key]?.label ?? item.key}
							</span>
							<div className="grid grid-cols-2 gap-3 text-type-menu">
								<div className="rounded-control bg-fill p-2.5 text-ink">{formatDiffValue(item.mine)}</div>
								<div className="rounded-control p-2.5 text-ink-soft ring-1 ring-line ring-inset">
									{formatDiffValue(item.latest)}
								</div>
							</div>
						</div>
					))}
					{diff.bodyChanged ? (
						<div className="flex flex-col gap-1 border-line-soft border-t pt-2.5">
							<span className="font-semibold text-ink-soft text-type-caption">{m.editor.body}</span>
							<div className="grid grid-cols-2 gap-3 text-type-menu">
								<div className="flex flex-col gap-1 rounded-control bg-fill p-2.5 text-ink">
									{diff.mineBodyLines.length === 0
										? "—"
										: withOccurrenceKeys(diff.mineBodyLines).map(({ key, line }) => (
												<p key={key} className="m-0">
													{line}
												</p>
											))}
								</div>
								<div className="flex flex-col gap-1 rounded-control p-2.5 text-ink-soft ring-1 ring-line ring-inset">
									{diff.latestBodyLines.length === 0
										? "—"
										: withOccurrenceKeys(diff.latestBodyLines).map(({ key, line }) => (
												<p key={key} className="m-0">
													{line}
												</p>
											))}
								</div>
							</div>
						</div>
					) : null}
				</div>
			) : null}
		</Dialog>
	);
}
