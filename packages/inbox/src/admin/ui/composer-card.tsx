import { isComposingKey, useUnsavedGuard } from "@monti-cms/admin";
import { Banner, BlockBox, Button, Icon, Skeleton, Textarea, Thumbnail, Tooltip } from "@monti-cms/ui";
import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { Link2, Tag, Upload } from "lucide-react";
import { type KeyboardEvent, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { extractLinkUrl } from "../model/capture.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { safeUrl, siteOf } from "./item-text.ts";
import { TagEditor } from "./tag-editor.tsx";
import { type ComposerDraft, type useCapture, useLinkPreview } from "./use-capture.ts";

interface PendingState {
	draft: ComposerDraft | null;
	status: "idle" | "saving" | "failed";
}

interface DraftStore {
	state: PendingState;
	listeners: Set<() => void>;
}

const IDLE: PendingState = { draft: null, status: "idle" };

/** 화면 이동 중 진행 중이거나 실패한 캡처 초안을 앱 인스턴스(`QueryClient`) 단위로 구독·복구한다. */
const stores = new WeakMap<QueryClient, DraftStore>();

function storeOf(queryClient: QueryClient): DraftStore {
	let store = stores.get(queryClient);
	if (!store) {
		store = { state: IDLE, listeners: new Set() };
		stores.set(queryClient, store);
	}
	return store;
}

function updateStore(queryClient: QueryClient, next: PendingState) {
	const store = storeOf(queryClient);
	store.state = next;
	for (const listener of store.listeners) listener();
}

function usePendingDraft(queryClient: QueryClient): PendingState {
	const store = storeOf(queryClient);
	return useSyncExternalStore(
		(listener) => {
			store.listeners.add(listener);
			return () => store.listeners.delete(listener);
		},
		() => store.state,
	);
}

/** 저장할 링크의 인라인 미리보기. 읽지 못했어도 주소는 저장할 수 있다. */
function LinkPreview({ url, preview: { data, isError } }: { url: string; preview: ReturnType<typeof useLinkPreview> }) {
	const { m } = useInboxUi();
	if (!data && !isError) {
		return (
			<div role="status" aria-label={m.loading}>
				<Skeleton corner="control" height="control" motion="pulse" />
			</div>
		);
	}
	const image = safeUrl(data?.image);
	return (
		<BlockBox surface="fill" corner="control">
			<div role="status" className="flex min-w-0 items-center gap-2.5 px-2.5 py-2 text-type-menu">
				<Thumbnail>
					{image ? <img src={image} alt="" className="size-full object-cover" /> : <Icon icon={Link2} size="sm" />}
				</Thumbnail>
				<span className="min-w-0 flex-1 truncate font-semibold">{data ? data.title || data.url : url}</span>
				<span className="shrink-0 text-ink-soft text-type-label">{data ? siteOf(data) : m.previewError}</span>
			</div>
		</BlockBox>
	);
}

/** 파일 고르기 단추. 저장소가 없는 사이트에서는 눌리지 않고, 까닭을 이름과 말풍선으로 알린다. */
function UploadButton({
	loading,
	hasStorage,
	onUpload,
}: {
	loading: boolean;
	hasStorage: boolean | undefined;
	onUpload: (files: readonly File[]) => void;
}) {
	const { m } = useInboxUi();
	const input = useRef<HTMLInputElement>(null);
	const blocked = hasStorage === false;
	return (
		<>
			<input
				ref={input}
				type="file"
				name="files"
				multiple
				tabIndex={-1}
				aria-hidden="true"
				disabled={!hasStorage}
				className="sr-only"
				onChange={(event) => {
					const files = [...(event.target.files ?? [])];
					if (files.length > 0) onUpload(files);
					event.target.value = "";
				}}
			/>
			<Tooltip label={blocked ? m.noStorage : m.upload} focusable={blocked}>
				<span className="inline-flex">
					<Button
						variant="quiet"
						size="sm"
						iconOnly
						aria-label={m.upload}
						aria-description={blocked ? m.noStorage : undefined}
						disabled={!hasStorage}
						loading={loading}
						onClick={(event) => {
							event.stopPropagation();
							input.current?.click();
						}}
					>
						{loading ? null : <Icon icon={Upload} size="sm" />}
					</Button>
				</span>
			</Tooltip>
		</>
	);
}

export interface ComposerCardProps {
	capture: ReturnType<typeof useCapture>;
	hasStorage: boolean | undefined;
	/** 조각을 새로 만든 직후 알린다(보관됨 탭 등에서 안내 토스트 표시용). */
	onCreated?: () => void;
}

/** Keep식 가운데 정렬 확장 캡처 카드: 1줄로 접혀 있다가 누르면 펼쳐지고, 닫기 · 바깥 클릭 · Cmd+Enter · Esc로 자동 저장한다. */
export function ComposerCard({ capture, hasStorage, onCreated }: ComposerCardProps) {
	const { m } = useInboxUi();
	const queryClient = useQueryClient();
	const pending = usePendingDraft(queryClient);
	const restored = pending.status === "failed" ? pending.draft : null;
	const [open, setOpen] = useState(() => restored !== null);
	const [title, setTitle] = useState(() => restored?.title ?? "");
	const [text, setText] = useState(() => restored?.text ?? "");
	const [tags, setTags] = useState<readonly string[]>(() => restored?.tags ?? []);
	const [showTags, setShowTags] = useState(() => (restored?.tags.length ?? 0) > 0);
	const adoptedRef = useRef<ComposerDraft | null>(restored);
	const tagsRef = useRef<HTMLDivElement>(null);
	const cardRef = useRef<HTMLDivElement>(null);
	const bodyRef = useRef<HTMLTextAreaElement>(null);
	const linkUrl = open ? extractLinkUrl(text) : null;
	const preview = useLinkPreview(linkUrl);

	// 다른 화면 갔다가 응답 전에 돌아온 뒤 뒤늦게 실패하면, 현재 마운트된 카드에도 초안과 오류를 즉시 복구한다.
	useEffect(() => {
		if (pending.status !== "failed" || !pending.draft || adoptedRef.current === pending.draft) return;
		adoptedRef.current = pending.draft;
		setOpen(true);
		setTitle(pending.draft.title);
		setText(pending.draft.text);
		setTags(pending.draft.tags);
		setShowTags(pending.draft.tags.length > 0);
	}, [pending]);

	const live = useRef({
		title,
		text,
		tags,
		previewData: preview.data,
		saving: capture.saving || pending.status === "saving",
		failed: pending.status === "failed",
	});
	live.current = {
		title,
		text,
		tags,
		previewData: preview.data,
		saving: capture.saving || pending.status === "saving",
		failed: pending.status === "failed",
	};

	const errorMessage = capture.error ?? (pending.status === "failed" ? m.createError : undefined);
	// 저장이 실패해 오류가 남아 있는 동안은 마우스 · 키보드 화면 이동 모두 이탈 확인으로 보호한다.
	useUnsavedGuard(pending.status === "failed");

	const collapse = useCallback(
		(clearShared: boolean) => {
			if (clearShared) {
				adoptedRef.current = null;
				updateStore(queryClient, IDLE);
			}
			setOpen(false);
			setTitle("");
			setText("");
			setTags([]);
			setShowTags(false);
			capture.clearError();
		},
		[capture, queryClient],
	);

	const commitAndClose = useCallback(async () => {
		const { title: t, text: body, tags: currentTags, previewData, saving } = live.current;
		if (saving) return;
		// 태그 목록을 연 채 칸을 잠그거나 접으면 초점이 남은 입력칸이 `aria-hidden`이 된다. 먼저 초점을 빼 목록을 닫는다.
		const { activeElement } = document;
		if (activeElement instanceof HTMLElement && cardRef.current?.contains(activeElement)) activeElement.blur();
		const hasContent = t.trim() !== "" || body.trim() !== "";
		if (!hasContent) {
			// 현재 카드가 소유한 실패 초안을 사용자가 직접 비우고 닫았을 때만 공용 상태를 비운다.
			collapse(adoptedRef.current !== null);
			return;
		}
		const draft: ComposerDraft = { title: t, text: body, tags: currentTags };
		adoptedRef.current = draft;
		updateStore(queryClient, { draft, status: "saving" });
		const ok = await capture.save(draft, previewData, onCreated);
		if (ok) {
			collapse(true);
		} else {
			updateStore(queryClient, { draft, status: "failed" });
		}
	}, [capture, collapse, onCreated, queryClient]);

	useEffect(() => {
		if (open) bodyRef.current?.focus();
	}, [open]);

	useEffect(() => {
		if (!open) return;
		const onPointerDown = (event: PointerEvent) => {
			const target = event.target;
			if (!(target instanceof Node)) return;
			if (cardRef.current?.contains(target)) return;
			// 확인 창과 태그 목록은 카드 밖에 그려지지만 카드에서 연 것이다.
			if (
				target instanceof Element &&
				target.closest('[role="dialog"], [role="alertdialog"], [data-slot="combobox-content"]')
			) {
				return;
			}
			// 이미 저장 실패 상태라면 사이드바·링크 클릭에서 오류를 지우지 않고 이탈 확인 창이 그대로 뜨게 둔다.
			if (
				live.current.failed &&
				target instanceof Element &&
				target.closest('nav, [data-slot="sidebar"], a[href]') !== null
			) {
				return;
			}
			void commitAndClose();
		};
		document.addEventListener("pointerdown", onPointerDown);
		return () => document.removeEventListener("pointerdown", onPointerDown);
	}, [open, commitAndClose]);

	const onCardKeyDown = (event: KeyboardEvent) => {
		if (isComposingKey(event)) return;
		if (event.key === "Escape" && !event.defaultPrevented) {
			event.preventDefault();
			event.stopPropagation();
			void commitAndClose();
			return;
		}
		if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
			event.preventDefault();
			void commitAndClose();
		}
	};

	const changeTags = (next: readonly string[]) => {
		// 새 태그를 적다 `Cmd+Enter`를 누르면 태그를 더하는 것과 저장이 한 번의 입력이라, 다시 그리기 전에 저장이 읽는다.
		live.current.tags = next;
		setTags(next);
	};
	const upload = (files: readonly File[]) => capture.upload(files, onCreated);
	const busy = capture.saving || pending.status === "saving";

	return (
		<div ref={cardRef} className="mx-auto flex w-full max-w-xl flex-col gap-2">
			{open ? (
				<BlockBox surface="block" corner="block">
					<form
						onSubmit={(event) => event.preventDefault()}
						onKeyDown={onCardKeyDown}
						className="flex flex-col gap-2.5 px-4 pt-3.5 pb-2.5"
					>
						<Textarea
							variant="heading"
							rows={1}
							name="capture-title"
							disabled={busy}
							aria-label={m.titleField}
							placeholder={m.titleField}
							value={title}
							onKeyDown={(event) => {
								if (event.key === "Enter" && !event.metaKey && !event.ctrlKey && !isComposingKey(event)) {
									event.preventDefault();
									bodyRef.current?.focus();
								}
							}}
							onChange={(event) => setTitle(event.target.value.replaceAll("\n", " "))}
						/>
						<Textarea
							ref={bodyRef}
							variant="plain"
							rows={2}
							name="capture"
							disabled={busy}
							aria-label={m.omnibar}
							placeholder={m.omnibar}
							value={text}
							onChange={(event) => setText(event.target.value)}
						/>
						{linkUrl ? <LinkPreview url={linkUrl} preview={preview} /> : null}
						{showTags || tags.length > 0 ? (
							<div ref={tagsRef}>
								<TagEditor tags={tags} disabled={busy} onChange={changeTags} />
							</div>
						) : null}
						{errorMessage ? <Banner tone="error">{errorMessage}</Banner> : null}
						<div className="flex items-center justify-between gap-2 pt-1">
							<div className="flex items-center gap-1">
								<UploadButton loading={capture.uploading} hasStorage={hasStorage} onUpload={upload} />
								{!showTags && tags.length === 0 ? (
									<Button
										variant="quiet"
										size="sm"
										iconOnly
										aria-label={m.addTag}
										disabled={busy}
										onClick={() => {
											// 누른 단추는 사라지므로 바로 적을 수 있게 태그 칸으로 초점을 옮긴다.
											flushSync(() => setShowTags(true));
											tagsRef.current?.querySelector("input")?.focus();
										}}
									>
										<Icon icon={Tag} size="sm" />
									</Button>
								) : null}
							</div>
							<Button variant="quiet" size="sm" loading={busy} onClick={() => void commitAndClose()}>
								{m.close}
							</Button>
						</div>
					</form>
				</BlockBox>
			) : (
				<>
					<BlockBox surface="fill" pointable corner="block" onClick={() => setOpen(true)}>
						<div className="flex min-h-11 items-center gap-2 ps-4 pe-1.5">
							<div className="min-w-0 flex-1">
								<Textarea
									variant="plain"
									rows={1}
									readOnly
									name="capture"
									aria-label={m.omnibar}
									placeholder={m.omnibar}
									value=""
									onFocus={() => setOpen(true)}
								/>
							</div>
							<UploadButton loading={capture.uploading} hasStorage={hasStorage} onUpload={upload} />
						</div>
					</BlockBox>
					{errorMessage ? <Banner tone="error">{errorMessage}</Banner> : null}
				</>
			)}
		</div>
	);
}
