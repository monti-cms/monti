import {
	Banner,
	Button,
	EmptyState,
	Icon,
	MontiMotion,
	SegmentedControl,
	Skeleton,
	SwitchBar,
	SwitchBarItem,
	Tooltip,
} from "@monti-cms/ui";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { configQueries, schemaQueries } from "../../../../entities/schema/api/queries.ts";
import { useAdminClient } from "../../../../shared/api/provider.tsx";
import { useMessages } from "../../../../shared/i18n/i18n.tsx";
import type { LeaveGuard } from "../../../../shared/lib/leave-guard.ts";
import {
	type CollectionsLocation,
	type CollectionsScreen,
	type NavigateCollections,
	resolveCollectionsScreen,
} from "../../model/collections-location.ts";
import type { Collections } from "../../model/schema-edit.ts";
import { ConfigLoadBanner, SettingsLoadError } from "../settings-load-error.tsx";
import { useLeaveCheck } from "../use-leave-check.tsx";
import { CollectionCreate, CollectionInfo } from "./collection-info.tsx";
import { FieldMenu, FieldOutline } from "./field-outline.tsx";
import { FieldCreatePanel, FieldEditPanel, FieldReadPanel } from "./field-panel.tsx";
import { SidePanel, type SidePanelSlot } from "./side-panel-slot.tsx";
import { useCollectionsEditing } from "./use-collections-editing.tsx";
import { useExpandedFields } from "./use-expanded-fields.ts";

export interface CollectionsTabProps {
	location: CollectionsLocation;
	onNavigate: NavigateCollections;
	onNotify: (message: string) => void;
	leaveGuard?: LeaveGuard;
	slot: SidePanelSlot;
}

/** 설정 > 컬렉션 탭. 스키마를 처음 읽는 동안과 읽지 못했을 때를 맡고, 읽은 뒤에는 `CollectionsView`가 선다. */
export function CollectionsTab(props: CollectionsTabProps) {
	const client = useAdminClient();
	const schema = useQuery(schemaQueries.get(client));
	if (schema.data !== undefined) return <CollectionsView {...props} collections={schema.data.collections} />;
	if (schema.isError) return <SettingsLoadError onRetry={() => void schema.refetch()} />;
	return (
		<div className="flex flex-col gap-3">
			<Skeleton corner="control" height="control" motion="delayed" />
			<Skeleton corner="control" height="control" motion="delayed" />
		</div>
	);
}

