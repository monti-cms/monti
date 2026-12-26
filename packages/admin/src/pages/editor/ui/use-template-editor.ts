import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Doc, Template } from "../../../data/types.ts";
import { mediaQueries } from "../../../entities/media/api/queries.ts";
import { templateQueries } from "../../../entities/schema/api/queries.ts";
import { AdminClientError } from "../../../shared/api/client.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { errorMessage, useMessages } from "../../../shared/i18n/i18n.tsx";
import { isComposingKey } from "../../../shared/lib/keyboard.ts";
import { useWriteLock } from "../../../shared/lib/use-write-lock.ts";
import {
	blankTemplateDoc,
	diffTemplateConflict,
	isTemplateDirty,
	type TemplateDraft,
	templateConflictKind,
} from "../model/template-editor-model.ts";
import type { LeaveCheck, LeaveGuard } from "./leave-guard.ts";

export interface UseTemplateEditorInput {
	bodyCollections: readonly string[];
	initialTemplate: Template | null;
	onBack: () => void;
	onOpenTemplate: (next: { id: string; replace?: boolean }) => void;
	onAdopt: (id: string) => void;
	onNotify: (message: string) => void;
	leaveGuard?: LeaveGuard;
}

/** 템플릿 편집기의 상태 · 저장(`expected_updated_at` 충돌 비교 포함) · 삭제 · 이탈 보호 훅. */
export function useTemplateEditor({
	bodyCollections,
	initialTemplate,
	onBack,
	onOpenTemplate,
	onAdopt,
	onNotify,
	leaveGuard,
}: UseTemplateEditorInput) {
	const client = useAdminClient();
	const queryClient = useQueryClient();
	const m = useMessages();
	const lock = useWriteLock();

	const [persisted, setPersisted] = useState<Template | null>(initialTemplate);
	const [collection, setCollection] = useState<string>(initialTemplate?.collection ?? bodyCollections[0] ?? "");
	const [base, setBase] = useState<TemplateDraft>(() => ({
		name: initialTemplate?.name ?? "",
		content: structuredClone(initialTemplate?.content ?? blankTemplateDoc()),
	}));
	const [name, setName] = useState(base.name);
	const [content, setContent] = useState<Doc>(base.content);
	const [docVersion, setDocVersion] = useState(0);
	const [nameError, setNameError] = useState<string | null>(null);
	const [conflictLatest, setConflictLatest] = useState<Template | null>(null);
	const [deleteOpen, setDeleteOpen] = useState(false);
	const [leaveOpen, setLeaveOpen] = useState(false);

	const nameRef = useRef(name);
	nameRef.current = name;
	const contentRef = useRef(content);
	contentRef.current = content;
	const mountedRef = useRef(true);
	useEffect(() => {
		mountedRef.current = true;
		return () => {
			mountedRef.current = false;
		};
	}, []);

	const dirty = useMemo(() => isTemplateDirty(base, { name, content }), [base, content, name]);
	const dirtyRef = useRef(dirty);
	dirtyRef.current = dirty;

	const leaveWaiting = useRef<{ promise: Promise<boolean>; resolve: (ok: boolean) => void } | null>(null);
	useEffect(() => () => leaveWaiting.current?.resolve(false), []);

	const confirmLeave = useCallback(() => {
		if (!dirtyRef.current) return Promise.resolve(true);
		if (!leaveWaiting.current) {
			let resolve: (ok: boolean) => void = () => undefined;
			const promise = new Promise<boolean>((done) => {
				resolve = done;
			});
			leaveWaiting.current = { promise, resolve };
			setLeaveOpen(true);
		}
		return leaveWaiting.current.promise;
	}, []);

	const answerLeave = (leave: boolean) => {
		setLeaveOpen(false);
		if (leave) dirtyRef.current = false;
		const pending = leaveWaiting.current;
		leaveWaiting.current = null;
		pending?.resolve(leave);
	};

	const leaveCheck = useMemo<LeaveCheck>(() => ({ losesWork: () => dirtyRef.current, confirmLeave }), [confirmLeave]);
	useEffect(() => (leaveGuard ? leaveGuard.watch(leaveCheck) : undefined), [leaveGuard, leaveCheck]);

	const invalidateRelated = useCallback(
		() =>
			Promise.all([
				queryClient.invalidateQueries({ queryKey: templateQueries.all }),
				queryClient.invalidateQueries({ queryKey: mediaQueries.all }),
			]),
		[queryClient],
	);

	const applySaved = useCallback((saved: Template, sentName: string) => {
		const nextBase: TemplateDraft = { name: saved.name, content: structuredClone(saved.content) };
		setPersisted(saved);
		setBase(nextBase);
		const liveName = nameRef.current === sentName ? saved.name : nameRef.current;
		if (nameRef.current === sentName) setName(saved.name);
		dirtyRef.current = isTemplateDirty(nextBase, { name: liveName, content: contentRef.current });
	}, []);

	const saveWithExpected = useCallback(
		async (overrideExpected?: string) => {
			const sentName = nameRef.current;
			const trimmed = sentName.trim();
			if (trimmed.length === 0) {
				setNameError(m.templates.form.nameRequired);
				return;
			}
			const sentContent = structuredClone(contentRef.current);
			setNameError(null);
			await lock.run(async () => {
				try {
					if (persisted === null) {
						const created = await client.templates.create({ collection, name: trimmed, content: sentContent });
						if (mountedRef.current) {
							applySaved(created, sentName);
							onAdopt(created.id);
						}
						await invalidateRelated();
						if (!mountedRef.current) return;
						onNotify(m.templates.created);
						onOpenTemplate({ id: created.id, replace: true });
						return;
					}
					const expected = overrideExpected ?? persisted.updated_at;
					const updated = await client.templates.update({
						id: persisted.id,
						name: trimmed,
						content: sentContent,
						expected_updated_at: expected,
					});
					if (mountedRef.current) {
						applySaved(updated, sentName);
						setConflictLatest(null);
					}
					await invalidateRelated();
					if (!mountedRef.current) return;
					onNotify(m.templates.saved);
				} catch (error) {
					if (!mountedRef.current) return;
					if (error instanceof AdminClientError && error.code === "CONFLICT") {
						if (persisted === null) {
							setNameError(m.templates.duplicateError);
							return;
						}
						const expected = overrideExpected ?? persisted.updated_at;
						const latest = await client.templates.get({ id: persisted.id }).catch(() => null);
						if (!mountedRef.current) return;
						if (latest === null) {
							onNotify(m.errors.CONFLICT);
							return;
						}
						if (templateConflictKind(expected, latest) === "duplicate") {
							setConflictLatest(null);
							setNameError(m.templates.duplicateError);
						} else {
							setConflictLatest(latest);
						}
						return;
					}
					onNotify(errorMessage(m, error));
				}
			});
		},
		[
			applySaved,
			client.templates,
			collection,
			invalidateRelated,
			lock,
			m,
			onAdopt,
			onNotify,
			onOpenTemplate,
			persisted,
		],
	);

	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (isComposingKey(event)) return;
			if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "s") {
				event.preventDefault();
				void saveWithExpected();
			}
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [saveWithExpected]);

	const handleBack = () => {
		if (leaveGuard) {
			onBack();
			return;
		}
		void confirmLeave().then((ok) => {
			if (ok) onBack();
		});
	};

	const handleDelete = () => {
		if (persisted === null) return;
		const id = persisted.id;
		void lock.run(async () => {
			try {
				await client.templates.delete({ id });
				await invalidateRelated();
				if (!mountedRef.current) return;
				setDeleteOpen(false);
				dirtyRef.current = false;
				onBack();
			} catch (error) {
				if (!mountedRef.current) return;
				setDeleteOpen(false);
				onNotify(errorMessage(m, error));
			}
		});
	};

	const loadLatest = () => {
		if (conflictLatest === null) return;
		setPersisted(conflictLatest);
		setBase({ name: conflictLatest.name, content: structuredClone(conflictLatest.content) });
		setName(conflictLatest.name);
		setContent(structuredClone(conflictLatest.content));
		setDocVersion((v) => v + 1);
		setConflictLatest(null);
		dirtyRef.current = false;
		onNotify(m.editor.conflict.resolved);
	};

	const conflictDiff = useMemo(
		() => (conflictLatest ? diffTemplateConflict({ name, content }, conflictLatest) : null),
		[conflictLatest, content, name],
	);

	return {
		persisted,
		collection,
		setCollection,
		name,
		changeName: (next: string) => {
			setName(next);
			setNameError(null);
		},
		content,
		setContent,
		docVersion,
		dirty,
		pending: lock.pending,
		nameError,
		conflictLatest,
		conflictDiff,
		closeConflict: () => {
			if (!lock.pending) setConflictLatest(null);
		},
		loadLatest,
		keepMine: () => {
			if (conflictLatest !== null) void saveWithExpected(conflictLatest.updated_at);
		},
		save: () => void saveWithExpected(),
		handleBack,
		deleteOpen,
		setDeleteOpen: (open: boolean) => {
			if (!lock.pending) setDeleteOpen(open);
		},
		handleDelete,
		leaveOpen,
		answerLeave,
	};
}
