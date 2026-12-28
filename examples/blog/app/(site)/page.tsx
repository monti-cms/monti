import { localeOf } from "@/site/locales";
import { Home, listMetadata } from "@/site/pages";

export const generateMetadata = () => listMetadata(localeOf(), "");

export default function Page() {
	return <Home locale={localeOf()} />;
}
