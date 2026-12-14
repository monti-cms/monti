import {
	Button,
	EditorTopbar,
	Icon,
	Menu,
	MenuItem,
	MenuSeparator,
	SplitButton,
	StatusDot,
	ToggleButton,
} from "@monti-cms/ui";
import { Check, ChevronDown, Eye, PanelRight } from "lucide-react";
import type { ReactNode, RefObject } from "react";
import type { PublicationState } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";

export interface VersionStatusControlProps {
	status: PublicationState;
	version: "draft" | "published";
	onVersionChange: (next: "draft" | "published") => void;
}

/**
 * 상태·판 표시.
 * `초안`과 `발행됨`(초안=발행본)은 상태 점만 표시하고, 초안과 발행본이 다른 `바뀜` 상태에서만
 * 현재 보고 있는 판(`바뀜 · 초안` / `발행본`)을 전환하는 단일 드롭다운을 제공한다.
 */
export function VersionStatusControl({ status, version, onVersionChange }: VersionStatusControlProps) {
	const m = useMessages();
	const isPublishedView = version === "published";
	if (status !== "changed" && !isPublishedView) {
		return <StatusDot status={status} label={m.list.statusLabels[status]} />;
	}
	return (
		<Menu
			trigger={
				<Button variant="quiet" size="sm" aria-label={m.editor.versionLabel}>
					{isPublishedView ? (
						<StatusDot status="published" label={m.editor.version.published} />
					) : (
						<>
							<StatusDot status="changed" label={m.list.statusLabels.changed} />
							<span className="font-normal text-muted">· {m.editor.version.draft}</span>
						</>
					)}
					<Icon icon={ChevronDown} size="sm" />
				</Button>
			}
		>
			<MenuItem onClick={() => onVersionChange("draft")}>
				<span className="flex-1">{m.editor.version.draft}</span>
				{!isPublishedView ? <Icon icon={Check} size="sm" /> : null}
			</MenuItem>
			<MenuItem onClick={() => onVersionChange("published")}>
				<span className="flex-1">{m.editor.version.published}</span>
				{isPublishedView ? <Icon icon={Check} size="sm" /> : null}
			</MenuItem>
		</Menu>
	);
}

export interface PublishSplitControlProps {
	status: PublicationState;
	hasPublished: boolean;
	isPersisted: boolean;
	actionPending: boolean;
	onPublish: () => void;
	onUnpublish: () => void;
	onRequestRevert: () => void;
	onDuplicate: () => void;
	onRequestTrash: () => void;
}

/** 발행 · 변경 발행 분할 버튼과 보조 메뉴(`발행 취소` · `발행본으로 되돌리기` · `복제` · `휴지통으로`). */
export function PublishSplitControl({
	status,
	hasPublished,
	isPersisted,
	actionPending,
	onPublish,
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
					{hasPublished ? <MenuItem onClick={onUnpublish}>{m.editor.more.unpublish}</MenuItem> : null}
					{status === "changed" ? <MenuItem onClick={onRequestRevert}>{m.editor.revertPublished}</MenuItem> : null}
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

export interface EditorHeaderBarProps extends PublishSplitControlProps {
	sidebarToggle?: ReactNode;
	folderLabel: string | null;
	folderTitle?: string | null;
	title: string;
	hasBody: boolean;
	version: "draft" | "published";
	saveStatus: "saving" | "unsaved" | "saved";
	settingsOpen: boolean;
	hasPreview: boolean;
	settingsButtonRef: RefObject<HTMLButtonElement | null>;
	onBack: () => void;
	onVersionChange: (next: "draft" | "published") => void;
	onPreview: () => void;
	onToggleSettings: () => void;
}

/** 편집기 상단바: 사이드바 토글 · 뒤로가기 · 폴더 경로와 제목 · 상태/판 통합 · 저장 상태 · 설정 · 발행 분할 버튼. */
export function EditorHeaderBar({
	sidebarToggle,
	folderLabel,
	folderTitle,
	title,
	status,
	hasPublished,
	isPersisted,
	hasBody,
	version,
	saveStatus,
	settingsOpen,
	actionPending,
	hasPreview,
	settingsButtonRef,
	onBack,
	onVersionChange,
	onPreview,
	onToggleSettings,
	onPublish,
	onUnpublish,
	onRequestRevert,
	onDuplicate,
	onRequestTrash,
}: EditorHeaderBarProps) {
	const m = useMessages();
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
				<span
					title={folderTitle ?? folderLabel}
					className="min-w-0 max-w-36 shrink-[4] truncate font-medium text-muted"
				>
					{folderLabel} /
				</span>
			) : null}
			<span className="min-w-0 shrink truncate">{title || m.list.untitled}</span>
		</span>
	);

	const metaNode = <VersionStatusControl status={status} version={version} onVersionChange={onVersionChange} />;

	const actionsNode = (
		<>
			{saveLabel ? (
				<output className="inline-flex items-center gap-1 text-muted text-type-label">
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
			<PublishSplitControl
				status={status}
				hasPublished={hasPublished}
				isPersisted={isPersisted}
				actionPending={actionPending}
				onPublish={onPublish}
				onUnpublish={onUnpublish}
				onRequestRevert={onRequestRevert}
				onDuplicate={onDuplicate}
				onRequestTrash={onRequestTrash}
			/>
		</>
	);

	return (
		<div className="border-divider border-b">
			<EditorTopbar
				beforeBack={sidebarToggle}
				onBack={onBack}
				backLabel={m.editor.back}
				title={titleNode}
				meta={metaNode}
				actions={actionsNode}
			/>
		</div>
	);
}
