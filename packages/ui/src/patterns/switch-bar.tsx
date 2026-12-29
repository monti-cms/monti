import type { ReactNode } from "react";
import { cn, focusRing } from "../lib/utils.ts";

// 탭 안에서 한 단계 더 고르는 줄(설정 > 컬렉션의 `글 | 작성자 | 태그`). 바로 위의 탭과 겹쳐 보이지 않게 면 없이 글자로만 고른 것을 알린다.

export interface SwitchBarProps {
	/** 고르는 것의 이름(`컬렉션`). */
	label: string;
	/** `SwitchBarItem`들. 끝에 `+` 버튼이 와도 된다. */
	children: ReactNode;
	/** 오른쪽 끝에 서는 것(보기 전환 등). 줄이 384px보다 좁으면 다음 줄로 내려 폭을 다 채운다. */
	end?: ReactNode;
}

/** 글자로만 고르는 32px 전환 줄. 항목이 많으면 다음 줄로 넘긴다. */
export function SwitchBar({ label, children, end }: SwitchBarProps) {
	return (
		<div data-slot="switch-bar" className="@container">
			<div className="flex min-h-8 flex-wrap items-center justify-between gap-x-4 gap-y-2">
				<nav aria-label={label} className="flex min-w-0 flex-wrap items-center">
					{children}
				</nav>
				{end ? (
					<div data-slot="switch-bar-end" className="@max-sm:grid flex-none @max-sm:basis-full">
						{end}
					</div>
				) : null}
			</div>
		</div>
	);
}

export interface SwitchBarItemProps {
	/** 지금 보고 있는 항목. 굵은 본 글자로 서고 `aria-current`를 단다. */
	active?: boolean;
	onClick?: () => void;
	children: ReactNode;
}

/** 전환 줄의 항목 하나. 글자는 위의 탭과 같은 13px이고, 이름이 200px을 넘으면 끝을 줄인다. */
export function SwitchBarItem({ active = false, onClick, children }: SwitchBarItemProps) {
	return (
		<button
			type="button"
			data-slot="switch-bar-item"
			aria-current={active || undefined}
			onClick={onClick}
			className={cn(
				"inline-flex h-8 max-w-50 cursor-pointer items-center rounded-control border border-transparent bg-transparent px-3 font-medium font-sans text-ink-soft text-type-control outline-none transition-colors hover:text-ink aria-[current=true]:font-bold aria-[current=true]:text-ink motion-reduce:transition-none",
				focusRing,
			)}
		>
			<span className="truncate">{children}</span>
		</button>
	);
}
