import { Icon } from "@monti-cms/ui";
import { useQueries } from "@tanstack/react-query";
import { FileText } from "lucide-react";
import { useMemo } from "react";
import type { MediaDetail } from "../../../data/types.ts";
import { entryQueries } from "../../../entities/entry/api/queries.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { dedupeMediaUses } from "../model/media-model.ts";

export interface OpenEntryTarget {
	collection: string;
	id: string;
	locale: string;
}

/** 상세 패널 하단 `쓰는 곳` 구역: 중복 합산 + 글 제목 비동기 조회(로딩 중 스켈레톤) + 템플릿 라벨. */
export function MediaDetailUsesSection({
	uses,
	loading,
	onOpenEntry,
}: {
	uses: MediaDetail["uses"];
	loading: boolean;
	onOpenEntry?: (target: OpenEntryTarget) => void;
}) {
	const m = useMessages();
	const client = useAdminClient();

	const uniqueUses = useMemo(() => dedupeMediaUses(uses), [uses]);
	const entryUses = useMemo(() => uniqueUses.filter((use) => use.source_kind === "entry"), [uniqueUses]);
	const templateUses = useMemo(() => uniqueUses.filter((use) => use.source_kind === "template"), [uniqueUses]);

	const entryQueriesResult = useQueries({
		queries: entryUses.map((use) => ({
			...entryQueries.detail(client, use.source_id),
			retry: false,
		})),
	});

	return (
		<section className="flex min-w-0 flex-col gap-2.5">
			<div className="flex items-center gap-1.5">
				<h3 className="m-0 font-bold text-ink text-type-label">{m.media.uses}</h3>
				{!loading ? <span className="text-ink-soft text-type-label tabular-nums">{uniqueUses.length}</span> : null}
			</div>
			{loading ? (
				<p className="m-0 text-ink-soft text-type-menu">{m.list.loading}</p>
			) : uniqueUses.length === 0 ? (
				<p className="m-0 text-ink-soft text-type-menu">{m.media.noUses}</p>
			) : (
				<ul className="m-0 flex min-w-0 list-none flex-col p-0">
					{entryUses.map((use, index) => {
						const query = entryQueriesResult[index];
						const entry = query?.data;
						if (query?.isPending) {
							return (
								<li key={`entry:${use.source_id}`} className="flex h-7 items-center px-2">
									<span className="h-3.5 w-36 animate-pulse rounded-mark bg-fill" />
								</li>
							);
						}
						const rawTitle =
							(typeof entry?.fields.title === "string" && entry.fields.title.trim()) ||
							(typeof entry?.fields.name === "string" && entry.fields.name.trim()) ||
							entry?.slug ||
							"";
						const title = rawTitle || m.list.untitled;
						const canOpen = Boolean(entry && onOpenEntry);
						const href = entry
							? `#/c/${encodeURIComponent(entry.collection)}/${encodeURIComponent(entry.id)}`
							: undefined;
						return (
							<li key={`entry:${use.source_id}`} className="min-w-0">
								{canOpen && entry ? (
									<a
										href={href}
										title={title}
										onClick={(event) => {
											event.preventDefault();
											onOpenEntry?.({
												collection: entry.collection,
												id: entry.id,
												locale: entry.source_locale,
											});
										}}
										className={`flex h-7 w-full min-w-0 items-center gap-2 rounded-control px-2 text-type-label no-underline outline-none hover:bg-fill focus-visible:outline-1 focus-visible:outline-focus focus-visible:ring-4 focus-visible:ring-focus/16 dark:focus-visible:ring-focus/24 ${
											rawTitle ? "font-medium text-ink" : "font-normal text-ink-soft"
										}`}
									>
										<span className="shrink-0 text-ink-soft">
											<Icon icon={FileText} size="sm" />
										</span>
										<span className="min-w-0 flex-1 truncate">{title}</span>
									</a>
								) : (
									<span
										title={title}
										className={`flex h-7 w-full min-w-0 items-center gap-2 px-2 text-type-label ${
											rawTitle ? "text-ink-soft" : "text-ink-soft"
										}`}
									>
										<span className="shrink-0 text-ink-soft">
											<Icon icon={FileText} size="sm" />
										</span>
										<span className="min-w-0 flex-1 truncate">{title}</span>
									</span>
								)}
							</li>
						);
					})}
					{templateUses.map((use) => (
						<li
							key={`template:${use.source_id}`}
							className="flex h-7 min-w-0 items-center gap-2 px-2 text-ink-soft text-type-label"
						>
							<span className="shrink-0 text-ink-soft">
								<Icon icon={FileText} size="sm" />
							</span>
							<span className="min-w-0 flex-1 truncate">{m.media.templateLabel}</span>
						</li>
					))}
				</ul>
			)}
		</section>
	);
}
