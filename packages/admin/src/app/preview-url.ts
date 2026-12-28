/** 글 하나의 초안 미리보기를 여는 API 주소. `baseUrl`의 끝 슬래시와 빈 루트(`""`, `"/"`)를 고르게 한다. */
export function previewUrlOf(baseUrl: string, { id, locale }: { id: string; locale: string }): string {
	return `${baseUrl.replace(/\/$/, "")}/preview?id=${encodeURIComponent(id)}&locale=${encodeURIComponent(locale)}`;
}
