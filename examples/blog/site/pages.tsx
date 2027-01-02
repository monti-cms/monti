import type { Entry as MontiEntry } from "@monti-cms/core";
import { MontiDoc, tocOf } from "@monti-cms/render";
import { type PageMeta, pageMetadata, seoOf } from "@monti-cms/seo";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import config from "@/monti.config";
import { allPosts, categoryOf, entryAt, entryPaths, latestPosts, mediaIn, mediaOf, textOf } from "./content";
import { SitePage } from "./frame";
import { languageTag } from "./locales";
import { type Collection, entryPath, locales, pathIn, sourceLocale } from "./paths";
import { wordsOf } from "./words";

// 사이트의 페이지. 언어 하나를 받아 그린다. 원문은 `app/(site)`가, 번역은 `app/[locale]`이 그 언어로 부른다.

/** 첫 페이지에 보이는 글의 수. */
const LATEST = 5;

/** 날짜를 읽는 시간대. 페이지는 서버에서 미리 그리므로 방문자의 시간대 대신 블로그가 있는 곳의 날짜로 적는다. */
const TIME_ZONE = "Asia/Seoul";

/** 글이 아닌 페이지(첫 페이지 `""`, 글 목록 `"/posts"`)의 언어별 주소. */
function listPaths(path: "" | "/posts"): Record<string, string> {
	return Object.fromEntries(locales.map((locale) => [locale, pathIn(locale, path)]));
}

/** 사이트의 언어별 경로를 SEO 패키지의 페이지 주소로 넘긴다. 원문은 기본 언어 주소(x-default)다. */
function pageAddress(
	locale: string,
	paths: Record<string, string>,
): Pick<PageMeta, "locale" | "path" | "translations"> {
	const translations = Object.entries(paths).flatMap(([code, path]) => {
		const tag = languageTag(code);
		return code === locale || tag === undefined ? [] : [{ locale: tag, path }];
	});
	if (Object.keys(paths).length > 1 && Object.hasOwn(paths, sourceLocale)) {
		translations.push({ locale: "x-default", path: paths[sourceLocale] });
	}
	return { locale: languageTag(locale) ?? "", path: paths[locale], translations };
}

/** 첫 페이지와 글 목록의 메타데이터. 첫 페이지의 제목은 사이트 이름뿐이다. */
export function listMetadata(locale: string, path: "" | "/posts"): Metadata {
	const title = path === "" ? config.name : wordsOf(locale).posts;
	const metadata = pageMetadata({ title, ...pageAddress(locale, listPaths(path)) });
	return path === "" ? { ...metadata, title: { absolute: title } } : metadata;
}

/** 글의 SEO 값과 공유 이미지를 읽고, SEO 패키지로 페이지 메타데이터를 만든다. */
export async function entryMetadata(collection: Collection, slug: string, locale: string): Promise<Metadata> {
	const entry = await entryAt(collection, slug, locale);
	if (entry === null) return {};
	const seo = seoOf(entry);
	const cover = await mediaOf(seo.imageId);
	return pageMetadata({
		...seo,
		title: seo.title || wordsOf(locale).untitled,
		...pageAddress(locale, await entryPaths(entry)),
		image: cover?.mime_type.startsWith("image/")
			? { src: cover.url, width: cover.width ?? undefined, height: cover.height ?? undefined }
			: undefined,
	});
}

/** 발행한 날. 언어로 읽을 수 없는 코드면 사이트의 글(`wordsOf`)처럼 한국어로 적는다. 아직 발행하지 않은 글(미리보기에서만 보인다)은 초안이라고 적는다. */
function PublishedDate({ entry, locale }: { entry: MontiEntry; locale: string }) {
	const date = entry.published_at;
	if (date === null) return <span>{wordsOf(locale).draft}</span>;
	const text = new Intl.DateTimeFormat(languageTag(locale) ?? "ko", { dateStyle: "long", timeZone: TIME_ZONE }).format(
		date,
	);
	return <time dateTime={date.toISOString()}>{text}</time>;
}

