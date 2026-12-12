import { Button, Icon } from "@monti-cms/shared-ui";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";

export interface EditorTopbarProps {
	/** 뒤로 버튼을 눌렀을 때. 없으면 버튼을 두지 않는다. */
	onBack?: () => void;
	backLabel?: string;
	title?: ReactNode;
	/** 제목 옆 칸: 발행 상태 · 언어 · 판 고르기. */
	meta?: ReactNode;
	/** 오른쪽 끝 버튼들: 미리보기 · 발행 · 패널 열고 닫기. */
	actions?: ReactNode;
}

/** 편집 화면 맨 위 줄: 왼쪽에 뒤로 · 제목 · 상태 칸, 오른쪽 끝에 할 일 버튼들. */
export function EditorTopbar({ onBack, backLabel = "목록으로", title, meta, actions }: EditorTopbarProps) {
	return (
		<header
			data-slot="editor-topbar"
			className="flex h-12 flex-none items-center gap-3 border-divider border-b bg-surface-0 px-4 font-sans text-ink"
		>
			{onBack ? (
				<Button variant="quiet" size="sm" iconOnly aria-label={backLabel} onClick={onBack}>
					<Icon icon={ArrowLeft} />
				</Button>
			) : null}
			{title === undefined ? null : (
				<h1 data-slot="editor-topbar-title" className="m-0 min-w-0 truncate font-semibold text-type-body">
					{title}
				</h1>
			)}
			{meta ? (
				<div data-slot="editor-topbar-meta" className="flex flex-none items-center gap-2">
					{meta}
				</div>
			) : null}
			{actions ? (
				<div data-slot="editor-topbar-actions" className="ms-auto flex flex-none items-center gap-2">
					{actions}
				</div>
			) : null}
		</header>
	);
}
