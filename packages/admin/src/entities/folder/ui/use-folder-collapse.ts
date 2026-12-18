import { useState } from "react";
import type { Folder } from "../../../data/types.ts";
import { collapseFolders } from "../model/shelf.ts";

/** 표 · 선반 위에 서는 폴더 묶음: 상위 폴더로 항목, 지금 보이는 직속 하위 폴더, 접을 것이 있을 때의 토글. */
export interface FolderListing {
	inSubfolder: boolean;
	parentFolderId: string | null;
	folders: readonly Folder[];
	toggle?: FolderCollapseToggleState;
}

export interface FolderCollapseToggleState {
	/** 모든 직속 하위 폴더 수(`폴더 12개 모두 보기`). */
	total: number;
	expanded: boolean;
	onToggle: () => void;
}

/** 폴더마다 펼친 상태를 이 화면에 있는 동안 기억한다(브라우저에 저장하지 않는다). */
function useFolderCollapse(scopeId: string | null) {
	const [expandedIds, setExpandedIds] = useState<ReadonlySet<string>>(() => new Set());
	const key = scopeId ?? "";
	const toggle = () =>
		setExpandedIds((prev) => {
			const next = new Set(prev);
			if (next.has(key)) next.delete(key);
			else next.add(key);
			return next;
		});
	return { expanded: expandedIds.has(key), toggle };
}

/** 지금 폴더의 직속 하위 폴더(이름순)를 한도까지 보이고, 넘치면 `모두 보기`/`접기` 토글을 단다. */
export function useFolderListing(input: {
	scopeId: string | null;
	inSubfolder: boolean;
	parentFolderId: string | null;
	children: readonly Folder[];
	limit: number;
	keepId?: string | null;
}): FolderListing {
	const collapse = useFolderCollapse(input.scopeId);
	const { shown, toggle } = collapseFolders(input.children, input.limit, collapse.expanded, input.keepId);
	return {
		inSubfolder: input.inSubfolder,
		parentFolderId: input.parentFolderId,
		folders: shown,
		toggle: toggle
			? { total: input.children.length, expanded: collapse.expanded, onToggle: collapse.toggle }
			: undefined,
	};
}
