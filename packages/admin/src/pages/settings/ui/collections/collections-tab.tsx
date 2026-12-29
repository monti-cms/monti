import {
	Banner,
	Button,
	EmptyState,
	MontiMotion,
	PageSection,
	RailItem,
	RailLayout,
	SegmentedControl,
	Skeleton,
} from "@monti-cms/ui";
import { type UseQueryResult, useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { SiteConfig } from "../../../../data/types.ts";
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
import { InShell, type ShellSlot } from "../shell-slot.tsx";
import { useLeaveCheck } from "../use-leave-check.tsx";
import { CollectionCreate, CollectionInfo } from "./collection-info.tsx";
import { FieldMenu, FieldOutline } from "./field-outline.tsx";
import { FieldCreatePanel, FieldEditPanel, FieldReadPanel } from "./field-panel.tsx";
import { useCollectionsEditing } from "./use-collections-editing.tsx";
import { useExpandedFields } from "./use-expanded-fields.ts";
import { useReturnFocus } from "./use-return-focus.ts";

export interface CollectionsTabProps {
	location: CollectionsLocation;
	onNavigate: NavigateCollections;
	onNotify: (message: string) => void;
	leaveGuard?: LeaveGuard;
	/** 화면 오른쪽 패널 자리. */
	panelSlot: ShellSlot;
	/** 화면 머리 오른쪽. `기본` 보기와 새 컬렉션의 저장 버튼이 선다. */
	headerSlot: ShellSlot;
}

/** 설정 > 컬렉션 탭. 스키마를 처음 읽는 동안과 읽지 못했을 때를 맡고, 읽은 뒤에는 `CollectionsView`가 선다. */
export function CollectionsTab(props: CollectionsTabProps) {
	const client = useAdminClient();
	const schema = useQuery(schemaQueries.get(client));
	// 스키마가 온 뒤에 처음 구독하면 이미 실패한 설정 조회가 저절로 다시 나가, `다시 시도` 안내가 뜨지 않는다.
	const config = useQuery(configQueries.get(client));
	if (schema.data !== undefined)
		return <CollectionsView {...props} config={config} collections={schema.data.collections} />;
	if (schema.isError) return <SettingsLoadError onRetry={() => void schema.refetch()} />;
	return (
		<div className="flex flex-col gap-3 pt-4">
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
	panelSlot,
	headerSlot,
	config,
	collections,
}: CollectionsTabProps & { config: UseQueryResult<SiteConfig>; collections: Collections }) {
	const m = useMessages();
	const t = m.settings.collections;
	const dev = config.data?.dev;
	const [drafting, setDrafting] = useState(false);
	const [saving, setSaving] = useState(false);
	const screen = resolveCollectionsScreen(location, { collections, dev, drafting });
	const work = useCollectionsEditing({
		collections,
		screen,
		onNavigate,
		onNotify,
		onDirtyChange: setDrafting,
		onSavingChange: setSaving,
	});
	const { editing } = work;
	// 보내 둔 초안은 떠나도 저장된다. 줄 옮기기 같은 다른 쓰기가 진행 중이면 초안은 아직 보내지 않은 것이다.
	const leave = useLeaveCheck(leaveGuard, drafting && !saving);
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
		<div className="flex flex-col gap-3 pt-4">
			{config.data === undefined && config.isError ? <ConfigLoadBanner onRetry={() => void config.refetch()} /> : null}
			{work.message ? <Banner tone="error">{work.message}</Banner> : null}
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
			{screen.kind === "empty" || (collection === undefined && !isCreating) ? null : (
				<RailLayout
					label={t.nav}
					rail={
						<>
							{Object.entries(collections).map(([key, { label, fields }]) => (
								<RailItem
									key={key}
									active={key === collection}
									count={Object.keys(fields).length}
									onClick={() => {
										if (key !== collection)
											onNavigate({ collection: key, view: screen.kind === "fields" ? "fields" : undefined });
									}}
								>
									{label || key}
								</RailItem>
							))}
							{isDev ? (
								<RailItem icon={Plus} active={isCreating} onClick={isCreating ? undefined : create}>
									{t.create}
								</RailItem>
							) : null}
						</>
					}
				>
					{isCreating ? (
						<PageSection title={t.create}>
							<CollectionCreate
								editing={editing}
								onCancel={closeCreate}
								onCreated={(key) => onNavigate({ collection: key }, { replace: true, force: true })}
								headerSlot={headerSlot}
							/>
						</PageSection>
					) : null}
					{collection === undefined ? null : (
						<PageSection
							title={<CollectionTitle name={collections[collection]?.label} collection={collection} />}
							actions={
								<SegmentedControl
									aria-label={t.view.label}
									value={screen.kind === "info" ? "info" : "fields"}
									options={[
										{ value: "info", label: t.view.info },
										{ value: "fields", label: t.view.fields },
									]}
									onValueChange={(view) => onNavigate({ collection, view: view === "fields" ? "fields" : undefined })}
								/>
							}
						>
							{screen.kind === "info" ? (
								<CollectionInfo
									key={collection}
									collections={collections}
									collection={collection}
									editing={isDev ? editing : undefined}
									onNavigate={onNavigate}
									onRemove={() => work.askRemoveCollection(collection)}
									headerSlot={headerSlot}
								/>
							) : null}
							{screen.kind === "fields" ? (
								<FieldsView
									screen={screen}
									isDev={isDev}
									collections={collections}
									work={work}
									onNavigate={onNavigate}
									slot={panelSlot}
								/>
							) : null}
						</PageSection>
					)}
				</RailLayout>
			)}
			{work.dialog}
			{leave.dialog}
		</div>
	);
}

/** 고른 컬렉션의 이름과 키. */
function CollectionTitle({ name, collection }: { name?: string; collection: string }) {
	return (
		<span className="flex min-w-0 items-baseline gap-2">
			<span className="min-w-0 truncate">{name || collection}</span>
			<span className="min-w-0 shrink-999 truncate font-mono font-normal text-ink-soft text-type-label">
				{collection}
			</span>
		</span>
	);
}

/** `필드` 보기: 필드 목록과 오른쪽 패널. */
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
	slot: ShellSlot;
}) {
	const openPath = panel && "field" in panel ? panel.field : undefined;
	const createIn = panel && "createIn" in panel ? panel.createIn : undefined;
	const openField = (openPath ?? createIn?.branch)?.split(".")[0];
	const expanded = useExpandedFields(collection, openPath ?? createIn?.branch);
	const actions = isDev ? work.actions : undefined;
	const place = openPath === undefined ? undefined : { collection, path: openPath };
	const close = () => onNavigate({ collection, view: "fields" });
	const list = useReturnFocus({ panelKey: panel && JSON.stringify(panel), isShellOpen: slot.open });
	return (
		<>
			<div {...list}>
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
			</div>
			{place && actions ? (
				<InShell slot={slot}>
					<FieldEditPanel
						key={`${collection}/${place.path}`}
						editing={work.editing}
						place={place}
						menu={<FieldMenu collections={collections} place={place} actions={actions} />}
						onClose={close}
					/>
				</InShell>
			) : place ? (
				<InShell slot={slot}>
					<FieldReadPanel key={place.path} collections={collections} place={place} onClose={close} />
				</InShell>
			) : createIn ? (
				<InShell slot={slot}>
					<FieldCreatePanel
						key={`${collection}/${createIn.branch ?? ""}`}
						editing={work.editing}
						group={createIn}
						onClose={close}
						onCreated={(path) => onNavigate({ collection, field: path }, { replace: true, force: true })}
					/>
				</InShell>
			) : null}
		</>
	);
}
