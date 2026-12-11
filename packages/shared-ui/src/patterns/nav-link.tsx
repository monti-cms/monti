import type { ReactNode } from "react";

export interface NavLinkProps {
	/** 행의 이름. 이름표라 줄을 바꾼다(사이드바의 폭은 쓰는 사람이 정한다). */
	label: string;
	/** 이름 앞의 16px 아이콘. */
	icon?: ReactNode;
	/** 끝의 mono 값(개수, 식별자). 모든 행의 끝이 한 세로줄에서 끝난다. */
	end?: ReactNode;
	/** 끝의 값이 무엇을 세는지 말하는 sans 말("실패"). */
	endLabel?: string;
	/** 처리할 것이 있는 개수(`warning`). */
	endTone?: "warning";
	/** 저장하지 않은 변경이 있는 행: 이름 뒤 6px의 점. */
	dot?: boolean;
	/** 점의 이름(화면 읽기). */
	dotLabel?: string;
	/** 지금 있는 곳(`aria-current="page"`). */
	current?: boolean;
	href?: string;
	onSelect?: () => void;
	/** `page`: 종이 위(설정의 탭 목록). `sidebar`: 도구 바탕의 사이드바. 모양과 높이는 같고 바탕만 따른다. */
	place?: "page" | "sidebar";
	/** 폴더 행의 깊이(1부터 4까지): 28px, 13px, 한 단계마다 12px 더 들어간다. */
	depth?: 1 | 2 | 3 | 4;
	/** 레일: 이름과 끝 값을 숨기고 아이콘만(툴팁이 말한다). */
	iconOnly?: boolean;
}

/**
 * 내비게이션 행 하나: 32px, 양옆 8px, 6px 모서리. 가리키면 `bg-muted`, 지금 있는 곳은 `bg-selected`와 잉크 500.
 * 사이드바와 설정의 탭 목록이 같은 행을 쓴다.
 */
export function NavLink({
	label,
	icon,
	end,
	endLabel,
	endTone,
	dot,
	dotLabel,
	current,
	href,
	onSelect,
	place = "page",
	depth,
	iconOnly,
}: NavLinkProps) {
	const inner = (
		<>
			{icon !== undefined && (
				<span className="mt-nav-icon" aria-hidden="true">
					{icon}
				</span>
			)}
			<span className="mt-nav-name" data-hidden={iconOnly || undefined}>
				{label}
				{dot && (
					<>
						<span className="mt-change-dot" data-tone="warning" aria-hidden="true" />
						{dotLabel && <span className="mt-sr-only">{dotLabel}</span>}
					</>
				)}
			</span>
			{end !== undefined && (
				<span className="mt-nav-end" data-tone={endTone} data-hidden={iconOnly || undefined}>
					{endLabel && <span className="mt-nav-end-label">{endLabel}</span>}
					<span className="mt-nav-end-value">{end}</span>
				</span>
			)}
			{iconOnly && endTone === "warning" && <span className="mt-nav-alert" aria-hidden="true" />}
		</>
	);
	const look = {
		className: "mt-nav",
		"data-place": place,
		"data-depth": depth,
		"data-icon-only": iconOnly || undefined,
		"aria-current": current ? ("page" as const) : undefined,
		"aria-label": iconOnly ? label : undefined,
	};
	return href !== undefined ? (
		<a {...look} href={href} onClick={onSelect}>
			{inner}
		</a>
	) : (
		<button type="button" {...look} onClick={onSelect}>
			{inner}
		</button>
	);
}
