import { BlockBox, ButtonLink, Icon } from "@monti-cms/ui";
import { ArrowUpRight } from "lucide-react";
import type { InboxLink } from "../../types.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { safeUrl, siteOf } from "./item-text.ts";

/** 조각에 담긴 링크: 사이트 · 제목 · 요약과 원문으로 가는 단추. */
export function SourceCard({ link }: { link: InboxLink }) {
	const { m } = useInboxUi();
	const source = safeUrl(link.url);
	const image = safeUrl(link.image);
	return (
		<BlockBox surface="fill" corner="block">
			<span className="flex w-full min-w-0 items-stretch text-left">
				<span className="flex min-w-0 flex-1 flex-col items-start gap-1 p-4">
					<span className="max-w-full truncate text-ink-soft text-type-caption">{siteOf(link)}</span>
					{link.title ? (
						<span className="line-clamp-2 break-words font-semibold text-ink text-type-control">{link.title}</span>
					) : null}
					{link.description ? (
						<span className="line-clamp-2 break-words text-ink-soft text-type-label">{link.description}</span>
					) : null}
					{source ? (
						<span className="pt-1">
							<ButtonLink size="xs" href={source} target="_blank" rel="noopener noreferrer">
								{m.openSource}
								<Icon icon={ArrowUpRight} size="sm" />
							</ButtonLink>
						</span>
					) : null}
				</span>
				{image ? (
					<span className="relative w-48 flex-none">
						<img src={image} alt="" className="absolute inset-0 size-full object-cover" />
					</span>
				) : null}
			</span>
		</BlockBox>
	);
}
