import { Branch, Button, Dialog, Field, Icon, Input, Menu, MenuItem, MenuSeparator, PopoverItem } from "@monti-cms/ui";
import { Check, ChevronDown, Folder as FolderIcon, FolderRoot } from "lucide-react";
import { type FormEvent, type KeyboardEvent, useId, useState } from "react";
import type { Folder } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { isComposingKey } from "../../../shared/lib/keyboard.ts";
import { FOLDER_TREE_OFFSET, type FolderTreeRow as FolderTreeRowData, flattenFolderTree } from "../model/tree.ts";

/** 열린 폴더 창. 새 폴더는 창을 연 순간의 상위 폴더를 담는다. */
export type FolderDialogState = { mode: "create"; parentId: string | null } | { mode: "rename"; folder: Folder };

export interface FolderDialogProps {
	state: FolderDialogState | null;
	pending: boolean;
	serverError: string | null;
	onClose: () => void;
	onSubmit: (name: string) => void;
	/** 이름을 고치면 서버 오류를 지운다. */
	onClearError: () => void;
}

/** 새 폴더 생성 · 폴더 이름 변경 공통 대화상자(글 목록 · 미디어 공용). 열 때마다 안쪽 폼을 새로 마운트한다. */
export function FolderDialog({ state, pending, serverError, onClose, onSubmit, onClearError }: FolderDialogProps) {
	const m = useMessages();
	const formId = useId();
	const open = state !== null;
	const [openCount, setOpenCount] = useState(0);
	const [wasOpen, setWasOpen] = useState(open);
	if (wasOpen !== open) {
		setWasOpen(open);
		if (open) setOpenCount((count) => count + 1);
	}
	const isRename = state?.mode === "rename";

	return (
		<Dialog
			open={open}
			onOpenChange={(next) => {
				if (!next && !pending) onClose();
			}}
			title={isRename ? m.list.renameFolderTitle : m.list.newFolderTitle}
			actions={
				<>
					<Button variant="quiet" disabled={pending} onClick={onClose}>
						{m.cancel}
					</Button>
					<Button type="submit" form={formId} variant="primary" disabled={pending} loading={pending}>
						{isRename ? m.list.folderSave : m.list.folderCreate}
					</Button>
				</>
			}
		>
			<FolderNameForm
				key={openCount}
				formId={formId}
				initialName={state?.mode === "rename" ? state.folder.name : ""}
				pending={pending}
				serverError={serverError}
				onSubmit={onSubmit}
				onClearError={onClearError}
			/>
		</Dialog>
	);
}

function FolderNameForm({
	formId,
	initialName,
	pending,
	serverError,
	onSubmit,
	onClearError,
}: {
	formId: string;
	initialName: string;
	pending: boolean;
	serverError: string | null;
	onSubmit: (name: string) => void;
	onClearError: () => void;
}) {
	const m = useMessages();
	const [name, setName] = useState(initialName);
	const [clientError, setClientError] = useState<string | null>(null);

	const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		if (pending) return;
		const trimmed = name.trim();
		if (trimmed.length === 0) {
			setClientError(m.list.folderEmptyError);
			return;
		}
		setClientError(null);
		onSubmit(trimmed);
	};

	const handleFormKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
		if (event.key === "Enter" && isComposingKey(event)) {
			event.preventDefault();
		}
	};

	const error = clientError ?? serverError;

	return (
		<form id={formId} onSubmit={handleSubmit} onKeyDown={handleFormKeyDown}>
			<Field label={m.list.folderName} error={error ?? undefined}>
				<Input
					size="md"
					value={name}
					onChange={(event) => {
						setName(event.target.value);
						if (clientError) setClientError(null);
						if (serverError) onClearError();
					}}
					placeholder={m.list.folderNamePlaceholder}
					disabled={pending}
					autoFocus
				/>
			</Field>
		</form>
	);
}

/** 트리 드롭다운 · 이동 창의 폴더 한 줄 안쪽(깊이 들여쓰기 · 아이콘 · 이름 · 깊은 폴더의 상위 이름). */
function FolderTreeLabel({ row: { folder, depth, parentName }, fill }: { row: FolderTreeRowData; fill: boolean }) {
	const offset = FOLDER_TREE_OFFSET[Math.min(depth, FOLDER_TREE_OFFSET.length - 1)] ?? "";
	const label = (
		<>
			<span className="shrink-0 text-ink-soft">
				<Icon icon={FolderIcon} size="sm" />
			</span>
			<span className={fill ? "min-w-0 truncate" : "max-w-52 truncate"} title={folder.name}>
				{folder.name}
			</span>
			{depth >= FOLDER_TREE_OFFSET.length && parentName ? (
				<span className="max-w-24 shrink-0 truncate text-ink-soft text-type-caption" title={parentName}>
					{parentName}
				</span>
			) : null}
		</>
	);
	if (depth === 0) return <span className="flex min-w-0 flex-1 items-center gap-2">{label}</span>;
	return (
		<span className={`flex min-w-0 flex-1 ${offset}`}>
			<Branch variant="tree">{label}</Branch>
		</span>
	);
}

