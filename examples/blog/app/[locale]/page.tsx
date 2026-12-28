import { localeOf } from "@/site/locales";
import { Home, listMetadata } from "@/site/pages";

// 빌드할 때는 만들지 않고, 처음 열 때 만들어 다음 발행까지 저장해 둔다.
export const generateStaticParams = async () => [];

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
	return listMetadata(localeOf((await params).locale), "");
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
	return <Home locale={localeOf((await params).locale)} />;
}
