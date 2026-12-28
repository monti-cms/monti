import { PreviewBar } from "@monti-cms/admin/next";
import type { ReactNode } from "react";
import "../app/site.css";
import config from "@/monti.config";
import { languageLinks, languageTag } from "./locales";
import { PickLocale } from "./not-found";
import { locales, pathIn, segmentOf, sourceLocale } from "./paths";
import { Top } from "./top";
import { wordsOf } from "./words";

/** 두 언어 묶음(`app/(site)`, `app/[locale]`)의 레이아웃이 함께 쓰는 메타데이터. 상대 주소는 `SITE_URL`로 온전해진다. */
export const siteMetadata = {
	title: { default: config.name, template: `%s · ${config.name}` },
	metadataBase: new URL(process.env.SITE_URL || "http://localhost:3000"),
};

/** 사이트 페이지의 문서. 초안 미리보기 중이면 끝내는 막대가 아래에 뜬다. 관리자의 문서는 따로 있다(`app/admin/layout.tsx`). */
export function SiteFrame({ lang, children }: { lang: string; children: ReactNode }) {
	const words = wordsOf(lang);
	return (
		<html lang={languageTag(lang)}>
			<body className="site">
				{children}
				<PreviewBar apiPath="/admin/api" labels={{ preview: words.preview, exit: words.exitPreview }} />
			</body>
		</html>
	);
}

/** 머리줄과 내용. 어느 글인지는 페이지만 알아서, 언어 전환이 있는 머리줄은 레이아웃이 아니라 페이지가 그린다. */
export function SitePage({
	locale,
	paths,
	children,
}: {
	locale: string;
	/** 이 페이지의 언어별 주소. */
	paths: Record<string, string>;
	children: ReactNode;
}) {
	return (
		<>
			<Top home={pathIn(locale, "")} label={wordsOf(locale).languages} links={languageLinks(locale, paths)} />
			<main>{children}</main>
		</>
	);
}

function notFoundIn(locale: string): ReactNode {
	return (
		<SitePage locale={locale} paths={{}}>
			<h1>{wordsOf(locale).notFound}</h1>
		</SitePage>
	);
}

/** 없는 주소의 페이지(`not-found.tsx`). 머리줄이 있어 첫 페이지로 갈 수 있다. */
export function NotFound() {
	const translated = locales.filter((locale) => locale !== sourceLocale);
	return (
		<PickLocale
			source={notFoundIn(sourceLocale)}
			pages={Object.fromEntries(translated.map((locale) => [segmentOf(locale), notFoundIn(locale)]))}
		/>
	);
}
