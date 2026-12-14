import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Button, Icon } from "../foundation.ts";

export interface EditorTopbarProps {
	/** 사이드바가 접혔을 때 맨 앞에 놓는 열기 버튼 등. */
	beforeBack?: ReactNode;
	/** 목록으로 돌아가는 버튼을 눌렀을 때. 없으면 버튼을 두지 않는다. */
	onBack?: () => void;
	/** 돌아가는 버튼의 글자(`글 목록`). */
	backLabel?: string;
	title?: ReactNode;
	/** 제목 옆 칸: 상태·판 통합 선택 등. */
	meta?: ReactNode;
	/** 오른쪽 끝: 저장 시각 · 미리보기 · 글 설정 · 발행하기. */
	actions?: ReactNode;
}

/**
 * 편집 화면 맨 위 줄. 선 없이 본문 바탕 위에 서고, 왼쪽에 사이드바 토글 · `< 글 목록` · 제목 · 판, 오른쪽 끝에 할 일 버튼들이 선다.
 */
export function EditorTopbar({ beforeBack, onBack, backLabel = "글 목록", title, meta, actions }: EditorTopbarProps) {
	return (
		<header
			data-slot="editor-topbar"
			className="flex h-13 flex-none items-center gap-2.5 bg-surface-1 px-4 font-sans text-ink"
		>
			{beforeBack}
			{onBack ? (
				<Button variant="quiet" size="md" iconOnly aria-label={backLabel} onClick={onBack}>
					<Icon icon={ChevronLeft} />
				</Button>
			) : null}
			{title === undefined ? null : (
				<h1 data-slot="editor-topbar-title" className="m-0 min-w-0 truncate font-semibold text-type-body">
					{title}
				</h1>
			)}
			{meta ? (
				<div data-slot="editor-topbar-meta" className="flex flex-none items-center">
					{meta}
				</div>
			) : null}
			{actions ? (
				<>
					<div className="min-w-0 flex-1" />
					<div data-slot="editor-topbar-actions" className="flex flex-none items-center gap-2">
						{actions}
					</div>
				</>
			) : null}
		</header>
	);
}
