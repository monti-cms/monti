import { Badge, Banner, Button, CountBadge, Icon } from "@monti-cms/ui";
import { Pencil, Plus, Trash2 } from "lucide-react";
import type { Collection } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { ConfigLoadErrorBanner } from "./settings-load-error.tsx";

interface CollectionsHeaderProps {
	collections: readonly [string, Collection][];
	activeKey: string;
	activeCollection: Collection;
	fieldCount: number;
	isDev: boolean;
	pending: boolean;
	configLoadError: boolean;
	bannerError: string | null;
	onRetryConfig: () => void;
	onSelectCollection: (key: string) => void;
	onCreateCollection: () => void;
	onEditCollection: () => void;
	onDeleteCollection: () => void;
	onCreateField: () => void;
}

/** 컬렉션 탭 상단: 전환 버튼 줄, 현재 컬렉션 요약 헤더, 개발 서버 편집 버튼. */
export function CollectionsHeader({
	collections,
	activeKey,
	activeCollection,
	fieldCount,
	isDev,
	pending,
	configLoadError,
	bannerError,
	onRetryConfig,
	onSelectCollection,
	onCreateCollection,
	onEditCollection,
	onDeleteCollection,
	onCreateField,
}: CollectionsHeaderProps) {
	const m = useMessages();
	return (
		<div className="flex flex-col gap-4 pt-4 pb-4">
			{configLoadError ? <ConfigLoadErrorBanner onRetry={onRetryConfig} /> : null}
			{bannerError ? <Banner tone="error">{bannerError}</Banner> : null}
			<div className="flex flex-wrap items-center gap-2">
				{collections.map(([key, col]) => {
					const active = key === activeKey;
					return (
						<Button
							key={key}
							variant={active ? "primary" : "secondary"}
							size="sm"
							aria-pressed={active}
							onClick={() => onSelectCollection(key)}
						>
							<span>{col.label ?? key}</span>
							<CountBadge tone={active ? "primary" : "neutral"}>{Object.keys(col.fields).length}</CountBadge>
						</Button>
					);
				})}
				{isDev ? (
					<Button variant="quiet" size="sm" disabled={pending} onClick={onCreateCollection}>
						<Icon icon={Plus} size="sm" />
						{m.settings.collections.addCollection}
					</Button>
				) : null}
			</div>

			<div className="flex flex-wrap items-start justify-between gap-3">
				<div className="flex flex-col gap-1">
					<div className="flex flex-wrap items-center gap-2">
						<h2 className="m-0 font-bold text-ink text-type-heading">{activeCollection.label ?? activeKey}</h2>
						<span className="font-mono text-ink-soft text-type-caption">{activeKey}</span>
						<Badge>{activeCollection.body ? m.settings.collections.body : m.settings.collections.fieldOnly}</Badge>
						<span className="text-ink-soft text-type-caption tabular-nums">
							{m.settings.collections.fields(fieldCount)}
						</span>
					</div>
					{activeCollection.description ? (
						<p className="m-0 text-ink-soft text-type-caption">{activeCollection.description}</p>
					) : null}
				</div>
				{isDev ? (
					<div className="flex items-center gap-1.5">
						<Button variant="quiet" size="sm" disabled={pending} onClick={onEditCollection}>
							<Icon icon={Pencil} size="sm" />
							{m.settings.collections.editCollection}
						</Button>
						<Button variant="quiet" size="sm" disabled={pending} onClick={onDeleteCollection}>
							<Icon icon={Trash2} size="sm" />
							{m.settings.collections.deleteCollection}
						</Button>
						<Button variant="brand" size="sm" disabled={pending} onClick={onCreateField}>
							<Icon icon={Plus} size="sm" />
							{m.settings.collections.addField}
						</Button>
					</div>
				) : null}
			</div>
		</div>
	);
}
