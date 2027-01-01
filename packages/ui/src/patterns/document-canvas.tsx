import type { ReactNode } from "react";
import { cn } from "../lib/utils.ts";

// 글 한 편을 그리는 공용 도화지. 편집기 · 원문 칸 · 읽기 화면이 모두 이 틀 하나로 위아래 여백, 좌우 여백,
// 본문 폭(`max-w-2xl`, 672px), 제목과 본문을 나누는 옅은 선을 같이 쓴다.
// 좁은 칸의 좌우 여백은 왼쪽 여백에 무엇이 서는지(`gutter`)로 정한다:
// - `handle`(편집기 · 읽기): 좌우 56px. 편집기의 `[+][⋮⋮]` 손잡이가 왼쪽 여백 안에 서고, 글이 칸 가운데에 온다.
// - `source`(원문 칸): 왼쪽 96px · 오른쪽 32px. 원문 상태 · 단추(`SourceMargin` 76px + 사이 10px + 바깥 10px)가 왼쪽 여백에 선다.
// 칸이 본문 폭 + 양쪽 96px(54rem)보다 넓으면 둘 다 좌우 96px이다.
// 위는 64px이라 맨 위에서 모서리 막대(`EditorTopbar`, 바깥 8px + 높이 40px) 아래로 16px 떨어져 제목이 선다. 아래는 48px이고, `SourceSplit`이 아래에 막대(`floatingBar`, 바닥 16px + 높이 44px)를 띄우는 동안은 80px로 늘려,
// 맨 아래까지 내려도 마지막 블록이 막대에 가리지 않는다.

const GUTTER = {
	handle: "px-14 @[54rem]:px-24",
	source: "ps-24 pe-8 @[54rem]:px-24",
} as const;

export interface DocumentCanvasProps {
	/** 좁은 칸에서 왼쪽 여백에 서는 것: 편집기 손잡이(`handle`, 기본)나 원문 상태 · 단추(`source`). */
	gutter?: keyof typeof GUTTER;
	/** 제목 위에 놓이는 알림(원문 조회 실패 `다시 시도` 등). */
	banner?: ReactNode;
	/** 제목 바로 위에 서는 조용한 메타 줄(편집기는 발행 상태 · 발행 시각, 원문 칸은 원문 언어). 나란히 선 두 칸이 모두 주거나 모두 안 주면 제목 높이가 같다. 제목 첫 줄 여백(`titleGutter`)은 제목 자체에 맞춰진다. */
	meta?: ReactNode;
	/** 제목 자리(편집기는 `Textarea variant="title"`, 읽기·원문은 `<h1>`). */
	title: ReactNode;
	/** 제목 첫 줄 왼쪽 여백에 서는 상태·단추(`SourceMargin` 등). 본문 폭과 자리를 밀지 않는다. */
	titleGutter?: ReactNode;
	/** 본문 자리(`BodyEditor`)와 그 여백 오버레이. */
	children?: ReactNode;
	/** 본문을 제목 구분선 아래 남은 판의 가로 · 세로 가운데에 놓는다. 본문 대신 서는 안내(`EmptyState`)에 쓴다. */
	centered?: boolean;
}

/** 알림 · 메타 · 제목 · 본문을 672px 본문 폭에 세로로 쌓는다. 제목 여백(`titleGutter`)은 제목 첫 줄(40px) 가운데, 제목 왼쪽 10px에 선다. */
export function DocumentCanvas({
	gutter = "handle",
	banner,
	meta,
	title,
	titleGutter,
	children,
	centered = false,
}: DocumentCanvasProps) {
	return (
		<div data-slot="document-canvas" className={cn("@container flex justify-center", centered && "flex-1")}>
			<div
				className={cn(
					"flex w-full min-w-0 justify-center",
					// 가운데에 놓을 때는 구분선과 본문 사이(8 + 20px)만큼만 아래를 비워 위아래가 같다.
					centered ? "pb-7" : "in-data-[floating-bar]:pb-20 pb-12",
					meta ? "pt-14" : "pt-16",
					GUTTER[gutter],
				)}
			>
				<div className="flex w-full min-w-0 max-w-2xl flex-col gap-5">
					{banner}
					<div data-slot="document-canvas-title" className="group/title relative mb-2 border-line-soft border-b pb-5">
						{meta ? (
							<div
								data-slot="document-canvas-meta"
								className="mb-1.5 flex items-center gap-1.5 text-ink-soft text-type-caption"
							>
								{meta}
							</div>
						) : null}
						<div className="relative">
							{titleGutter ? (
								// 40px은 `text-type-prose-h1`의 한 줄 높이라, 여백의 단추가 제목 첫 줄 가운데에 선다.
								<div
									data-slot="document-canvas-title-gutter"
									className="absolute end-full top-0 me-2.5 flex h-10 items-center justify-end"
								>
									{titleGutter}
								</div>
							) : null}
							{title}
						</div>
					</div>
					{centered ? <div className="flex flex-1 items-center justify-center">{children}</div> : children}
				</div>
			</div>
		</div>
	);
}
