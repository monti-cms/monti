import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Button, Icon } from "../foundation.ts";
import { cn } from "../lib/utils.ts";
import { CORNER_CAPSULE, cornerSurface, useEditorCorners } from "./editor-corners.ts";

export interface EditorTopbarProps {
	/** 목록으로 돌아가는 버튼을 눌렀을 때. 없으면 버튼을 두지 않는다. */
	onBack?: () => void;
	/** 돌아가는 버튼의 이름(`글 목록`). 화면에는 아이콘만 보인다. */
	backLabel?: string;
	/** 오른쪽 끝: 저장 시각 · 미리보기 · 글 설정 · 발행하기. */
	actions?: ReactNode;
	/** 묶음을 떠 있는 캡슐로 띄울지. 없으면 `EditorShell` 안에서는 본문 스크롤을 따르고, 밖에서는 띄우지 않는다. */
	floating?: boolean;
}

/**
 * 편집 판의 좌상단(`<` 돌아가기 버튼 하나)과 우상단(할 일 버튼들) 모서리에 서는 두 묶음. `EditorShell` 안에서는 본문 위에 겹쳐
 * 서고, 가운데는 비어 있어 아래의 글을 그대로 누르고 고를 수 있다. 밖에 따로 세우면 제 높이를 가진 한 줄이다.
 * 줄이 컨테이너(`@container`)라 안의 할 일 버튼이 줄 폭에 따라 줄어들 수 있다.
 */
export function EditorTopbar({ onBack, backLabel = "글 목록", actions, floating }: EditorTopbarProps) {
	const corners = useEditorCorners();
	const isFloating = floating ?? corners?.floating ?? false;
	const surface = cornerSurface(isFloating);
	return (
		<header
			data-slot="editor-topbar"
			data-floating={isFloating || undefined}
			className={cn(
				"@container flex items-start gap-2 p-2 font-sans text-ink",
				onBack ? "justify-between" : "justify-end",
				corners ? "pointer-events-none absolute inset-x-0 top-0 z-20" : "relative w-full",
			)}
		>
			{onBack ? (
				<div data-slot="editor-topbar-start" {...surface} className={cn(CORNER_CAPSULE, "flex-none")}>
					<Button variant="quiet" size="md" iconOnly aria-label={backLabel} onClick={onBack}>
						<Icon icon={ChevronLeft} />
					</Button>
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
