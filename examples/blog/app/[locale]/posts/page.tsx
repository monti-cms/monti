import { localeOf } from "@/site/locales";
import { listMetadata, Posts } from "@/site/pages";

// 빌드할 때는 만들지 않고, 처음 열 때 만들어 다음 발행까지 저장해 둔다.
export const generateStaticParams = async () => [];

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
	return listMetadata(localeOf((await params).locale), "/posts");
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
	return <Posts locale={localeOf((await params).locale)} />;
}
