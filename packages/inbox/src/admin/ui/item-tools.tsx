import { ButtonLink, Icon, Tooltip } from "@monti-cms/ui";
import { ArrowUpRight } from "lucide-react";
import type { InboxListItem } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { safeUrl } from "./item-text.ts";

/** 링크 조각을 가리킬 때만 드러나는 원문 열기 아이콘 단추. */
export function SourceButton({ item }: { item: InboxListItem }) {
	const { m } = useInboxUi();
	const source = safeUrl(item.link?.url);
	if (!source) return null;
	return (
		<Tooltip label={m.openSource}>
			<ButtonLink
				variant="quiet"
				size="xs"
				href={source}
				target="_blank"
				rel="noopener noreferrer"
				aria-label={m.openSource}
				onClick={(event) => event.stopPropagation()}
			>
				<Icon icon={ArrowUpRight} size="sm" />
			</ButtonLink>
		</Tooltip>
	);
}
