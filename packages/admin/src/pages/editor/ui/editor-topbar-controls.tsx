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
import type { RefObject } from "react";
import type { PublicationState } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";

export interface EditorHeaderBarProps {
	folderLabel: string | null;
	folderTitle?: string | null;
	title: string;
	status: PublicationState;
	hasPublished: boolean;
	isPersisted: boolean;
	hasBody: boolean;
	version: "draft" | "published";
	saveStatus: "saving" | "unsaved" | "saved";
	settingsOpen: boolean;
	actionPending: boolean;
	hasPreview: boolean;
	settingsButtonRef: RefObject<HTMLButtonElement | null>;
	onBack: () => void;
	onVersionChange: (next: "draft" | "published") => void;
	onPreview: () => void;
	onToggleSettings: () => void;
	onPublish: () => void;
	onUnpublish: () => void;
	onRequestRevert: () => void;
	onDuplicate: () => void;
	onRequestTrash: () => void;
}

/** 편집기 상단바: 뒤로가기 · 폴더 경로와 제목 · 상태/판 선택 · 저장 상태 · 설정 · 발행 분할 버튼. */
export function EditorHeaderBar({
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
	const isPublishedView = version === "published";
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

	const metaNode = (
		<div className="flex items-center gap-2">
			<StatusDot status={status} label={m.list.statusLabels[status]} />
			{hasPublished ? (
				<Menu
					trigger={
						<Button variant="quiet" size="md" aria-label={m.editor.versionLabel}>
							{isPublishedView ? m.editor.version.published : m.editor.version.draft}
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
			) : null}
		</div>
	);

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
		</>
	);

	return (
		<div className="border-divider border-b">
			<EditorTopbar onBack={onBack} backLabel={m.editor.back} title={titleNode} meta={metaNode} actions={actionsNode} />
		</div>
	);
}
