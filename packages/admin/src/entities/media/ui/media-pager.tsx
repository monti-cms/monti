import { Pager } from "@monti-cms/ui";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { MEDIA_PAGE_SIZES, type MediaPageSize } from "../model/media-file.ts";

export interface MediaPagerProps {
	page: number;
	totalPages: number;
	pageSize: MediaPageSize;
	onPageChange: (nextPage: number) => void;
	onPageSizeChange: (nextSize: MediaPageSize) => void;
}

/** 미디어 쪽 이동과 쪽당 파일 수. */
export function MediaPager({ page, totalPages, pageSize, onPageChange, onPageSizeChange }: MediaPagerProps) {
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
		/>
	);
}