/** 글의 제목. 주소가 있으면 그리로 가는 링크다. */
function TitleLink({ entry, locale }: { entry: MontiEntry; locale: string }) {
	const title = textOf(entry, "title") ?? wordsOf(locale).untitled;
	const path = entryPath(entry);
	return path === null ? title : <Link href={path}>{title}</Link>;
}

function PostList({ posts, locale }: { posts: MontiEntry[]; locale: string }) {
	if (posts.length === 0) return <p>{wordsOf(locale).noPosts}</p>;
	return (
		<ul className="posts">
			{posts.map((post) => (
				<li key={post.id}>
					<TitleLink entry={post} locale={locale} />
					<PublishedDate entry={post} locale={locale} />
				</li>
			))}
		</ul>
	);
}

/** 첫 페이지: 가장 새로운 글들. */
export async function Home({ locale }: { locale: string }) {
	return (
		<SitePage locale={locale} paths={listPaths("")}>
			<h1>{config.name}</h1>
			<PostList posts={await latestPosts(locale, LATEST)} locale={locale} />
			<p>
				<Link href={pathIn(locale, "/posts")}>{wordsOf(locale).allPosts}</Link>
			</p>
		</SitePage>
	);
}

/** 모든 글. */
export async function Posts({ locale }: { locale: string }) {
	return (
		<SitePage locale={locale} paths={listPaths("/posts")}>
			<h1>{wordsOf(locale).posts}</h1>
			<PostList posts={await allPosts(locale)} locale={locale} />
		</SitePage>
	);
}

/** 카테고리와 그 안의 글들. */
export async function Category({ slug, locale }: { slug: string; locale: string }) {
	const category = await entryAt("category", slug, locale);
	if (category === null) notFound();
	return (
		<SitePage locale={locale} paths={await entryPaths(category)}>
			<h1>{textOf(category, "title") ?? wordsOf(locale).untitled}</h1>
			<PostList posts={await allPosts(locale, category)} locale={locale} />
		</SitePage>
	);
}

/** 본문의 제목들로 만든 목차. 제목이 없으면 그리지 않는다. */
function Toc({ doc, label }: { doc: NonNullable<MontiEntry["body"]>; label: string }) {
	const items = tocOf(doc);
	if (items.length === 0) return null;
	return (
		<nav className="toc" aria-label={label}>
			<ol>
				{items.map((item) => (
					<li key={item.id} data-level={item.level}>
						<a href={`#${item.id}`}>{item.text}</a>
					</li>
				))}
			</ol>
		</nav>
	);
}

/** 글이나 메모 하나: 제목, 날짜와 카테고리, 표지, 목차, 본문. */
export async function Article({
	collection,
	slug,
	locale,
}: {
	collection: "post" | "memo";
	slug: string;
	locale: string;
}) {
	const entry = await entryAt(collection, slug, locale);
	if (entry === null) notFound();
	const words = wordsOf(locale);
	const category = await categoryOf(entry);
	const cover = await mediaOf(entry.fields.cover);
	return (
		<SitePage locale={locale} paths={await entryPaths(entry)}>
			<article>
				<h1>{textOf(entry, "title") ?? words.untitled}</h1>
				<p className="meta">
					<PublishedDate entry={entry} locale={locale} />
					{category && <TitleLink entry={category} locale={locale} />}
				</p>
				{cover?.mime_type.startsWith("image/") && (
					// biome-ignore lint/performance/noImgElement: 픽셀 크기를 모르는 이미지도 있어 `next/image`를 쓸 수 없다
					<img
						className="cover"
						src={cover.url}
						alt=""
						width={cover.width ?? undefined}
						height={cover.height ?? undefined}
					/>
				)}
				{entry.body && (
					<>
						<Toc doc={entry.body} label={words.toc} />
						<div className="body">
							<MontiDoc doc={entry.body} media={await mediaIn(entry.body)} footnoteBackLabel={words.footnoteBack} />
						</div>
					</>
				)}
			</article>
		</SitePage>
	);
}
