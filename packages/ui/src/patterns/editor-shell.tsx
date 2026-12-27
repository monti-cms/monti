import type { ReactNode } from "react";
import { SurfaceProvider } from "../lib/surface.tsx";
import { cn } from "../lib/utils.ts";
import { EditorCornersContext, useMeasuredCorners } from "./editor-corners.ts";
import { useShellGutter } from "./page-shell.tsx";

// 전체 화면 편집기의 뼈대: 틀(frame) 위 8px 안쪽에 흰 판(`block`)이 서고, 오른쪽에 글 설정 패널, 아래 틀 위에 상태 줄이 선다.
// 틀 바탕은 `WorkspaceShell` · `body`가 이미 칠하므로 여기서 다시 칠하지 않는다(`PageShell`과 같다).
// 본문(도화지 · 원문 칸)은 판 맨 위부터 전체 높이를 쓰고, 상단 막대와 원문 머리는 판 모서리에 겹쳐 선다(`editor-corners.ts`).
// 판 줄이 `5xl`(1024px)보다 좁아지면 패널은 판을 밀지 않고 판 위 오른쪽에 떠서 선다(떠 있는 판의 모서리 · 그림자).

export interface EditorShellProps {
	/** 흰 판 안: 모서리 막대(`EditorTopbar`)와 본문(도화지 · 원문 칸 · 빈 상태). */
	children: ReactNode;
	/** 판 오른쪽 패널(글 설정 `FloatingPanel`). */
	sidePanel?: ReactNode;
	/** 좁아져도 패널이 판 위에 뜨지 않고 늘 판 옆에 선다(더 좁아지면 줄의 3분의 1까지 줄어든다). 패널에서 고른 것을 판에 펼쳐 둘 다 봐야 하는 화면(발행 이력)에 쓴다. */
	sidePanelBeside?: boolean;
	/** 판 아래 틀 위의 상태 줄(`StatusBar`). 없으면 판이 아래 8px 여백까지 내려온다. */
	statusBar?: ReactNode;
	/** 판 아래 여백을 두지 않는다. 상태 줄을 이 틀 밖(바로 아래)에 따로 세울 때 쓴다. */
	flushBottom?: boolean;
}

/** 편집기 · 편집기의 로딩 · 빈 상태 · 미번역 글이 함께 쓰는 화면 뼈대. */
export function EditorShell({
	children,
	sidePanel,
	sidePanelBeside = false,
	statusBar,
	flushBottom = false,
}: EditorShellProps) {
	const gutter = useShellGutter();
	const [main, corners] = useMeasuredCorners();
	return (
		<div
			data-slot="editor-shell"
			className={cn("flex h-full min-h-0 flex-1 flex-col pt-2", gutter, statusBar || flushBottom ? "pb-0" : "pb-2")}
		>
			<div className="@container relative flex min-h-0 min-w-0 flex-1 gap-2">
				<div
					ref={main}
					data-slot="editor-shell-main"
					data-monti-surface="block"
					className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-block bg-block"
				>
					<SurfaceProvider value="block">
						<EditorCornersContext value={corners}>{children}</EditorCornersContext>
					</SurfaceProvider>
				</div>
				{sidePanel ? (
					<div
						data-slot="editor-shell-side-panel"
						className={cn(
							"flex flex-none",
							sidePanelBeside
								? "@max-3xl:max-w-1/3"
								: "@max-5xl:absolute @max-5xl:inset-y-0 @max-5xl:end-0 @max-5xl:z-30 @max-5xl:max-w-[calc(100%-1rem)] @max-5xl:rounded-block @max-5xl:shadow-float",
						)}
					>
						{sidePanel}
					</div>
				) : null}
			</div>
			{statusBar}
		</div>
	);
}
