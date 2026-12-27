import type { AdminPluginContext } from "@monti-cms/admin";
import { Banner, ConfirmDialog } from "@monti-cms/ui";
import type { RestoreWarning } from "../../types.ts";
import type { RevisionMessages } from "../messages.ts";
import { formatRestoreWarning } from "../model/format.ts";
import { hasUnpublishedDraft } from "../model/guard.ts";
import { useLanguage, useMessages } from "./language.tsx";

/** 서버가 거절한 까닭의 말. 까닭을 알 수 없으면 `fallback`이다. */
export function failureText(m: RevisionMessages, error: unknown, fallback: string): string {
	const code = error instanceof Error && "code" in error ? error.code : undefined;
	if (code === "CONFLICT") return m.conflict;
	if (code === "NOT_FOUND") return m.notFound;
	return code === "BAD_REQUEST" ? m.badRequest : fallback;
}

interface RevisionDialogProps {
	open: boolean;
	version: number;
	pending: boolean;
	error: unknown;
	onClose: () => void;
	onConfirm: () => void;
}

/** 복원하기 전에 사라지는 작업본과, 그대로 돌아오지 않는 내용을 알린다. */
export function RestoreDialog({
	context: { entry, locale = "", isDirty = false, collectionSchema },
	warnings,
	version,
	error,
	onClose,
	...dialog
}: RevisionDialogProps & { context: AdminPluginContext; warnings: readonly RestoreWarning[] }) {
	const m = useMessages();
	const language = useLanguage();
	// 같은 칸에서 여러 참조가 빠지면 같은 말이 된다.
	const lines = [...new Set(warnings.map((warning) => formatRestoreWarning(warning, language, collectionSchema)))];
	const overwrites = hasUnpublishedDraft(isDirty, entry?.locales[locale]);
	return (
		<ConfirmDialog
			{...dialog}
			onOpenChange={onClose}
			title={m.restoreTitle(version)}
			description={overwrites ? m.restoreOverwrites : m.restoreKeepsPublished}
			confirmLabel={m.restoreConfirm}
			cancelLabel={m.cancel}
		>
			{lines.length > 0 || error ? (
				<div className="flex flex-col gap-3">
					{lines.length > 0 ? (
						<ul className="m-0 flex list-disc flex-col gap-1 ps-4 text-ink text-type-menu">
							{lines.map((line) => (
								<li key={line}>{line}</li>
							))}
						</ul>
					) : null}
					{error ? <Banner tone="error">{failureText(m, error, m.restoreError)}</Banner> : null}
				</div>
			) : null}
		</ConfirmDialog>
	);
}

/** 이력을 지우기 전에 한 번 더 묻는다. */
export function RemoveDialog({ version, error, onClose, ...dialog }: RevisionDialogProps) {
	const m = useMessages();
	return (
		<ConfirmDialog
			{...dialog}
			danger
			onOpenChange={onClose}
			title={m.removeTitle(version)}
			description={m.removeDescription}
			confirmLabel={m.removeConfirm}
			cancelLabel={m.cancel}
		>
			{error ? <Banner tone="error">{failureText(m, error, m.removeError)}</Banner> : null}
		</ConfirmDialog>
	);
}
