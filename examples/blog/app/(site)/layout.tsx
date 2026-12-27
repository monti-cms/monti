import type { ReactNode } from "react";
import { SiteFrame, siteMetadata } from "@/site/frame";
import { frameLocale } from "@/site/locales";

export const metadata = siteMetadata;

// 원문 언어의 페이지. 주소에 언어가 없다.
export default function Layout({ children }: { children: ReactNode }) {
	return <SiteFrame lang={frameLocale()}>{children}</SiteFrame>;
}
