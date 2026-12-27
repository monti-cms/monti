import { localeOf } from "@/site/locales";
import { Category, entryMetadata } from "@/site/pages";

// 빌드할 때는 만들지 않고, 처음 열 때 만들어 다음 발행까지 저장해 둔다.
export const generateStaticParams = async () => [];

export async function generateMetadata({ params }: { params: Promise<{ locale: string; slug: string }> }) {
	const { locale, slug } = await params;
	return entryMetadata("category", slug, localeOf(locale));
}

export default async function Page({ params }: { params: Promise<{ locale: string; slug: string }> }) {
	const { locale, slug } = await params;
	return <Category slug={slug} locale={localeOf(locale)} />;
}
