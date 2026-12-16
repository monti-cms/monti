import {
	Button,
	EditorTopbar,
	Icon,
	MenuItem,
	MenuSeparator,
	SplitButton,
	StatusDot,
	ToggleButton,
	Tooltip,
} from "@monti-cms/ui";
import { Check, Eye, PanelRight, Redo2, Undo2 } from "lucide-react";
import type { RefObject } from "react";
import type { PublicationState } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { BodyHistory } from "./body-editor.tsx";

export interface PublishSplitControlProps {
	status: PublicationState;
	hasPublished: boolean;
	isPersisted: boolean;
	actionPending: boolean;
	onViewPublished?: () => void;
	onPublish: () => void;
	/** 발행 시각을 지금으로 바꿔 다시 발행한다(발행 이력이 있는 글만). */
	onRepublishNow: () => void;
	onUnpublish: () => void;
	onRequestRevert: () => void;
	onDuplicate: () => void;
	onRequestTrash: () => void;
}

/** 발행 · 변경 발행 분할 버튼과 보조 메뉴(`현재 시각으로 다시 발행` · `발행본 보기` · `발행본으로 되돌리기` · `발행 취소` · `복제` · `휴지통으로`). */
export function PublishSplitControl({
	status,
	hasPublished,
	isPersisted,
	actionPending,
	onViewPublished,
	onPublish,
	onRepublishNow,
	onUnpublish,
	onRequestRevert,
	onDuplicate,
	onRequestTrash,
}: PublishSplitControlProps) {
	const m = useMessages();
	return (
		<SplitButton
			size="md"
			disabled={actionPending}
			menuLabel={m.editor.publishMenu}
			onClick={onPublish}
			menu={
				<>
					{hasPublished ? <MenuItem onClick={onRepublishNow}>{m.editor.republishNow}</MenuItem> : null}
					{status === "changed" && onViewPublished ? (
						<MenuItem onClick={onViewPublished}>{m.editor.viewPublished}</MenuItem>
					) : null}
					{status === "changed" ? <MenuItem onClick={onRequestRevert}>{m.editor.revertPublished}</MenuItem> : null}
					{hasPublished ? <MenuItem onClick={onUnpublish}>{m.editor.more.unpublish}</MenuItem> : null}
					{hasPublished ? <MenuSeparator /> : null}
					<MenuItem onClick={onDuplicate}>{m.editor.more.duplicate}</MenuItem>
					{isPersisted ? (
						<MenuItem danger onClick={onRequestTrash}>
							{m.editor.more.toTrash}
						</MenuItem>
					) : null}
				</>
			}
		>
			{status === "changed" ? m.editor.publishChanged : m.editor.publish}
		</SplitButton>
	);
}

/** 본문의 `되돌리기` · `다시 실행`. */
function HistoryButtons({ history, onUndo, onRedo }: { history: BodyHistory; onUndo: () => void; onRedo: () => void }) {
	const m = useMessages();
	return (
		<>
			<Tooltip label={m.editor.undo}>
				<Button
					variant="quiet"
					size="md"
					iconOnly
					disabled={!history.canUndo}
					aria-label={m.editor.undo}
					onClick={onUndo}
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
					onClick={onRedo}
				>
					<Icon icon={Redo2} />
				</Button>
			</Tooltip>
		</>
	);
}

export interface EditorHeaderBarProps extends Omit<PublishSplitControlProps, "onViewPublished"> {
	folderLabel: string | null;
	folderTitle?: string | null;
	title: string;
	publishedAt: Date | null;
	hasBody: boolean;
	version: "draft" | "published";
	saveStatus: "saving" | "unsaved" | "saved";
	/** 저장하지 않은 변경이 있는지. 저장하는 동안 더 고치면 이어서 저장할 수 있게 `저장`은 이것만 본다. */
	dirty: boolean;
	history: BodyHistory;
	settingsOpen: boolean;
	hasPreview: boolean;
	settingsButtonRef: RefObject<HTMLButtonElement | null>;
	onBack: () => void;
	onSave: () => void;
	onUndo: () => void;
	onRedo: () => void;
	onVersionChange: (next: "draft" | "published") => void;
	onPreview: () => void;
	onToggleSettings: () => void;
}

/**
 * 편집기 상단바.
 * - 초안 편집: 왼쪽에 사이드바 토글 · `< 글 목록` · 폴더/제목 · 상태 알약(`초안`/`발행됨`/`바뀜`) 1개, 오른쪽에 되돌리기 · 다시 실행 · 저장 상태 · 미리보기 · 글 설정 · 발행 분할 버튼.
 * - 발행본 보기: 전용 읽기 헤더로 전환해 `< 초안으로` · 제목 · 발행 시각 · 글 설정 · `이 버전으로 되돌리기` · `초안으로 돌아가기`만 표시한다.
 */
