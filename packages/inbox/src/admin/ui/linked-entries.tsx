import type { Monti } from "@monti-cms/core";
import { Icon, ItemLink } from "@monti-cms/ui";
import { useQuery } from "@tanstack/react-query";
import { FileText } from "lucide-react";
import type { InboxEntryLink } from "../../types.ts";
import { useInboxUi } from "./inbox-context.tsx";

/** 글을 찾아가는 데 쓰는 연결의 부분. */
type EntryRef = Pick<InboxEntryLink, "collection" | "entry_id">;

/** 글 하나로 가는 링크. 제목을 아직 모르면 컬렉션 이름으로 선다. */
function LinkedEntry({ collection, entry_id, onOpen }: EntryRef & { onOpen: (path: string) => void }) {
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
				onOpen(path);
			}}
		>
			{data ?? collection}
		</ItemLink>
	);
}

/** 이 조각을 쓴 글들. 누르면 그 글의 화면 경로를 `onOpen`에 준다. */
export function LinkedEntries({ entries, onOpen }: { entries: readonly EntryRef[]; onOpen: (path: string) => void }) {
	const { m } = useInboxUi();
	if (entries.length === 0) return null;
	return (
		<section aria-label={m.linkedEntries}>
			<ul className="m-0 flex list-none flex-wrap gap-x-3 gap-y-1 p-0 text-type-menu">
				{entries.map((entry) => (
					<li key={entry.entry_id} className="flex">
						<LinkedEntry {...entry} onOpen={onOpen} />
					</li>
				))}
			</ul>
		</section>
	);
}
