import {
	Button,
	Divider,
	EditorTopbar,
	Icon,
	MenuItem,
	MenuSeparator,
	SplitButton,
	ToggleButton,
	Tooltip,
} from "@monti-cms/ui";
import { Check, Eye, LoaderCircle, PanelRight, Redo2, RefreshCw, Save, Undo2 } from "lucide-react";
import type { ReactNode, RefObject } from "react";
import type { PublicationState } from "../../../data/types.ts";
import { usePublishCopy } from "../../../entities/schema/ui/publish-copy.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { BodyHistory } from "./engine/use-body-handle.ts";

export interface PublishSplitControlProps {
	status: PublicationState;
	hasPublished: boolean;
	isPersisted: boolean;
	/** 저장하지 않은 변경이 있는지. 이미 `published`이고 미저장 변경도 없으면 주 버튼만 비활성화한다. */
	dirty?: boolean;
	actionPending: boolean;
	onViewPublished?: () => void;
	onPublish: () => void;
	/** 발행 시각을 지금으로 바꿔 다시 발행한다(발행 이력이 있는 글만). */
	onRepublishNow: () => void;
	onUnpublish: () => void;
	onRequestRevert: () => void;
	onDuplicate: () => void;
	onRequestTrash: () => void;
	/** 보조 메뉴의 `복제` 앞, 구분선 사이에 서는 묶음(상세 패널의 이 항목 언어 관리, 편집 화면의 플러그인 전체 화면 모드). */
	extraItems?: ReactNode;
}

/** 발행 · 변경 발행 분할 버튼과 보조 메뉴(`현재 시각으로 다시 발행` · `발행본 보기` · `발행본으로 되돌리기` · `발행 취소` · `복제` · `휴지통으로`). */
export function PublishSplitControl({
	status,
	hasPublished,
	isPersisted,
	dirty = false,
	actionPending,
	onViewPublished,
	onPublish,
	onRepublishNow,
	onUnpublish,
	onRequestRevert,
	onDuplicate,
	onRequestTrash,
	extraItems,
}: PublishSplitControlProps) {
	const m = useMessages();
	const copy = usePublishCopy();
	return (
		<SplitButton
			size="md"
			disabled={actionPending}
			primaryDisabled={status === "published" && !dirty}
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
					{extraItems}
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

type SaveStatus = "saving" | "unsaved" | "saved" | "refresh";

interface SaveControlProps {
	status: SaveStatus;
	dirty: boolean;
	isPersisted: boolean;
	actionPending: boolean;
	onSave: () => void;
}

/**
 * 저장 상태를 겸하는 `저장` 단추 하나: 고친 것이 있으면 누를 수 있는 저장 아이콘, 저장하는 동안은 도는 표시, 저장할 것이 없으면 체크다.
 * 상태가 바뀌면 화면 낭독기에도 알린다. 누를 수 없는 동안에도 말풍선으로 상태를 읽을 수 있게 단추를 감싼 칸이 가리킴을 받는다.
 */
function SaveControl({ status, dirty, isPersisted, actionPending, onSave }: SaveControlProps) {
	const { editor: m } = useMessages();
	const saving = status === "saving";
	const refresh = status === "refresh";
	const command = refresh ? (dirty ? m.reloadAndSave : m.reloadDraft) : m.save;
	const settled = isPersisted ? m.savedShort : null;
	const label = saving ? m.saving : refresh ? m.reloadRequired : status === "unsaved" ? m.unsavedShort : settled;
	return (
		<>
			<Tooltip label={saving ? m.saving : dirty || refresh ? command : (label ?? command)}>
				<span className="inline-flex">
					<Button
						variant={saving || dirty || refresh ? "secondary" : "quiet"}
						size="md"
						iconOnly
						disabled={(!dirty && !refresh) || actionPending}
						aria-label={command}
						onClick={onSave}
					>
						<Icon icon={saving ? LoaderCircle : refresh ? RefreshCw : dirty ? Save : Check} spin={saving} />
					</Button>
				</span>
			</Tooltip>
			<output className="sr-only">{label}</output>
		</>
	);
}

export interface EditorHeaderBarProps extends Omit<PublishSplitControlProps, "onViewPublished"> {
	version: "draft" | "published";
	saveStatus: SaveStatus;
	/** 저장하지 않은 변경이 있는지. */
	dirty: boolean;
	history: BodyHistory;
	settingsOpen: boolean;
	hasPreview: boolean;
	settingsButtonRef: RefObject<HTMLButtonElement | null>;
	/** 닫힌 원문 칸을 여는 단추(번역 글). 초안 편집과 발행본 보기 모두에 선다. */
	sourceControl?: ReactNode;
	/** 플러그인의 전체 화면 모드를 여는 단추들. 초안 편집에만 선다. */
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
 * 편집 판 좌상단 · 우상단의 모서리 막대(`EditorTopbar`). 글 제목과 발행 상태 · 발행 시각은 본문 도화지에 둔다.
 * - 초안 편집: 왼쪽에 `< 글 목록`, 오른쪽에 되돌리기 · 다시 실행 · 구분선 · 저장(상태 겸용) · (닫혔으면) 원문 칸 열기 · 미리보기 · 플러그인 전체 화면 모드 · 글 설정 · 발행 분할 버튼.
 * - 발행본 보기: 전용 읽기 막대로 전환해 `< 초안으로` · (닫혔으면) 원문 칸 열기 · 글 설정 · `이 버전으로 되돌리기` · `초안으로 돌아가기`만 표시한다.
 */
export function EditorHeaderBar({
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
	sourceControl,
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
	extraItems,
}: EditorHeaderBarProps) {
	const m = useMessages();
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
				actions={
					<>
						{sourceControl}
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

	const actionsNode = (
		<>
			<span className="contents @max-2xl:hidden">
				<HistoryButtons history={history} onUndo={onUndo} onRedo={onRedo} />
				<Divider orientation="vertical" />
			</span>
			<SaveControl
				status={saveStatus}
				dirty={dirty}
				isPersisted={isPersisted}
				actionPending={actionPending}
				onSave={onSave}
			/>
			{sourceControl}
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
			<PublishSplitControl
				status={status}
				hasPublished={hasPublished}
				isPersisted={isPersisted}
				dirty={dirty}
				actionPending={actionPending}
				onViewPublished={() => onVersionChange("published")}
				onPublish={onPublish}
				onRepublishNow={onRepublishNow}
				onUnpublish={onUnpublish}
				onRequestRevert={onRequestRevert}
				onDuplicate={onDuplicate}
				onRequestTrash={onRequestTrash}
				extraItems={extraItems}
			/>
		</>
	);

	return <EditorTopbar onBack={onBack} backLabel={m.editor.back} actions={actionsNode} />;
}
