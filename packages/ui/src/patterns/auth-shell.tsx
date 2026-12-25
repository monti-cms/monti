import type { ReactNode } from "react";

export interface AuthShellProps {
	/** 카드 윗면 가장자리에 발을 딛고 앉는 마스코트(예: `MontiSignInMascot`). */
	perch?: ReactNode;
	/** 화면 읽기 프로그램에 읽힐 제목(예: `"Monti"`). */
	title: ReactNode;
	/** 화면 하단 중앙에 놓이는 버전 등 바닥글(예: `"Monti v0.2.0"`). */
	footer?: ReactNode;
	/** 세션 확인 중에는 카드와 폼을 보이지 않고 바탕 틀만 유지한다. */
	pending?: boolean;
	/** 카드 본문(로그인 폼 등). */
	children: ReactNode;
}

/**
 * 사이드바와 상태 줄이 없는 독립 인증 화면 뼈대.
 * 따뜻한 회색 틀(`frame`)의 시각 중앙에 마스코트가 윗면에 앉은 그림자 없는 둥근 흰 판(`block`)을 올린다.
 * 상단 스페이서를 뷰포트 높이 기준으로 고정해 오류 배너가 떠도 마스코트가 위로 튀지 않는다.
 */
export function AuthShell({ perch, title, footer, pending = false, children }: AuthShellProps) {
	return (
		<div
			data-slot="auth-shell"
			data-monti-surface="frame"
			className="flex h-full min-h-0 w-full flex-1 flex-col overflow-y-auto bg-frame px-6 pb-6 font-sans text-ink"
		>
			{pending ? null : (
				<>
					<div className="flex flex-1 flex-col items-center">
						<div aria-hidden="true" className="h-[clamp(1.5rem,calc(46dvh-13rem),32rem)] w-full flex-none" />
						<div data-slot="auth-shell-stack" className="flex w-full max-w-96 flex-col items-center">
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
					</div>
					{footer ? (
						<footer data-slot="auth-shell-footer" className="pt-8 text-center text-ink-soft/55 text-type-caption">
							{footer}
						</footer>
					) : null}
				</>
			)}
		</div>
	);
}
