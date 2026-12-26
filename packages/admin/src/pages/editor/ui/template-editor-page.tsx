import {
	Banner,
	Button,
	ConfirmDialog,
	Divider,
	EditorShell,
	EditorTopbar,
	Icon,
	Menu,
	MenuItem,
	ScrollArea,
	Select,
	Toast,
	Tooltip,
} from "@monti-cms/ui";
import { useQuery } from "@tanstack/react-query";
import { Ellipsis, Redo2, Save, Undo2 } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import type { Schema, Template } from "../../../data/types.ts";
import { MediaWorkspace } from "../../../entities/media/ui/media-workspace.tsx";
import { StatusBarScope, useStatusBarContext } from "../../../entities/plugin/ui/status-bar-scope.tsx";
import { schemaQueries, templateQueries } from "../../../entities/schema/api/queries.ts";
import { AdminClientError } from "../../../shared/api/client.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { NEW_TEMPLATE, templateBodyCollections } from "../model/template-editor-model.ts";
import type { BodyEditorHandle, BodyHistory } from "./body-editor.tsx";
import { EditorCanvas } from "./editor-canvas.tsx";
import type { LeaveGuard } from "./leave-guard.ts";
import { TemplateConflictDialog, TemplateFallbackState } from "./template-editor-dialogs.tsx";
import { useTemplateEditor } from "./use-template-editor.ts";

export interface TemplateEditorPageProps {
	id: string;
	onBack: () => void;
	onOpenTemplate: (next: { id: string; replace?: boolean }) => void;
	leaveGuard?: LeaveGuard;
}

/** 전체 화면 템플릿 편집기(`#/tools/templates/new` · `#/tools/templates/$id`). */
export function TemplateEditorPage(props: TemplateEditorPageProps) {
	return (
		<StatusBarScope>
			<MediaWorkspace>
				<TemplateEditorLoader key={props.id} {...props} />
			</MediaWorkspace>
		</StatusBarScope>
	);
}

function TemplateEditorLoader(props: TemplateEditorPageProps) {
	const client = useAdminClient();
	const isNew = props.id === NEW_TEMPLATE;
	useStatusBarContext({ screen: "other" });

	const schemaQuery = useQuery(schemaQueries.get(client));
	const templateQuery = useQuery({
		...templateQueries.get(client, props.id),
		enabled: !isNew,
		retry: false,
	});
	const bodyCollections = useMemo(() => templateBodyCollections(schemaQuery.data), [schemaQuery.data]);

	if (schemaQuery.isPending || (!isNew && templateQuery.isPending)) {
		return <TemplateFallbackState kind="loading" onBack={props.onBack} onRetry={() => void templateQuery.refetch()} />;
	}
	if (schemaQuery.isError) {
		return <TemplateFallbackState kind="error" onBack={props.onBack} onRetry={() => void schemaQuery.refetch()} />;
	}
	if (isNew) {
		if (bodyCollections.length === 0) {
			return <TemplateFallbackState kind="noBodyCollections" onBack={props.onBack} onRetry={() => undefined} />;
		}
		return (
			<TemplateEditorView
				{...props}
				schema={schemaQuery.data}
				bodyCollections={bodyCollections}
				initialTemplate={null}
			/>
		);
	}
	if (templateQuery.isError || templateQuery.data === undefined) {
		const notFound =
			templateQuery.error instanceof AdminClientError &&
			(templateQuery.error.code === "NOT_FOUND" || templateQuery.error.code === "BAD_REQUEST");
		return (
			<TemplateFallbackState
				kind={notFound ? "notFound" : "error"}
				onBack={props.onBack}
				onRetry={() => void templateQuery.refetch()}
			/>
		);
	}
	return (
		<TemplateEditorView
			{...props}
			schema={schemaQuery.data}
			bodyCollections={bodyCollections}
			initialTemplate={templateQuery.data}
		/>
	);
}

interface TemplateEditorViewProps extends TemplateEditorPageProps {
	schema: Schema;
	bodyCollections: readonly string[];
	initialTemplate: Template | null;
}

