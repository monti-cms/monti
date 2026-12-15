import { HeaderCrumbButton, Icon, Menu, MenuItem } from "@monti-cms/ui";
import { ChevronDown, ChevronRight, Folder as FolderIcon } from "lucide-react";
import type { ReactElement } from "react";
import type { Folder } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { FolderTreeMenuItems } from "./folder-dialogs.tsx";

export interface FolderHeaderTitleProps {
	rootLabel: string;
	folders: readonly Folder[];
	currentFolderId: string | null;
	breadcrumbs: readonly Folder[];
	isSearchingInFolder?: boolean;
	onSelectFolder: (folderId: string | null) => void;
}

const trimCrumb = (name: string) => (name.length > 24 ? `${name.slice(0, 24).trimEnd()}…` : name);

/**
 * 글 목록 · 미디어 헤더 공통 제목 + 인라인 폴더 드롭다운(`글 ▾` / `글 › 안내 ▾`, `미디어 ▾` / `미디어 › 표지 ▾`).
 */
export function FolderHeaderTitle({
	rootLabel,
	folders,
	currentFolderId,
	breadcrumbs,
	isSearchingInFolder = false,
	onSelectFolder,
}: FolderHeaderTitleProps) {
	const m = useMessages();
	const lastCrumb = breadcrumbs.at(-1);
	const singleParentCrumb = breadcrumbs.length === 2 ? breadcrumbs[0] : undefined;
	const hiddenAncestors = breadcrumbs.length >= 3 ? breadcrumbs.slice(0, -1) : [];

	const renderFolderJumpMenu = (trigger: ReactElement) => (
		<Menu align="start" trigger={trigger}>
			<FolderTreeMenuItems folders={folders} selectedFolderId={currentFolderId} onSelect={onSelectFolder} />
		</Menu>
	);

	if (!lastCrumb || isSearchingInFolder) {
		if (folders.length === 0) return <>{rootLabel}</>;
		return renderFolderJumpMenu(
			<HeaderCrumbButton variant="title">
				<span className="truncate">{rootLabel}</span>
				<span aria-hidden="true" className="shrink-0 text-ink-soft">
					<Icon icon={ChevronDown} size="sm" />
				</span>
			</HeaderCrumbButton>,
		);
	}

	return (
		<span className="inline-flex h-7 min-w-0 max-w-full items-center gap-0.5">
			<span className="shrink-0">
				<HeaderCrumbButton flushStart onClick={() => onSelectFolder(null)}>
					{rootLabel}
				</HeaderCrumbButton>
			</span>
			{singleParentCrumb ? (
				<span className="inline-flex min-w-0 shrink items-center gap-0.5 text-ink-soft">
					<Icon icon={ChevronRight} size="sm" />
					<HeaderCrumbButton onClick={() => onSelectFolder(singleParentCrumb.id)}>
						<span className="max-w-44 truncate" title={singleParentCrumb.name}>
							{trimCrumb(singleParentCrumb.name)}
						</span>
					</HeaderCrumbButton>
				</span>
			) : null}
			{hiddenAncestors.length > 0 ? (
				<span className="inline-flex shrink-0 items-center gap-0.5 text-ink-soft">
					<Icon icon={ChevronRight} size="sm" />
					<Menu align="start" trigger={<HeaderCrumbButton aria-label={m.list.breadcrumbMore}>…</HeaderCrumbButton>}>
						{hiddenAncestors.map((crumb) => (
							<MenuItem key={crumb.id} onClick={() => onSelectFolder(crumb.id)}>
								<span className="text-ink-soft">
									<Icon icon={FolderIcon} size="sm" />
								</span>
								<span className="max-w-52 truncate">{crumb.name}</span>
							</MenuItem>
						))}
					</Menu>
				</span>
			) : null}
			<span aria-hidden="true" className="shrink-0 text-ink-soft">
				<Icon icon={ChevronRight} size="sm" />
			</span>
			<span className="flex min-w-0 max-w-full items-center ps-1">
				{renderFolderJumpMenu(
					<HeaderCrumbButton variant="title" title={lastCrumb.name}>
						<span className="min-w-0 max-w-md truncate">{trimCrumb(lastCrumb.name)}</span>
						<span aria-hidden="true" className="shrink-0 text-ink-soft">
							<Icon icon={ChevronDown} size="sm" />
						</span>
					</HeaderCrumbButton>,
				)}
			</span>
		</span>
	);
}
