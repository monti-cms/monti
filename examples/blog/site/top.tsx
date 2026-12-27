import Link from "next/link";
import config from "@/monti.config";
import type { LanguageLink } from "./locales";

/** 모든 페이지의 머리줄: 첫 페이지로 가는 사이트 이름과 언어 전환. */
export function Top({ home, label, links }: { home: string; label: string; links: LanguageLink[] }) {
	return (
		<header className="top">
			<Link href={home} className="name">
				{config.name}
			</Link>
			<nav aria-label={label}>
				{links.map((link) => (
					<Link
						key={link.locale}
						href={link.href}
						hrefLang={link.locale}
						lang={link.locale}
						aria-current={link.current ? "page" : undefined}
					>
						{link.name}
					</Link>
				))}
			</nav>
		</header>
	);
}
