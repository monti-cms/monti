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
import type { ReactNode, RefObject } from "react";
import type { PublicationState } from "../../../data/types.ts";
import { usePublishCopy } from "../../../entities/schema/ui/publish-copy.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { BodyHistory } from "./body-editor.tsx";
import { TopbarTitle } from "./topbar-title.tsx";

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
	/** 보조 메뉴의 `복제` 앞, 구분선 사이에 서는 묶음(상세 패널의 이 항목 언어 관리). */
	localeItems?: ReactNode;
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
	localeItems,
}: PublishSplitControlProps) {
	const m = useMessages();
	const copy = usePublishCopy();
	return (
		<SplitButton
			size="md"
			disabled={actionPending}
			menuLabel={copy.menu}
			onClick={onPublish}
			menu={
				<>
					{hasPublished ? <MenuItem onClick={onRepublishNow}>{copy.republishNow}</MenuItem> : null}
					{status === "changed" && onViewPublished ? (
						<MenuItem onClick={onViewPublished}>{copy.viewPublished}</MenuItem>
					) : null}
					{status === "changed" ? <MenuItem onClick={onRequestRevert}>{copy.revert}</MenuItem> : null}
					{hasPublished ? <MenuItem onClick={onUnpublish}>{copy.unpublish}</MenuItem> : null}
					{hasPublished ? <MenuSeparator /> : null}
					{localeItems}
					<MenuItem onClick={onDuplicate}>{copy.duplicate}</MenuItem>
					{isPersisted ? (
						<MenuItem danger onClick={onRequestTrash}>
							{m.editor.toTrash}
						</MenuItem>
					) : null}
				</>
			}
		>
			{status === "changed" ? copy.publishChanged : copy.publishNow}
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
	title: string;
	publishedAt: Date | null;
	version: "draft" | "published";
	saveStatus: "saving" | "unsaved" | "saved";
	/** 저장하지 않은 변경이 있는지. 저장하는 동안 더 고치면 이어서 저장할 수 있게 `저장`은 이것만 본다. */
	dirty: boolean;
	history: BodyHistory;
	settingsOpen: boolean;
	hasPreview: boolean;
	settingsButtonRef: RefObject<HTMLButtonElement | null>;
	/** `글 설정` 바로 앞에 서는 보기 토글(번역 글의 행 맞춤 · 원문 칸). 초안 편집과 발행본 보기 모두에 선다. */
	viewControls?: ReactNode;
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
 * - 초안 편집: 왼쪽에 사이드바 토글 · `< 글 목록` · 제목 · 상태 알약(`초안`/`발행됨`/`바뀜`) 1개, 오른쪽에 되돌리기 · 다시 실행 · 저장 상태 · 미리보기 · (번역 글이면) 행 맞춤 · 원문 칸 · 글 설정 · 발행 분할 버튼.
 * - 발행본 보기: 전용 읽기 헤더로 전환해 `< 초안으로` · 제목 · 발행 시각 · (번역 글이면) 행 맞춤 · 원문 칸 · 글 설정 · `이 버전으로 되돌리기` · `초안으로 돌아가기`만 표시한다.
 */
export function EditorHeaderBar({
	title,
	publishedAt,
	status,
	hasPublished,
	isPersisted,
	version,
	saveStatus,
	dirty,
	history,
	settingsOpen,
	actionPending,
	hasPreview,
	settingsButtonRef,
	viewControls,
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
	const copy = usePublishCopy();
	const isPublishedView = version === "published";
	const settingsButton = (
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
	);

	if (isPublishedView) {
		return (
			<EditorTopbar
				onBack={() => onVersionChange("draft")}
				backLabel={m.editor.backToDraft}
				title={<span className="truncate">{title || m.list.untitled}</span>}
				meta={
					<span className="text-ink-soft text-type-label tabular-nums">
						{publishedAt ? copy.publishedAt(m.format.date(publishedAt)) : copy.publishedVersion}
					</span>
				}
				actions={
					<>
						{viewControls}
						{settingsButton}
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

	const actionsNode = (
		<>
			<span className="contents @max-2xl:hidden">
				<HistoryButtons history={history} onUndo={onUndo} onRedo={onRedo} />
			</span>
			{saveLabel ? (
				<output className="inline-flex @max-2xl:hidden items-center gap-1 text-ink-soft text-type-label">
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
			{viewControls}
			{settingsButton}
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
			title={<TopbarTitle title={title} />}
			meta={<StatusDot status={status} label={copy.statusLabels[status]} />}
			actions={actionsNode}
		/>
	);
}
