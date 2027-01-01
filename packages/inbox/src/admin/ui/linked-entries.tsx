import type { Monti } from "@monti-cms/core";
import { Icon, ItemLink } from "@monti-cms/ui";
import { useQuery } from "@tanstack/react-query";
import { FileText } from "lucide-react";
import type { InboxEntryLink } from "../../types.ts";
import { useInboxUi } from "./inbox-context.tsx";

/** 글 하나로 가는 링크. 제목을 아직 모르면 컬렉션 이름으로 선다. */
function LinkedEntry({ collection, entry_id }: InboxEntryLink) {
	const { api, m } = useInboxUi();
	const { data } = useQuery({
		queryKey: ["entries", "title", entry_id],
		queryFn: async () => {
			const { fields, slug } = await api.resource<Monti["entries"]>("entries").get({ id: entry_id });
			const title = [fields.title, fields.name].find((value) => typeof value === "string" && value.trim() !== "");
			return typeof title === "string" ? title : slug || m.untitled;
		},
		retry: false,
	});
	const path = `/c/${encodeURIComponent(collection)}/${encodeURIComponent(entry_id)}`;
	return (
		<ItemLink
			tone="medium"
			href={api.href(path)}
			icon={<Icon icon={FileText} size="sm" />}
			onClick={(event) => {
				if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
				event.preventDefault();
				api.navigate(path);
			}}
		>
			{data ?? collection}
		</ItemLink>
	);
}

/** 이 조각을 쓴 글들. 없으면 아무것도 서지 않는다. */
export function LinkedEntries({ entries }: { entries: readonly InboxEntryLink[] }) {
	const { m } = useInboxUi();
	if (entries.length === 0) return null;
	return (
		<section aria-label={m.linkedEntries} className="flex flex-col gap-1">
			<h3 className="m-0 text-ink-soft text-type-label">{m.linkedEntries}</h3>
			<ul className="m-0 flex list-none flex-col p-0 text-type-menu">
				{entries.map((entry) => (
					<li key={entry.entry_id} className="flex">
						<LinkedEntry {...entry} />
					</li>
				))}
			</ul>
		</section>
	);
}
