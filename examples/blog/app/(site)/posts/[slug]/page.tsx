import { localeOf } from "@/site/locales";
import { Article, entryMetadata } from "@/site/pages";

// 빌드할 때는 만들지 않고, 처음 열 때 만들어 다음 발행까지 저장해 둔다.
export const generateStaticParams = async () => [];

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
	return entryMetadata("post", (await params).slug, localeOf());
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
	return <Article collection="post" slug={(await params).slug} locale={localeOf()} />;
}
