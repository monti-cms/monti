import { Button, Icon } from "@monti-cms/shared-ui";
import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";

export interface EditorTopbarProps {
	/** 목록으로 돌아가는 버튼을 눌렀을 때. 없으면 버튼을 두지 않는다. */
	onBack?: () => void;
	/** 돌아가는 버튼의 글자(`글 목록`). */
	backLabel?: string;
	title?: ReactNode;
	/** 제목 옆 칸: 판 고르기(`초안 ∨`). */
	meta?: ReactNode;
	/** 오른쪽 끝: 저장 시각 · 저장 · 미리보기 · 발행하기 · 글 설정 · Monti 알약. */
	actions?: ReactNode;
}

/**
 * 편집 화면 맨 위 줄. 선 없이 본문 바탕 위에 서고, 왼쪽에 `< 글 목록` · 제목 · 판, 오른쪽 끝에 할 일 버튼들이 선다.
 */
export function EditorTopbar({ onBack, backLabel = "글 목록", title, meta, actions }: EditorTopbarProps) {
	return (
		<header
			data-slot="editor-topbar"
			className="flex h-14 flex-none items-center gap-2 bg-surface-0 ps-3 pe-3 font-sans text-ink"
		>
			{onBack ? (
				<Button variant="quiet" size="sm" onClick={onBack}>
					<Icon icon={ChevronLeft} />
					{backLabel}
				</Button>
			) : null}
			{title === undefined ? null : (
				<h1 data-slot="editor-topbar-title" className="m-0 ms-2 min-w-0 truncate font-semibold text-type-body">
					{title}
				</h1>
			)}
			{meta ? (
				<div data-slot="editor-topbar-meta" className="flex flex-none items-center">
					{meta}
				</div>
			) : null}
			{actions ? (
				<div data-slot="editor-topbar-actions" className="ms-auto flex flex-none items-center gap-1.5">
					{actions}
				</div>
			) : null}
		</header>
	);
}
