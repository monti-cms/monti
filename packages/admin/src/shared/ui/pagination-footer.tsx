import { Button, Icon, Menu, MenuItem, PageFooter } from "@monti-cms/ui";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

export interface PaginationFooterProps<TSize extends number> {
	rangeLabel: string;
	pageSize: TSize;
	pageSizes: readonly TSize[];
	pageSizeAriaLabel: string;
	formatPerPage: (size: TSize) => string;
	page: number;
	totalPages: number;
	previousLabel: string;
	nextLabel: string;
	endPrefix?: ReactNode;
	onPageChange: (nextPage: number) => void;
	onPageSizeChange: (nextSize: TSize) => void;
}

/** 목록·미디어·휴지통 공용 바닥글: 현재 범위 · 페이지 크기 선택 · (선택적 보조 표시) · 고정폭 페이지 이동. */
export function PaginationFooter<TSize extends number>({
	rangeLabel,
	pageSize,
	pageSizes,
	pageSizeAriaLabel,
	formatPerPage,
	page,
	totalPages,
	previousLabel,
	nextLabel,
	endPrefix,
	onPageChange,
	onPageSizeChange,
}: PaginationFooterProps<TSize>) {
	const hasEnd = Boolean(endPrefix) || totalPages > 1;
	return (
		<PageFooter
			start={
				<>
					<span className="tabular-nums">{rangeLabel}</span>
					<Menu
						trigger={
							<Button variant="secondary" size="xs" aria-label={pageSizeAriaLabel}>
								<span>{formatPerPage(pageSize)}</span>
								<Icon icon={ChevronDown} size="sm" />
							</Button>
						}
					>
						{pageSizes.map((size) => (
							<MenuItem key={size} onClick={() => onPageSizeChange(size)}>
								{formatPerPage(size)}
							</MenuItem>
						))}
					</Menu>
				</>
			}
			end={
				hasEnd ? (
					<>
						{endPrefix}
						{totalPages > 1 ? (
							<div className="flex items-center gap-1 tabular-nums">
								<Button
									variant="quiet"
									size="xs"
									iconOnly
									disabled={page <= 1}
									aria-label={previousLabel}
									onClick={() => onPageChange(page - 1)}
								>
									<Icon icon={ChevronLeft} size="sm" />
								</Button>
								<span className="min-w-14 text-center tabular-nums">
									{page} / {totalPages}
								</span>
								<Button
									variant="quiet"
									size="xs"
									iconOnly
									disabled={page >= totalPages}
									aria-label={nextLabel}
									onClick={() => onPageChange(page + 1)}
								>
									<Icon icon={ChevronRight} size="sm" />
								</Button>
							</div>
						) : null}
					</>
				) : undefined
			}
		/>
	);
}