function CollectionsView({
	location,
	onNavigate,
	onNotify,
	leaveGuard,
	slot,
	collections,
}: CollectionsTabProps & { collections: Collections }) {
	const m = useMessages();
	const t = m.settings.collections;
	const client = useAdminClient();
	const config = useQuery(configQueries.get(client));
	const dev = config.data?.dev;
	const [drafting, setDrafting] = useState(false);
	const screen = resolveCollectionsScreen(location, { collections, dev, drafting });
	const work = useCollectionsEditing({ collections, screen, onNavigate, onNotify, onDirtyChange: setDrafting });
	const { editing } = work;
	const leave = useLeaveCheck(leaveGuard, drafting && !editing.pending);
	const isDev = dev === true;

	const moveTo = screen.kind === "moveTo" ? screen.collection : undefined;
	const navigateRef = useRef(onNavigate);
	navigateRef.current = onNavigate;
	useEffect(() => {
		if (moveTo !== undefined) navigateRef.current({ collection: moveTo }, { replace: true, force: true });
	}, [moveTo]);

	// 새 컬렉션을 그만두면 마지막으로 보던 컬렉션으로 돌아간다.
	const lastSeen = useRef<string | undefined>(undefined);
	const collection = "collection" in screen ? screen.collection : undefined;
	if (collection !== undefined) lastSeen.current = collection;

	const isCreating = screen.kind === "createCollection";
	const create = () => onNavigate({ new: "collection" });
	const closeCreate = useCallback(() => onNavigate({ collection: lastSeen.current }), [onNavigate]);

	return (
		<div className="flex flex-col gap-3">
			{config.data === undefined && config.isError ? <ConfigLoadBanner onRetry={() => void config.refetch()} /> : null}
			{work.message ? <Banner tone="error">{work.message}</Banner> : null}
			{Object.keys(collections).length > 0 || isCreating ? (
				<SwitchBar
					label={t.nav}
					end={
						collection === undefined ? null : (
							<SegmentedControl
								aria-label={t.view.label}
								fullWidth
								value={screen.kind === "info" ? "info" : "fields"}
								options={[
									{ value: "info", label: t.view.info },
									{ value: "fields", label: t.view.fields },
								]}
								onValueChange={(view) => onNavigate({ collection, view: view === "info" ? "info" : undefined })}
							/>
						)
					}
				>
					{Object.entries(collections).map(([key, { label }]) => (
						<SwitchBarItem
							key={key}
							active={key === collection}
							onClick={() => {
								if (key !== collection) onNavigate({ collection: key, view: location.view });
							}}
						>
							{label || key}
						</SwitchBarItem>
					))}
					{isCreating ? <SwitchBarItem active>{t.create}</SwitchBarItem> : null}
					{isDev && !isCreating ? (
						<Tooltip label={t.create}>
							<Button variant="quiet" size="sm" iconOnly aria-label={t.create} onClick={create}>
								<Icon icon={Plus} size="sm" />
							</Button>
						</Tooltip>
					) : null}
				</SwitchBar>
			) : null}
			{screen.kind === "empty" ? (
				<div className="flex min-h-60 items-center justify-center py-12">
					<EmptyState
						illustration={<MontiMotion state="empty" size="lg" />}
						title={t.empty.title}
						description={isDev ? t.empty.description : undefined}
						action={
							isDev ? (
								<Button variant="primary" onClick={create}>
									{t.create}
								</Button>
							) : undefined
						}
					/>
				</div>
			) : null}
			{isCreating ? (
				<CollectionCreate
					editing={editing}
					onCancel={closeCreate}
					onCreated={(key) => onNavigate({ collection: key }, { replace: true, force: true })}
				/>
			) : null}
			{screen.kind === "info" ? (
				<CollectionInfo
					key={screen.collection}
					collections={collections}
					collection={screen.collection}
					editing={isDev ? editing : undefined}
					onNavigate={onNavigate}
					onRemove={() => work.askRemoveCollection(screen.collection)}
				/>
			) : null}
			{screen.kind === "fields" ? (
				<FieldsView
					screen={screen}
					isDev={isDev}
					collections={collections}
					work={work}
					onNavigate={onNavigate}
					slot={slot}
				/>
			) : null}
			{dev === false && screen.kind !== "empty" ? (
				<p className="m-0 text-ink-soft text-type-caption">{m.settings.devOnlyNote}</p>
			) : null}
			{work.dialog}
			{leave.dialog}
		</div>
	);
}

/** `필드` 보기: 왼쪽 목록과 오른쪽 패널. */
function FieldsView({
	screen: { collection, panel },
	isDev,
	collections,
	work,
	onNavigate,
	slot,
}: {
	screen: Extract<CollectionsScreen, { kind: "fields" }>;
	isDev: boolean;
	collections: Collections;
	work: ReturnType<typeof useCollectionsEditing>;
	onNavigate: NavigateCollections;
	slot: SidePanelSlot;
}) {
	const openPath = panel && "field" in panel ? panel.field : undefined;
	const createIn = panel && "createIn" in panel ? panel.createIn : undefined;
	const openField = (openPath ?? createIn?.branch)?.split(".")[0];
	const expanded = useExpandedFields(collection, openPath ?? createIn?.branch);
	const actions = isDev ? work.actions : undefined;
	const place = openPath === undefined ? undefined : { collection, path: openPath };
	const close = () => onNavigate({ collection });
	return (
		<>
			<FieldOutline
				collections={collections}
				collection={collection}
				openPath={openPath}
				openField={openField}
				isExpanded={expanded.has}
				onToggle={expanded.toggle}
				onOpen={(path) => (path === openPath ? expanded.expand(path) : onNavigate({ collection, field: path }))}
				onCreate={(branch) => onNavigate({ collection, new: "field", in: branch })}
				actions={actions}
			/>
			{place && actions ? (
				<SidePanel slot={slot}>
					<FieldEditPanel
						key={`${collection}/${place.path}`}
						editing={work.editing}
						place={place}
						menu={<FieldMenu collections={collections} place={place} actions={actions} />}
						onClose={close}
					/>
				</SidePanel>
			) : place ? (
				<SidePanel slot={slot}>
					<FieldReadPanel collections={collections} place={place} onClose={close} />
				</SidePanel>
			) : createIn ? (
				<SidePanel slot={slot}>
					<FieldCreatePanel
						key={`${collection}/${createIn.branch ?? ""}`}
						editing={work.editing}
						group={createIn}
						onClose={close}
						onCreated={(path) => onNavigate({ collection, field: path }, { replace: true, force: true })}
					/>
				</SidePanel>
			) : null}
		</>
	);
}
