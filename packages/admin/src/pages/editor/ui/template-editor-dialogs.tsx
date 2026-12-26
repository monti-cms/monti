import { Button, CompareRow, EditorShell, EditorTopbar, EmptyState, MontiMotion } from "@monti-cms/ui";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { TemplateConflictDiff } from "../model/template-editor-model.ts";
import { ConflictDialogShell } from "./conflict-dialog.tsx";

export interface TemplateConflictDialogProps {
	open: boolean;
	diff: TemplateConflictDiff | null;
	pending: boolean;
	onLoadLatest: () => void;
	onKeepMine: () => void;
	onOpenChange: (open: boolean) => void;
}

/** 템플릿 동시 수정(`CONFLICT`) 시 내 수정본과 서버 최신본을 나란히 비교하고 해결 방향을 고른다. */
export function TemplateConflictDialog({ diff, ...shell }: TemplateConflictDialogProps) {
	const m = useMessages();
	return (
		<ConflictDialogShell
			{...shell}
			hasDiff={diff !== null}
			bodyDiff={diff?.bodyChanged ? { mine: diff.mineBodyLines, latest: diff.latestBodyLines } : undefined}
		>
			{diff?.nameChanged ? (
				<CompareRow label={m.templates.form.name} mine={diff.mineName || "—"} latest={diff.latestName || "—"} />
			) : null}
		</ConflictDialogShell>
	);
}

/** 템플릿 편집기의 로딩·오류·찾을 수 없음·생성 불가 화면. */
export function TemplateFallbackState({
	kind,
	onBack,
	onRetry,
}: {
	kind: "loading" | "error" | "notFound" | "noBodyCollections";
	onBack: () => void;
	onRetry: () => void;
}) {
	const m = useMessages();
	return (
		<EditorShell flushBottom>
			<EditorTopbar onBack={onBack} backLabel={m.templates.backToList} />
			<div className="flex min-h-80 flex-1 items-center justify-center p-6">
				{kind === "loading" ? (
					<output className="animate-delayed-reveal text-ink-soft text-type-menu">{m.list.loading}</output>
				) : kind === "error" ? (
					<EmptyState
						illustration={<MontiMotion state="problem" size="xl" />}
						title={m.templates.loadErrorTitle}
						action={
							<Button variant="primary" onClick={onRetry}>
								{m.list.retry}
							</Button>
						}
					/>
				) : kind === "notFound" ? (
					<EmptyState
						illustration={<MontiMotion state="dizzy" size="xl" />}
						title={m.templates.notFoundTitle}
						description={m.templates.notFoundDescription}
						action={
							<Button variant="secondary" onClick={onBack}>
								{m.templates.backToList}
							</Button>
						}
					/>
				) : (
					<EmptyState
						illustration={<MontiMotion state="empty" size="xl" />}
						title={m.templates.noBodyCollectionsTitle}
						description={m.templates.noBodyCollectionsDescription}
						action={
							<Button variant="secondary" onClick={onBack}>
								{m.templates.backToList}
							</Button>
						}
					/>
				)}
			</div>
		</EditorShell>
	);
}
