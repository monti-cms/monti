import { isComposingKey } from "@monti-cms/admin";
import { Banner, BlockBox, Button, FloatingCard, Icon, Skeleton, Textarea, Thumbnail, Tooltip } from "@monti-cms/ui";
import { Link2, Tag, Upload } from "lucide-react";
import { type KeyboardEvent, useCallback, useEffect, useRef, useState } from "react";
import { extractLinkUrl } from "../model/capture.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { safeUrl, siteOf } from "./item-text.ts";
import { TagEditor } from "./tag-editor.tsx";
import { type useCapture, useLinkPreview } from "./use-capture.ts";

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
	const [open, setOpen] = useState(false);
	const [title, setTitle] = useState("");
	const [text, setText] = useState("");
	const [tags, setTags] = useState<readonly string[]>([]);
	const [showTags, setShowTags] = useState(false);
	const cardRef = useRef<HTMLDivElement>(null);
	const bodyRef = useRef<HTMLTextAreaElement>(null);
	const linkUrl = open ? extractLinkUrl(text) : null;
	const preview = useLinkPreview(linkUrl);

	const live = useRef({ title, text, tags, previewData: preview.data, saving: capture.saving });
	live.current = { title, text, tags, previewData: preview.data, saving: capture.saving };

	const collapse = useCallback(() => {
		setOpen(false);
		setTitle("");
		setText("");
		setTags([]);
		setShowTags(false);
		capture.clearError();
	}, [capture]);

	const commitAndClose = useCallback(async () => {
		const { title: t, text: body, tags: currentTags, previewData, saving } = live.current;
		if (saving) return;
		const hasContent = t.trim() !== "" || body.trim() !== "";
		if (!hasContent) {
			collapse();
			return;
		}
		const ok = await capture.save({ title: t, text: body, tags: currentTags }, previewData, onCreated);
		if (ok) collapse();
	}, [capture, collapse, onCreated]);

	useEffect(() => {
		if (open) bodyRef.current?.focus();
	}, [open]);

	useEffect(() => {
		if (!open) return;
		const onPointerDown = (event: PointerEvent) => {
			const target = event.target;
			if (!(target instanceof Node)) return;
			if (cardRef.current?.contains(target)) return;
			if (target instanceof Element && target.closest('[role="dialog"], [role="alertdialog"]')) return;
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

	const upload = (files: readonly File[]) => capture.upload(files, onCreated);

	return (
		<div ref={cardRef} className="mx-auto flex w-full max-w-xl flex-col gap-2">
			{open ? (
				<FloatingCard>
					<form
						onSubmit={(event) => event.preventDefault()}
						onKeyDown={onCardKeyDown}
						className="flex flex-col gap-2.5 px-2.5 pt-2 pb-1"
					>
						<Textarea
							variant="heading"
							rows={1}
							name="capture-title"
							disabled={capture.saving}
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
							disabled={capture.saving}
							aria-label={m.omnibar}
							placeholder={m.omnibar}
							value={text}
							onChange={(event) => setText(event.target.value)}
						/>
						{linkUrl ? <LinkPreview url={linkUrl} preview={preview} /> : null}
						{showTags || tags.length > 0 ? (
							<TagEditor tags={tags} disabled={capture.saving} onChange={setTags} />
						) : null}
						{capture.error ? <Banner tone="error">{capture.error}</Banner> : null}
						<div className="flex items-center justify-between gap-2 pt-1">
							<div className="flex items-center gap-1">
								<UploadButton loading={capture.uploading} hasStorage={hasStorage} onUpload={upload} />
								{!showTags && tags.length === 0 ? (
									<Button
										variant="quiet"
										size="sm"
										iconOnly
										aria-label={m.addTag}
										disabled={capture.saving}
										onClick={() => setShowTags(true)}
									>
										<Icon icon={Tag} size="sm" />
									</Button>
								) : null}
							</div>
							<Button variant="quiet" size="sm" loading={capture.saving} onClick={() => void commitAndClose()}>
								{m.close}
							</Button>
						</div>
					</form>
				</FloatingCard>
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
					{capture.error ? <Banner tone="error">{capture.error}</Banner> : null}
				</>
			)}
		</div>
	);
}
