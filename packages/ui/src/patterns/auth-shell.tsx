import type { ReactNode } from "react";

export interface AuthShellProps {
	/** 카드 윗면 가장자리에 발을 딛고 앉는 마스코트(예: `MontiSignInMascot`). */
	perch?: ReactNode;
	/** 화면 읽기 프로그램에 읽힐 제목(예: `"Monti"`). */
	title: ReactNode;
	/** 세션 확인 중에는 카드와 폼을 보이지 않고 바탕 틀만 유지한다. */
	pending?: boolean;
	/** 카드 본문(로그인 폼 등). */
	children: ReactNode;
}

/**
 * 사이드바와 상태 줄이 없는 독립 인증 화면 뼈대.
 * 따뜻한 회색 틀(`frame`) 위에 마스코트가 윗면에 앉은 그림자 없는 둥근 흰 판(`block`)을 올린다.
 * 오류 배너가 뜰 때 마스코트가 위로 튀지 않도록 위쪽 기준으로 자리를 고정한다.
 */
export function AuthShell({ perch, title, pending = false, children }: AuthShellProps) {
	return (
		<div
			data-slot="auth-shell"
			data-monti-surface="frame"
			className="flex h-full min-h-0 w-full flex-1 flex-col overflow-y-auto bg-frame px-6 pt-12 pb-6 font-sans text-ink sm:pt-24"
		>
			{pending ? null : (
				<div data-slot="auth-shell-stack" className="mx-auto flex w-full max-w-96 flex-col items-center">
					{perch}
					<main
						data-slot="auth-shell-card"
						data-monti-surface="block"
						className="flex w-full flex-col gap-5 rounded-block bg-block p-8"
					>
						<h1 data-slot="auth-shell-title" className="sr-only">
							{title}
						</h1>
						{children}
					</main>
				</div>
			)}
		</div>
	);
}
