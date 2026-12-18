import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { Button, Icon, Menu, MenuItem } from "../foundation.ts";

// Linear의 아래 도구 줄처럼 흰 판 밖 회색 틀 위에 서는 40px 줄. 왼쪽은 지금 화면의 쪽 정보,
// 오른쪽은 플러그인 상태와 맨 끝 Monti 버튼. 항목은 32px.

export interface StatusBarProps {
	/** 왼쪽 묶음: 지금 화면의 쪽 정보(`Pager`). */
	start?: ReactNode;
	/** 오른쪽 묶음: 플러그인이 내는 상태(`배포 완료 · 3분 전`). */
	plugins?: ReactNode;
	/** 오른쪽 끝: `MontiLauncher`. */
	assistant?: ReactNode;
}

/** 흰 판 아래 틀 위 상태 줄. 왼쪽 쪽 정보, 오른쪽 플러그인 상태 · 세로 구분선 · Monti 버튼. */
export function StatusBar({ start, plugins, assistant }: StatusBarProps) {
	return (
		<div
			data-slot="status-bar"
			className="flex h-10 flex-none items-center justify-between gap-4 text-ink-soft text-type-label"
		>
			<div data-slot="status-bar-start" className="flex min-w-0 items-center gap-1 tabular-nums">
				{start}
			</div>
			<div data-slot="status-bar-end" className="flex min-w-0 items-center gap-3">
				{plugins}
				{plugins && assistant ? <span aria-hidden="true" className="h-4 w-px flex-none bg-line" /> : null}
				{assistant}
			</div>
		</div>
	);
}

export interface PagerProps<TSize extends number> {
	page: number;
	totalPages: number;
	previousLabel: string;
	nextLabel: string;
	onPageChange: (nextPage: number) => void;
	/** 한 쪽에 보일 수. */
	pageSize: TSize;
	pageSizes: readonly TSize[];
	/** 쪽당 개수 메뉴 버튼의 이름. */
	pageSizeLabel: string;
	/** 쪽당 개수를 글로(`25개씩`). */
	formatPageSize: (size: TSize) => string;
	onPageSizeChange: (nextSize: TSize) => void;
	/** 버튼 높이. 기본 `md`(32px, 상태 줄), `sm`(28px)은 미디어 고르기 창의 버튼 줄처럼 막대 안 자리. */
	size?: "sm" | "md";
}

/** 상태 줄 왼쪽의 쪽 이동(`‹ 1 / 6 ›`)과 쪽당 개수 메뉴. 한 쪽뿐이거나 비어 있어도 `‹ 1 / 1 ›`이 꺼진 채 서서 자리가 바뀌지 않는다. */
export function Pager<TSize extends number>({
	page,
	totalPages,
	previousLabel,
	nextLabel,
	onPageChange,
	pageSize,
	pageSizes,
	pageSizeLabel,
	formatPageSize,
	onPageSizeChange,
	size = "md",
}: PagerProps<TSize>) {
	return (
		// 글자 모양을 스스로 정한다. 상태 줄 밖(미디어 고르기 창의 버튼 줄)에서도 같은 모습이다.
		<div data-slot="pager" className="flex items-center gap-1 text-ink-soft text-type-label tabular-nums">
			<Button
				variant="quiet"
				size={size}
				iconOnly
				disabled={page <= 1}
				aria-label={previousLabel}
				onClick={() => onPageChange(page - 1)}
			>
				<Icon icon={ChevronLeft} size="sm" />
			</Button>
			<span className="min-w-12 text-center">
				{page} / {totalPages}
			</span>
			<Button
				variant="quiet"
				size={size}
				iconOnly
				disabled={page >= totalPages}
				aria-label={nextLabel}
				onClick={() => onPageChange(page + 1)}
			>
				<Icon icon={ChevronRight} size="sm" />
			</Button>
			<Menu
				trigger={
					<Button variant="quiet" size={size} aria-label={`${pageSizeLabel} ${formatPageSize(pageSize)}`}>
						<span>{formatPageSize(pageSize)}</span>
						<Icon icon={ChevronDown} size="sm" />
					</Button>
				}
			>
				{pageSizes.map((size) => (
					<MenuItem key={size} onClick={() => onPageSizeChange(size)}>
						{formatPageSize(size)}
					</MenuItem>
				))}
			</Menu>
		</div>
	);
}
