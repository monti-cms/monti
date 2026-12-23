import type { ComponentProps, ReactNode } from "react";
import { cn, focusRing } from "../lib/utils.ts";

// 목록 · 표 · 타일 항목의 이름 링크. 라우터 주소(`#/...`)를 `href`로 받아 새 탭 열기 · 주소 복사가 되고,
// 앱 안 이동은 부르는 쪽 `onClick`이 맡는다. 키보드 초점 고리는 ui의 것과 같고, `cover`만 감싼 타일이 대신 그린다(`CompactTile` · `TileCard`).

const FIT = {
	/** 표 칸 안: 아이콘 + 말줄임 이름, 24px 이상 누름 영역. */
	cell: "inline-flex min-h-6 min-w-6 max-w-full items-center gap-2.5 rounded-mark",
	/** 타일 이름: 링크의 `::after`가 감싼 타일(가장 가까운 `relative` 조상)을 덮어 타일 어디를 눌러도 열린다. */
	cover: "truncate text-type-menu after:absolute after:inset-0 after:z-0",
	/** 목록 한 줄 전체가 링크: 28px 줄, 올리거나 누르면 채움(`state-layer`). */
	row: "state-layer flex h-7 w-full min-w-0 items-center gap-2 rounded-control px-2 text-type-label",
} as const;

const TONE = {
	strong: "font-semibold text-ink",
	medium: "font-medium text-ink",
	soft: "font-normal text-ink-soft",
	nav: "font-medium text-ink-soft hover:text-ink",
} as const;

export interface ItemLinkProps extends Omit<ComponentProps<"a">, "className" | "style"> {
	/**
	 * 글자 결. `strong` 굵은 진한 이름(글 제목 · 파일 이름 · 표의 폴더), `medium` 중간 굵기 진한 이름(타일의 폴더 · 쓰는 곳),
	 * `soft` 흐린 이름(제목 없음 · 원문 대체), `nav` 흐렸다가 올리면 진해지는 이동 링크(상위 폴더). 아이콘은 `nav`만 글자 색을 따르고 나머지는 흐리다.
	 */
	tone?: keyof typeof TONE;
	/** 놓이는 자리. `cell`(기본) 표 칸 · `cover` 타일 전체를 덮는 이름 · `row` 줄 전체가 링크인 목록. */
	fit?: keyof typeof FIT;
	/** 이름 앞 아이콘(`<Icon size="sm" />`). `cover`에서는 쓰지 않는다(타일이 아이콘을 둔다). */
	icon?: ReactNode;
}

/** 항목 이름 링크. 밑줄 없이 글자 결로만 링크임을 보이고, 이름이 길면 끝을 줄인다. */
export function ItemLink({ tone = "strong", fit = "cell", icon, children, ...props }: ItemLinkProps) {
	return (
		<a
			data-slot="item-link"
			data-fit={fit}
			data-tone={tone}
			className={cn("no-underline outline-none", FIT[fit], TONE[tone], fit !== "cover" && focusRing)}
			{...props}
		>
			{fit === "cover" ? (
				children
			) : (
				<>
					{icon ? <span className={cn("inline-flex shrink-0", tone !== "nav" && "text-ink-soft")}>{icon}</span> : null}
					<span className={fit === "row" ? "min-w-0 flex-1 truncate" : "truncate"}>{children}</span>
				</>
			)}
		</a>
	);
}
