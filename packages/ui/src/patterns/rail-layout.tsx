import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Icon } from "../foundation.ts";
import { cn, focusRing } from "../lib/utils.ts";

// 고를 대상의 목록과 고른 대상의 상세를 나란히 두는 2단 틀(설정 > 컬렉션).

export interface RailLayoutProps {
	/** 고르는 것의 이름(`컬렉션`). */
	label: string;
	/** `RailItem`들. */
	rail: ReactNode;
	/** 고른 대상의 상세. */
	children: ReactNode;
}

/** 왼쪽 168px 레일과 나머지를 채우는 상세. 448px보다 좁거나, 오른쪽 패널이 본문을 덮는 창(1024px 미만, `PageShell`)이면 레일이 위로 접혀 상세가 전체 폭을 쓴다. */
export function RailLayout({ label, rail, children }: RailLayoutProps) {
	return (
		<div data-slot="rail-layout" className="@container">
			<div className="flex flex-col gap-5 lg:@md:flex-row lg:@md:gap-8">
				<nav aria-label={label} className="flex-none lg:@md:w-42">
					<ul className="m-0 flex list-none flex-wrap gap-0.5 p-0 lg:@md:flex-col lg:@md:flex-nowrap">{rail}</ul>
				</nav>
				<div data-slot="rail-layout-detail" className="min-w-0 flex-1">
					{children}
				</div>
			</div>
		</div>
	);
}

export interface RailItemProps {
	/** 이름. 칸보다 길면 끝을 줄인다. */
	children: ReactNode;
	/** 이름 앞 아이콘. 목록 끝의 더하기(`+ 새 컬렉션`)에 쓴다. */
	icon?: LucideIcon;
	/** 오른쪽 끝의 개수(필드 수). */
	count?: number;
	/** 지금 보고 있는 항목. */
	active?: boolean;
	onClick?: () => void;
}

/** 레일의 항목 하나. 고른 모습은 `SidebarItem`과 같다(`selected` 회색 채움에 굵은 본 글자). */
export function RailItem({ children, icon, count, active = false, onClick }: RailItemProps) {
	return (
		<li data-slot="rail-item" className="flex min-w-0 max-w-full">
			<button
				type="button"
				aria-current={active || undefined}
				onClick={onClick}
				className={cn(
					"state-layer flex h-8 w-full min-w-0 cursor-pointer items-center gap-2 rounded-control bg-transparent px-2.5 text-start font-medium font-sans text-ink-soft text-type-menu outline-none hover:text-ink aria-[current=true]:bg-selected aria-[current=true]:font-semibold aria-[current=true]:text-ink",
					focusRing,
				)}
			>
				{icon ? <Icon icon={icon} size="sm" /> : null}
				<span data-slot="rail-item-label" className="min-w-0 flex-1 truncate">
					{children}
				</span>
				{count === undefined ? null : (
					<span data-slot="rail-item-count" className="font-medium text-ink-soft text-type-caption tabular-nums">
						{count}
					</span>
				)}
			</button>
		</li>
	);
}
