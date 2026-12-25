import type { ReactNode } from "react";

export interface AuthShellProps {
	/** 상단 브랜드 마크(예: `MontiEyes`). */
	mark?: ReactNode;
	/** 카드 제목(예: `"Monti"`). */
	title: ReactNode;
	/** 세션 확인 중에는 카드와 폼을 보이지 않고 바탕 틀만 유지한다. */
	pending?: boolean;
	/** 카드 본문(로그인 폼 등). */
	children: ReactNode;
}

/**
 * 사이드바와 상태 줄이 없는 독립 인증 화면 뼈대.
 * 따뜻한 회색 틀(`frame`) 한가운데에 그림자 없는 둥근 흰 판(`block`)을 올린다.
 */
export function AuthShell({ mark, title, pending = false, children }: AuthShellProps) {
	return (
		<div
			data-slot="auth-shell"
			data-monti-surface="frame"
			className="flex h-full min-h-0 w-full flex-1 overflow-y-auto bg-frame p-6 font-sans text-ink"
		>
			{pending ? null : (
				<main
					data-slot="auth-shell-card"
					data-monti-surface="block"
					className="m-auto flex w-full max-w-96 flex-col gap-6 rounded-block bg-block p-8"
				>
					<header data-slot="auth-shell-header" className="flex flex-col items-center gap-3 text-center">
						{mark}
						<h1 data-slot="auth-shell-title" className="m-0 text-type-title">
							{title}
						</h1>
					</header>
					{children}
				</main>
			)}
		</div>
	);
}