export function EditorHeaderBar({
	folderLabel,
	folderTitle,
	title,
	publishedAt,
	status,
	hasPublished,
	isPersisted,
	hasBody,
	version,
	saveStatus,
	dirty,
	history,
	settingsOpen,
	actionPending,
	hasPreview,
	settingsButtonRef,
	onBack,
	onSave,
	onUndo,
	onRedo,
	onVersionChange,
	onPreview,
	onToggleSettings,
	onPublish,
	onRepublishNow,
	onUnpublish,
	onRequestRevert,
	onDuplicate,
	onRequestTrash,
}: EditorHeaderBarProps) {
	const m = useMessages();
	const isPublishedView = version === "published";

	if (isPublishedView) {
		return (
			<EditorTopbar
				onBack={() => onVersionChange("draft")}
				backLabel={m.editor.backToDraft}
				title={<span className="truncate">{title || m.list.untitled}</span>}
				meta={
					<span className="text-ink-soft text-type-label tabular-nums">
						{publishedAt ? m.editor.publishedAtMeta(m.format.date(publishedAt)) : m.editor.version.published}
					</span>
				}
				actions={
					<>
						{hasBody ? (
							<ToggleButton
								ref={settingsButtonRef}
								size="md"
								iconOnly
								pressed={settingsOpen}
								aria-label={m.editor.settings}
								onClick={onToggleSettings}
							>
								<Icon icon={PanelRight} />
							</ToggleButton>
						) : null}
						<Button variant="secondary" size="md" disabled={actionPending} onClick={onRequestRevert}>
							{m.editor.revertToThis}
						</Button>
						<Button variant="quiet" size="md" onClick={() => onVersionChange("draft")}>
							{m.editor.backToDraft}
						</Button>
					</>
				}
			/>
		);
	}

	const saveLabel =
		saveStatus === "saving"
			? m.editor.saving
			: saveStatus === "unsaved"
				? m.editor.unsavedShort
				: isPersisted
					? m.editor.savedShort
					: null;

	const titleNode = (
		<span className="inline-flex min-w-0 max-w-full items-center gap-1.5">
			{folderLabel ? (
				<>
					<span
						title={folderTitle ?? folderLabel}
						className="min-w-6 max-w-36 shrink-[4] truncate font-medium text-ink-soft"
					>
						{folderLabel}
					</span>
					{/* 폴더 이름이 잘려도 구분선은 남도록 자르는 칸 밖에 둔다. 구분선만 남지 않게 폴더 이름도 말줄임표만큼은 남긴다. */}
					<span aria-hidden="true" className="shrink-0 font-medium text-ink-soft">
						/
					</span>
				</>
			) : null}
			<span title={title || m.list.untitled} className="min-w-0 max-w-72 shrink truncate">
				{title || m.list.untitled}
			</span>
		</span>
	);

	const actionsNode = (
		<>
			{hasBody ? <HistoryButtons history={history} onUndo={onUndo} onRedo={onRedo} /> : null}
			{saveLabel ? (
				<output className="inline-flex items-center gap-1 text-ink-soft text-type-label">
					{saveStatus === "saved" && isPersisted ? <Icon icon={Check} size="sm" /> : null}
					{saveLabel}
				</output>
			) : null}
			{hasPreview ? (
				<Button
					variant="quiet"
					size="md"
					iconOnly
					disabled={actionPending}
					aria-label={m.editor.preview}
					onClick={onPreview}
				>
					<Icon icon={Eye} />
				</Button>
			) : null}
			{hasBody ? (
				<ToggleButton
					ref={settingsButtonRef}
					size="md"
					iconOnly
					pressed={settingsOpen}
					aria-label={m.editor.settings}
					onClick={onToggleSettings}
				>
					<Icon icon={PanelRight} />
				</ToggleButton>
			) : null}
			<Button variant="secondary" size="md" disabled={!dirty || actionPending} onClick={onSave}>
				{m.editor.save}
			</Button>
			<PublishSplitControl
				status={status}
				hasPublished={hasPublished}
				isPersisted={isPersisted}
				actionPending={actionPending}
				onViewPublished={() => onVersionChange("published")}
				onPublish={onPublish}
				onRepublishNow={onRepublishNow}
				onUnpublish={onUnpublish}
				onRequestRevert={onRequestRevert}
				onDuplicate={onDuplicate}
				onRequestTrash={onRequestTrash}
			/>
		</>
	);

	return (
		<EditorTopbar
			onBack={onBack}
			backLabel={m.editor.back}
			title={titleNode}
			meta={<StatusDot status={status} label={m.list.statusLabels[status]} />}
			actions={actionsNode}
		/>
	);
}
