"use client";

import { useParams } from "next/navigation";
import type { ReactNode } from "react";

/**
 * 404 페이지에서 언어에 맞는 것을 고른다. Next.js는 404 페이지에 주소를 넘겨주지 않아 브라우저와 서버 모두에서 읽을 수 있는
 * `useParams`로 언어를 본다. `pages`는 주소의 첫 칸(`segmentOf`)마다의 페이지이고, 그 밖의 주소는 `source`다.
 */
export function PickLocale({ source, pages }: { source: ReactNode; pages: Record<string, ReactNode> }) {
	const { locale } = useParams<{ locale?: string }>();
	return locale !== undefined && Object.hasOwn(pages, locale) ? pages[locale] : source;
}
