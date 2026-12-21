import type { ReactNode } from "react";

// 그림이나 파일 종류 아이콘을 담는 채운 틀. 안에 든 그림은 틀 모서리로 잘린다(`overflow-hidden`).

export interface ThumbnailProps {
	/** 틀 안: `<img className="h-full w-full object-cover">`나 종류 아이콘. 아이콘은 흐린 글자 색을 받는다. */
	children: ReactNode;
	/**
	 * `row`(기본)는 표 한 줄 이름 앞의 28px 정사각 틀(`rounded-mark`).
	 * `preview`는 상세 패널 미리보기처럼 감싼 칸을 가득 채우는 틀(`rounded-control`). 크기는 부르는 쪽이 감싼 칸으로 정한다.
	 */
	size?: "row" | "preview";
}

/** 미디어 미리보기 틀. 가운데에 내용을 놓는다. */
export function Thumbnail({ size = "row", children }: ThumbnailProps) {
	return (
		<span
			data-slot="thumbnail"
			data-size={size}
			className={
				size === "preview"
					? "flex size-full items-center justify-center overflow-hidden rounded-control bg-fill text-ink-soft"
					: "flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-mark bg-fill text-ink-soft"
			}
		>
			{children}
		</span>
	);
}
