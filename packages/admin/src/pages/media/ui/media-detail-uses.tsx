import { useQueries, useQuery } from "@tanstack/react-query";
import { FileText } from "lucide-react";
import { useMemo } from "react";
import type { MediaDetail } from "../../../data/types.ts";
import { entryQueries } from "../../../entities/entry/api/queries.ts";
import { entryPath, titleOf } from "../../../entities/entry/model/entry.ts";
import { resolvePluginMediaUses } from "../../../entities/plugin/model/media-uses.ts";
import { usePlugins } from "../../../entities/plugin/ui/plugins-provider.tsx";
import { schemaQueries } from "../../../entities/schema/api/queries.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { useHrefOf } from "../../../shared/lib/admin-address.ts";
import { dedupeMediaUses } from "../model/media-model.ts";
import { MediaPluginUse } from "./media-plugin-use.tsx";
import { MediaUseRow, MediaUseSkeleton } from "./media-use-row.tsx";

export interface OpenEntryTarget {
	collection: string;
	id: string;
	locale: string;
}

/** 상세 패널 하단 `쓰는 곳` 구역: 중복 합산 + 글 제목 비동기 조회(로딩 중 스켈레톤) + 템플릿 라벨 + 플러그인 출처. */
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
	const hrefOf = useHrefOf();
	const client = useAdminClient();
	const schemaQuery = useQuery(schemaQueries.get(client));

	const uniqueUses = useMemo(() => dedupeMediaUses(uses), [uses]);
	const entryUses = useMemo(() => uniqueUses.filter((use) => use.source_kind === "entry"), [uniqueUses]);
	const templateUses = useMemo(() => uniqueUses.filter((use) => use.source_kind === "template"), [uniqueUses]);
	const pluginUses = useMemo(
		() => uniqueUses.filter((use) => use.source_kind !== "entry" && use.source_kind !== "template"),
		[uniqueUses],
	);
	const plugins = usePlugins();
	const resolvers = useMemo(
		() => new Map(resolvePluginMediaUses(plugins).map((use) => [use.kind, use] as const)),
		[plugins],
	);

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
						const rawTitle = entry ? titleOf(entry, schemaQuery.data).trim() || entry.slug || "" : "";
						const link =
							entry && onOpenEntry
								? {
										href: hrefOf(entryPath(entry)),
										onOpen: () =>
											onOpenEntry({ collection: entry.collection, id: entry.id, locale: entry.source_locale }),
									}
								: undefined;
						return (
							<li key={`entry:${use.source_id}`} className="min-w-0">
								{query?.isPending ? (
									<MediaUseSkeleton />
								) : (
									<MediaUseRow icon={FileText} title={rawTitle || m.list.untitled} soft={!rawTitle} link={link} />
								)}
							</li>
						);
					})}
					{templateUses.map((use) => (
						<li key={`template:${use.source_id}`} className="min-w-0">
							<MediaUseRow icon={FileText} title={m.media.templateLabel} />
						</li>
					))}
					{pluginUses.map(({ source_kind: kind, source_id: sourceId }) => (
						<li key={`${kind}:${sourceId}`} className="min-w-0">
							<MediaPluginUse kind={kind} sourceId={sourceId} use={resolvers.get(kind)} />
						</li>
					))}
				</ul>
			)}
		</section>
	);
}
