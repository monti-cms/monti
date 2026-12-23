// 개수를 보이는 부품(LocaleMenu · StatusBarButton)이 함께 쓰는 조각. index.ts로 내보내지 않는다.

/** 개수 글자. 99를 넘으면 `99+`다. */
export function countLabel(count: number): string {
	return count > 99 ? "99+" : String(count);
}
