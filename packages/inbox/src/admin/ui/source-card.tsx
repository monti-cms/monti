import { BlockBox, Icon, ItemLink, Thumbnail } from "@monti-cms/ui";
import { ArrowUpRight, Link2 } from "lucide-react";
import type { InboxLink } from "../../types.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { safeUrl, siteOf } from "./item-text.ts";

/** 상세 창 메타 구역의 출처 북마크 줄. 카드 전체를 눌러 원문을 새 탭으로 연다. */
export function SourceCard({ link }: { link: InboxLink }) {
	const { m } = useInboxUi();
	const source = safeUrl(link.url);
	const image = safeUrl(link.image);
	const site = siteOf(link);
	const label = link.title || site;
	const content = (
		<span className="flex w-full min-w-0 items-center gap-3 px-3 py-2 text-left">
			<Thumbnail>
				{image ? <img src={image} alt="" className="size-full object-cover" /> : <Icon icon={Link2} size="sm" />}
			</Thumbnail>
			<span className="flex min-w-0 flex-1 flex-col">
				{source ? (
					<ItemLink
						fit="cover"
						href={source}
						target="_blank"
						rel="noopener noreferrer"
						aria-label={`${m.openSource}: ${label}`}
					>
						<span className="truncate font-medium text-ink text-type-menu">{label}</span>
					</ItemLink>
				) : (
					<span className="truncate font-medium text-ink text-type-menu">{label}</span>
				)}
				<span className="truncate text-ink-soft text-type-caption">{site}</span>
			</span>
			{source ? <Icon icon={ArrowUpRight} size="sm" soft /> : null}
		</span>
	);
	return (
		<BlockBox surface="fill" pointable={source !== undefined} corner="control">
			{content}
		</BlockBox>
	);
}