export interface FolderTreeMenuItemsProps {
	folders: readonly Folder[];
	/** 체크 표시를 보여 줄 현재 폴더(`undefined`면 체크 열을 숨긴다). */
	selectedFolderId?: string | null;
	onSelect: (folderId: string | null) => void;
}

/** `Menu` 안에서 최상위와 계층형 폴더 트리를 그려 주는 공용 항목 묶음. */
export function FolderTreeMenuItems({ folders, selectedFolderId, onSelect }: FolderTreeMenuItemsProps) {
	const m = useMessages();
	const orderedFolders = flattenFolderTree(folders);
	const showCheck = selectedFolderId !== undefined;
	return (
		<>
			<MenuItem onClick={() => onSelect(null)}>
				<span className="text-ink-soft">
					<Icon icon={FolderRoot} size="sm" />
				</span>
				<span className="flex-1">{m.list.folderRoot}</span>
				{showCheck ? (
					<span className="inline-flex w-4 shrink-0 justify-end">
						{selectedFolderId === null ? <Icon icon={Check} size="sm" /> : null}
					</span>
				) : null}
			</MenuItem>
			{orderedFolders.length > 0 ? <MenuSeparator /> : null}
			{orderedFolders.map((row) => (
				<MenuItem key={row.folder.id} onClick={() => onSelect(row.folder.id)}>
					<FolderTreeLabel row={row} fill={false} />
					{showCheck ? (
						<span className="inline-flex w-4 shrink-0 justify-end">
							{row.folder.id === selectedFolderId ? <Icon icon={Check} size="sm" /> : null}
						</span>
					) : null}
				</MenuItem>
			))}
		</>
	);
}

export function BulkMoveFolderMenu({
	folders,
	pending,
	onSelect,
}: {
	folders: readonly Folder[];
	pending: boolean;
	onSelect: (folderId: string | null) => void;
}) {
	const m = useMessages();
	return (
		<Menu
			trigger={
				<Button variant="quiet" size="md" disabled={pending}>
					<span>{m.list.bulk.move}</span>
					<Icon icon={ChevronDown} size="sm" />
				</Button>
			}
		>
			<FolderTreeMenuItems folders={folders} onSelect={onSelect} />
		</Menu>
	);
}

export interface MoveFolderDialogProps {
	open: boolean;
	folders: readonly Folder[];
	currentFolderId: string | null;
	/** 선택할 수 없는 폴더 id 집합(폴더 이동 시 자기 자신 및 하위 폴더). */
	disabledFolderIds?: ReadonlySet<string>;
	pending: boolean;
	onClose: () => void;
	onSelect: (folderId: string | null) => void;
}

/** 단건 항목 · 폴더의 이동 대상 선택 공통 대화상자. */
export function MoveFolderDialog({
	open,
	folders,
	currentFolderId,
	disabledFolderIds,
	pending,
	onClose,
	onSelect,
}: MoveFolderDialogProps) {
	const m = useMessages();
	const orderedFolders = flattenFolderTree(folders);
	return (
		<Dialog
			open={open}
			onOpenChange={(next) => {
				if (!next && !pending) onClose();
			}}
			title={m.list.bulk.move}
			actions={
				<Button variant="quiet" disabled={pending} onClick={onClose}>
					{m.cancel}
				</Button>
			}
		>
			<div className="flex flex-col gap-0.5">
				<PopoverItem disabled={pending || currentFolderId === null} onClick={() => onSelect(null)}>
					<span className="shrink-0 text-ink-soft">
						<Icon icon={FolderRoot} size="sm" />
					</span>
					<span className="min-w-0 flex-1 truncate">{m.list.folderRoot}</span>
				</PopoverItem>
				{orderedFolders.map((row) => {
					const isDisabled =
						pending || currentFolderId === row.folder.id || Boolean(disabledFolderIds?.has(row.folder.id));
					return (
						<PopoverItem key={row.folder.id} disabled={isDisabled} onClick={() => onSelect(row.folder.id)}>
							<FolderTreeLabel row={row} fill />
						</PopoverItem>
					);
				})}
			</div>
		</Dialog>
	);
}
