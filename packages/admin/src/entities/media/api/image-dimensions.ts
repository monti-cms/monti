/** 브라우저에서 이미지 파일의 자연 해상도(`width` · `height`)를 읽는다. 이미지가 아니거나 해독 실패 시 `null`. */
export async function readImageDimensions(file: File): Promise<{ width: number; height: number } | null> {
	if (!file.type.startsWith("image/")) return null;
	if (typeof URL === "undefined" || typeof Image === "undefined") return null;
	const objectUrl = URL.createObjectURL(file);
	try {
		return await new Promise<{ width: number; height: number } | null>((resolve) => {
			const img = new Image();
			img.onload = () => {
				if (img.naturalWidth > 0 && img.naturalHeight > 0) {
					resolve({ width: img.naturalWidth, height: img.naturalHeight });
				} else {
					resolve(null);
				}
			};
			img.onerror = () => resolve(null);
			img.src = objectUrl;
		});
	} finally {
		URL.revokeObjectURL(objectUrl);
	}
}
