import type { ReactNode } from "react";
import { SiteFrame, siteMetadata } from "@/site/frame";
import { frameLocale } from "@/site/locales";

export const metadata = siteMetadata;

// 번역의 페이지: `/en/…`, `/ja/…`.
export default async function Layout({
	children,
	params,
}: {
	children: ReactNode;
	params: Promise<{ locale: string }>;
}) {
	return <SiteFrame lang={frameLocale((await params).locale)}>{children}</SiteFrame>;
}