function TemplateEditorView({
	schema,
	bodyCollections,
	initialTemplate,
	onBack,
	onOpenTemplate,
	leaveGuard,
}: TemplateEditorViewProps) {
	const m = useMessages();
	const handleRef = useRef<BodyEditorHandle | null>(null);
	const [history, setHistory] = useState<BodyHistory>({ canUndo: false, canRedo: false });
	const editor = useTemplateEditor({ bodyCollections, initialTemplate, onBack, onOpenTemplate, leaveGuard });

	const collectionOptions = bodyCollections.map((key) => ({
		value: key,
		label: schema.collections[key]?.label ?? key,
	}));

	return (
		<>
			<EditorShell flushBottom>
				<EditorTopbar
					onBack={editor.handleBack}
					backLabel={m.templates.backToList}
					actions={
						<>
							<Tooltip label={m.editor.undo}>
								<Button
									variant="quiet"
									size="md"
									iconOnly
									disabled={!history.canUndo}
									aria-label={m.editor.undo}
									onClick={() => handleRef.current?.undo()}
								>
									<Icon icon={Undo2} />
								</Button>
							</Tooltip>
							<Tooltip label={m.editor.redo}>
								<Button
									variant="quiet"
									size="md"
									iconOnly
									disabled={!history.canRedo}
									aria-label={m.editor.redo}
									onClick={() => handleRef.current?.redo()}
								>
									<Icon icon={Redo2} />
								</Button>
							</Tooltip>
							<Divider orientation="vertical" />
							<span data-slot="template-save-status" className="px-1 text-ink-soft text-type-caption">
								{editor.pending ? m.editor.saving : editor.dirty ? m.editor.unsavedShort : m.editor.savedShort}
							</span>
							<Button variant="brand" size="md" disabled={editor.pending} onClick={editor.save}>
								<Icon icon={Save} size="sm" />
								{m.templates.form.save}
							</Button>
							{editor.persisted !== null ? (
								<Menu
									align="end"
									trigger={
										<Button
											variant="quiet"
											size="md"
											iconOnly
											disabled={editor.pending}
											aria-label={m.templates.more(editor.persisted.name)}
										>
											<Icon icon={Ellipsis} />
										</Button>
									}
								>
									<MenuItem danger disabled={editor.pending} onClick={() => editor.setDeleteOpen(true)}>
										{m.templates.remove}
									</MenuItem>
								</Menu>
							) : null}
						</>
					}
				/>
				<ScrollArea>
					<div className="flex flex-col gap-3">
						{editor.nameError ? (
							<div className="mx-auto w-full max-w-170 px-6 pt-12">
								<Banner tone="error">{editor.nameError}</Banner>
							</div>
						) : null}
						<EditorCanvas
							title={editor.name}
							titlePlaceholder={m.templates.form.namePlaceholder}
							meta={
								editor.persisted === null ? (
									<div className="flex items-center gap-2">
										<span className="text-ink-soft text-type-caption">{m.templates.form.collection}</span>
										<Select
											size="sm"
											aria-label={m.templates.form.collection}
											value={editor.collection}
											options={collectionOptions}
											disabled={editor.pending}
											onValueChange={(value) => {
												if (value) editor.setCollection(value);
											}}
										/>
									</div>
								) : (
									<span data-slot="template-collection-readonly" className="text-ink-soft text-type-caption">
										{schema.collections[editor.persisted.collection]?.label ?? editor.persisted.collection}
									</span>
								)
							}
							autoFocus={editor.persisted === null}
							doc={editor.content}
							docVersion={editor.docVersion}
							handleRef={handleRef}
							onHistoryChange={setHistory}
							onTitleChange={editor.changeName}
							onBodyChange={editor.setContent}
						/>
					</div>
				</ScrollArea>
				{editor.notice ? (
					<div className="pointer-events-none fixed inset-x-0 bottom-14 z-40 flex justify-center">
						<Toast>
							<span>{editor.notice.message}</span>
						</Toast>
					</div>
				) : null}
			</EditorShell>
			<TemplateConflictDialog
				open={editor.conflictLatest !== null}
				diff={editor.conflictDiff}
				pending={editor.pending}
				onOpenChange={(open) => {
					if (!open) editor.closeConflict();
				}}
				onLoadLatest={editor.loadLatest}
				onKeepMine={editor.keepMine}
			/>
			<ConfirmDialog
				open={editor.deleteOpen}
				onOpenChange={editor.setDeleteOpen}
				title={editor.persisted ? m.templates.removeTitle(editor.persisted.name) : ""}
				description={m.templates.removeNote}
				confirmLabel={m.templates.remove}
				cancelLabel={m.cancel}
				danger
				onConfirm={editor.handleDelete}
			/>
			<ConfirmDialog
				open={editor.leaveOpen}
				onOpenChange={(open) => {
					if (!open) editor.answerLeave(false);
				}}
				title={m.editor.leaveTitle}
				description={m.editor.leaveNote}
				confirmLabel={m.editor.leaveConfirm}
				cancelLabel={m.cancel}
				danger
				onConfirm={() => editor.answerLeave(true)}
			/>
		</>
	);
}
