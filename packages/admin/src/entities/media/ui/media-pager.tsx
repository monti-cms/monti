import { Pager } from "@monti-cms/ui";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { MEDIA_PAGE_SIZES, type MediaPageSize } from "../model/media-file.ts";

export interface MediaPagerProps {
	page: number;
	totalPages: number;
	pageSize: MediaPageSize;
	onPageChange: (nextPage: number) => void;
	onPageSizeChange: (nextSize: MediaPageSize) => void;
	/** 버튼 높이. 미디어 고르기 창의 버튼 줄은 `sm`. */
	size?: "sm" | "md";
}

/** 미디어 쪽 이동과 쪽당 파일 수. */
export function MediaPager({ page, totalPages, pageSize, onPageChange, onPageSizeChange, size }: MediaPagerProps) {
	const m = useMessages();
	return (
		<Pager
			page={page}
			totalPages={totalPages}
			previousLabel={m.list.previous}
			nextLabel={m.list.next}
			onPageChange={onPageChange}
			pageSize={pageSize}
			pageSizes={MEDIA_PAGE_SIZES}
			pageSizeLabel={m.media.pageSize}
			formatPageSize={m.media.perPage}
			onPageSizeChange={onPageSizeChange}
			size={size}
		/>
	);
}
