import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "../icons.ts";
import { Caret } from "../primitives/caret.tsx";
import { useUiLabels } from "../primitives/labels.tsx";
import { DropdownMenu, MenuRadioGroup, MenuRadioItem } from "../primitives/menu.tsx";

/** 쪽 번호와 접힌 자리("…"). 7쪽까지는 모두, 더 많으면 늘 7칸이다. */
export function pageItems(page: number, count: number): (number | "gap")[] {
	if (count <= 7) return Array.from({ length: count }, (_, index) => index + 1);
	if (page <= 4) return [1, 2, 3, 4, 5, "gap", count];
	if (page >= count - 3) return [1, "gap", count - 4, count - 3, count - 2, count - 1, count];
	return [1, "gap", page - 1, page, page + 1, "gap", count];
}

export interface PaginationProps {
	/** 지금 쪽(1부터). */
	page: number;
	/** 쪽 수. 1이면 그리지 않는다. */
	count: number;
	onPageChange: (page: number) => void;
	/** 전체의 이름. 없으면 `UiLabels.pages`. */
	label?: string;
	previousLabel?: string;
	nextLabel?: string;
}

/**
 * 쪽 넘기기: 32px 버튼(한 자리는 원, 여러 자리는 알약), 지금 쪽은 `bg-selected` · 잉크 · 600. 양 끝은 "‹ 이전" · "다음 ›"이고
 * 첫 쪽의 이전과 마지막 쪽의 다음은 흐리고 누를 수 없다(키보드도 닿지 않는다). 칸 수와 칸 너비가 늘 같아 쪽을 넘겨도 너비가 그대로다.
 */
export function Pagination({ page, count, onPageChange, label, previousLabel, nextLabel }: PaginationProps) {
	const labels = useUiLabels();
	if (count <= 1) return null;
	const digits = String(count).length;
	const go = (to: number) => () => onPageChange(to);
	return (
		<nav className="mt-pager" aria-label={label ?? labels.pages} style={{ "--mt-page-digits": digits } as object}>
			<button type="button" className="mt-page" data-wide="previous" disabled={page <= 1} onClick={go(page - 1)}>
				<ChevronLeft aria-hidden="true" />
				{previousLabel ?? labels.previous}
			</button>
			{pageItems(page, count).map((item, index) =>
				item === "gap" ? (
					// 접힌 자리는 둘까지라 자리 번호로 구별한다.
					<span key={`gap-${index < 3 ? "start" : "end"}`} className="mt-page-gap" aria-hidden="true">
						…
					</span>
				) : (
					<button
						key={item}
						type="button"
						className="mt-page"
						aria-current={item === page ? "page" : undefined}
						onClick={go(item)}
					>
						{item}
					</button>
				),
			)}
			<button type="button" className="mt-page" data-wide="next" disabled={page >= count} onClick={go(page + 1)}>
				{nextLabel ?? labels.next}
				<ChevronRight aria-hidden="true" />
			</button>
		</nav>
	);
}

export interface PageSizeMenuProps<T extends number> {
	/** 지금 크기의 말("25개씩"). */
	label: string;
	value: T;
	options: readonly { value: T; label: string }[];
	onValueChange: (value: T) => void;
}

/** 범위 옆의 "25개씩 ▾"(sans 12px, 흐림). 메뉴는 위로 열리고, 고르면 닫힌다. */
export function PageSizeMenu<T extends number>({ label, value, options, onValueChange }: PageSizeMenuProps<T>) {
	return (
		<DropdownMenu
			side="top"
			trigger={
				<button type="button" className="mt-page-size">
					{label}
					<Caret />
				</button>
			}
		>
			<MenuRadioGroup
				value={String(value)}
				onValueChange={(next) => {
					const picked = options.find((option) => String(option.value) === next);
					if (picked) onValueChange(picked.value);
				}}
			>
				{options.map((option) => (
					<MenuRadioItem key={option.value} value={String(option.value)}>
						{option.label}
					</MenuRadioItem>
				))}
			</MenuRadioGroup>
		</DropdownMenu>
	);
}

export interface ListFooterProps {
	/** 보이는 범위("1–25 / 148")와 쪽 크기. */
	children: ReactNode;
	/** 줄 끝: 쪽 넘기기, 또는 켜진 필터의 말("필터 2개 · 모두 지우기"). */
	end?: ReactNode;
	/** `inset`(기본): 행처럼 양 끝 12px 안. `bar`: 표의 가장자리에서 시작하는 48px 한 줄(#564 목록). */
	layout?: "inset" | "bar";
}

/** 표 아래 줄: 행처럼 양 끝 12px 안쪽, 표에서 12px 아래. 범위는 시작에, 쪽 넘기기는 끝에 선다. */
export function ListFooter({ children, end, layout = "inset" }: ListFooterProps) {
	return (
		<div className="mt-list-footer" data-layout={layout}>
			<div className="mt-list-footer-start">{children}</div>
			{end !== undefined && <div className="mt-list-footer-end">{end}</div>}
		</div>
	);
}
