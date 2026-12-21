import type { ReactNode } from "react";
import { cn } from "../lib/utils.ts";

// 전체 화면 편집기의 뼈대: 틀(frame) 위 8px 안쪽에 흰 판(`block`)이 서고, 오른쪽에 글 설정 패널, 아래 틀 위에 상태 줄이 선다.
// 틀 바탕은 `WorkspaceShell` · `body`가 이미 칠하므로 여기서 다시 칠하지 않는다(`PageShell`과 같다).
// 판이 좁아지면 패널은 판을 밀지 않고 판 위 오른쪽에 떠서 선다(떠 있는 판의 모서리 · 그림자).

/** 패널이 판 위에 뜨기 시작하는 폭. 판 폭은 `@container`(판 줄)로 잰다. */
const SIDE_PANEL = {
	screen:
		"flex flex-none max-lg:absolute max-lg:inset-y-0 max-lg:end-0 max-lg:z-30 max-lg:max-w-[calc(100%-1rem)] max-lg:rounded-block max-lg:shadow-float",
	"board-5xl":
		"@max-5xl:absolute @max-5xl:inset-y-0 @max-5xl:end-0 @max-5xl:z-30 flex @max-5xl:max-w-[calc(100%-1rem)] flex-none @max-5xl:rounded-block @max-5xl:shadow-float",
	"board-4xl":
		"@max-4xl:absolute @max-4xl:inset-y-0 @max-4xl:end-0 @max-4xl:z-30 flex @max-4xl:max-w-[calc(100%-1rem)] flex-none @max-4xl:rounded-block @max-4xl:shadow-float",
} as const;

export interface EditorShellProps {
	/** 흰 판 안: 상단바(`EditorTopbar`)와 본문(도화지 · 원문 칸 · 빈 상태). */
	children: ReactNode;
	/** 판 오른쪽 패널(글 설정 `FloatingPanel`). */
	sidePanel?: ReactNode;
	/**
	 * 패널이 판을 밀지 않고 위에 뜨기 시작하는 폭. `screen`(기본)은 창이 `lg`보다 좁을 때,
	 * `board-5xl` · `board-4xl`은 판 줄이 `5xl` · `4xl`보다 좁을 때다. 상단바에 단추가 더 서는 화면(번역 글)이 더 일찍 띄운다.
	 */
	sidePanelOverlay?: keyof typeof SIDE_PANEL;
	/** 판 아래 틀 위의 상태 줄(`StatusBar`). 없으면 판이 아래 8px 여백까지 내려온다. */
	statusBar?: ReactNode;
	/** 판 아래 여백을 두지 않는다. 상태 줄을 이 틀 밖(바로 아래)에 따로 세울 때 쓴다. */
	flushBottom?: boolean;
}

/** 편집기 · 편집기의 로딩 · 빈 상태 · 미번역 글이 함께 쓰는 화면 뼈대. */
export function EditorShell({
	children,
	sidePanel,
	sidePanelOverlay = "screen",
	statusBar,
	flushBottom = false,
}: EditorShellProps) {
	return (
		<div
			data-slot="editor-shell"
			className={cn("flex h-full min-h-0 flex-1 flex-col px-2 pt-2", statusBar || flushBottom ? "pb-0" : "pb-2")}
		>
			<div className="@container relative flex min-h-0 min-w-0 flex-1 gap-2">
				<div
					data-slot="editor-shell-main"
					data-monti-surface="block"
					className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-block bg-block"
				>
					{children}
				</div>
				{sidePanel ? (
					<div data-slot="editor-shell-side-panel" className={SIDE_PANEL[sidePanelOverlay]}>
						{sidePanel}
					</div>
				) : null}
			</div>
			{statusBar}
		</div>
	);
}
