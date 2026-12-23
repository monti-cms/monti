import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Button, Icon } from "../foundation.ts";
import { cn } from "../lib/utils.ts";
import { CORNER_CAPSULE, cornerSurface, useEditorCorners } from "./editor-corners.ts";

export interface EditorTopbarProps {
	/** 목록으로 돌아가는 버튼을 눌렀을 때. 없으면 버튼을 두지 않는다. */
	onBack?: () => void;
	/** 돌아가는 버튼의 글자(`글 목록`). */
	backLabel?: string;
	title?: ReactNode;
	/** 제목 옆 칸: 상태·판 통합 선택 등. */
	meta?: ReactNode;
	/** 오른쪽 끝: 저장 시각 · 미리보기 · 글 설정 · 발행하기. */
	actions?: ReactNode;
	/** 묶음을 떠 있는 캡슐로 띄울지. 없으면 `EditorShell` 안에서는 본문 스크롤을 따르고, 밖에서는 띄우지 않는다. */
	floating?: boolean;
	/** 글 제목을 숨길지. 없으면 `EditorShell` 안에서는 본문 제목이 보이는 동안 숨기고, 밖에서는 숨기지 않는다. */
	titleHidden?: boolean;
}

/**
 * 편집 판의 좌상단(`< 글 목록` · 제목 · 상태)과 우상단(할 일 버튼들) 모서리에 서는 두 묶음. `EditorShell` 안에서는 본문 위에 겹쳐
 * 서고, 가운데는 비어 있어 아래의 글을 그대로 누르고 고를 수 있다. 밖에 따로 세우면 제 높이를 가진 한 줄이다.
 * 줄이 컨테이너(`@container`)라 안의 할 일 버튼이 줄 폭에 따라 줄어들 수 있고, 좁아져도 드러난 제목은 48px 아래로 줄지 않는다.
 */
export function EditorTopbar({
	onBack,
	backLabel = "글 목록",
	title,
	meta,
	actions,
	floating,
	titleHidden,
}: EditorTopbarProps) {
	const corners = useEditorCorners();
	const isFloating = floating ?? corners?.floating ?? false;
	const isTitleHidden = titleHidden ?? corners?.titleHidden ?? false;
	const showTitle = title != null && !isTitleHidden;
	const hasStart = Boolean(onBack || showTitle || meta);
	const surface = cornerSurface(isFloating);
	return (
		<header
			data-slot="editor-topbar"
			data-floating={isFloating || undefined}
			className={cn(
				"@container flex items-start gap-2 p-2 font-sans text-ink",
				hasStart ? "justify-between" : "justify-end",
				corners ? "pointer-events-none absolute inset-x-0 top-0 z-20" : "relative w-full",
			)}
		>
			{hasStart ? (
				<div
					data-slot="editor-topbar-start"
					{...surface}
					style={{ maxWidth: corners?.startMax }}
					// 끝이 글이면 둥근 모서리에서 떨어지게 12px, 버튼뿐이면 사방 4px이다.
					className={cn(CORNER_CAPSULE, "min-h-10 min-w-0 gap-2", !onBack && "ps-3", (showTitle || meta) && "pe-3")}
				>
					{onBack ? (
						<Button variant="quiet" size="md" iconOnly aria-label={backLabel} onClick={onBack}>
							<Icon icon={ChevronLeft} />
						</Button>
					) : null}
					{showTitle ? (
						// 자리가 모자라면 제목이 48px까지 먼저 줄고, 그다음에 `meta`가 준다.
						<h1
							data-slot="editor-topbar-title"
							className="m-0 min-w-12 shrink-999 truncate font-semibold text-type-body"
						>
							{title}
						</h1>
					) : null}
					{meta ? (
						<div data-slot="editor-topbar-meta" className="flex min-w-0 items-center">
							{meta}
						</div>
					) : null}
				</div>
			) : null}
			{actions ? (
				<div data-slot="editor-topbar-actions" {...surface} className={cn(CORNER_CAPSULE, "flex-none gap-1.5")}>
					{actions}
				</div>
			) : null}
		</header>
	);
}
