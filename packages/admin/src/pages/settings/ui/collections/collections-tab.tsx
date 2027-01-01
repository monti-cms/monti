import {
	Button,
	EmptyState,
	MontiMotion,
	PageSection,
	RailItem,
	RailLayout,
	SegmentedControl,
	Skeleton,
	ToggleButton,
} from "@monti-cms/ui";
import { Plus } from "lucide-react";
import { type RefObject, useCallback, useEffect, useRef } from "react";
import { collectionIconOf } from "../../../../entities/schema/ui/collection-icon.ts";
import { useMessages } from "../../../../shared/i18n/i18n.tsx";
import type { LeaveCheck } from "../../../../shared/lib/leave-guard.ts";
import {
	type CollectionsLocation,
	type CollectionsScreen,
	type NavigateCollections,
	resolveCollectionsScreen,
} from "../../model/collections-location.ts";
import { DevOnlyTitle } from "../read-only-badge.tsx";
import { ConfigLoadBanner, SettingsLoadError } from "../settings-load-error.tsx";
import { InShell, type ShellSlot } from "../shell-slot.tsx";
import type { SettingsWork } from "../use-settings-work.ts";
import { CollectionCreate, CollectionInfo } from "./collection-info.tsx";
import { type FieldActions, FieldMenu, FieldOutline } from "./field-outline.tsx";
import { FieldCreatePanel, FieldEditPanel, FieldReadPanel } from "./field-panel.tsx";
import { FormPreviewPanel } from "./form-preview-panel.tsx";
import { useCollectionActions } from "./use-collection-actions.ts";
import { useExpandedFields } from "./use-expanded-fields.ts";
import { useReturnFocus } from "./use-return-focus.ts";

export interface CollectionsTabProps {
	location: CollectionsLocation;
	onNavigate: NavigateCollections;
	work: SettingsWork;
	/** 화면 오른쪽 패널 자리. */
	panelSlot: ShellSlot;
	/** 옮기면 잃는 것이 있을 때 먼저 묻는다. */
	confirmLeave: LeaveCheck["confirmLeave"];
}

/** 설정 > 컬렉션 탭. 스키마를 처음 읽는 동안과 읽지 못했을 때를 맡고, 읽은 뒤에는 `CollectionsView`가 선다. */
export function CollectionsTab(props: CollectionsTabProps) {
	const { schema } = props.work;
	if (schema.data !== undefined) return <CollectionsView {...props} />;
	if (schema.isError) return <SettingsLoadError onRetry={() => void schema.refetch()} />;
	return (
		<div className="flex flex-col gap-3 pt-4">
			<Skeleton corner="control" height="control" motion="delayed" />
			<Skeleton corner="control" height="control" motion="delayed" />
		</div>
	);
}

function CollectionsView({ location, onNavigate, work, panelSlot, confirmLeave }: CollectionsTabProps) {
	const m = useMessages();
	const t = m.settings.collections;
	const { config, collections, isDev, isReadOnly, creating } = work;
	const screen = resolveCollectionsScreen(location, {
		collections,
		dev: isDev || isReadOnly ? isDev : undefined,
		drafting: creating !== null,
	});
	const actions = useCollectionActions({ work, screen, onNavigate, confirmLeave });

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

	const previewButton = useRef<HTMLButtonElement>(null);
	const isPreviewing = screen.kind === "fields" && screen.panel !== undefined && "preview" in screen.panel;
	const isCreating = screen.kind === "createCollection";
	const create = () => onNavigate({ new: "collection" });
	const closeCreate = useCallback(() => onNavigate({ collection: lastSeen.current }), [onNavigate]);

	return (
		<div className="flex flex-col gap-3 pt-4">
			{config.data === undefined && config.isError ? <ConfigLoadBanner onRetry={() => void config.refetch()} /> : null}
			{screen.kind === "empty" ? (
				<div className="flex min-h-60 items-center justify-center py-12">
					<EmptyState
						illustration={<MontiMotion state="empty" size="lg" />}
						title={<DevOnlyTitle isReadOnly={isReadOnly}>{t.empty.title}</DevOnlyTitle>}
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
							{Object.entries(collections).map(([key, { label, icon, fields }]) => (
								<RailItem
									key={key}
									icon={collectionIconOf(key, icon)}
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
								key={work.epoch}
								work={work}
								onCancel={closeCreate}
								onCreated={(key) => onNavigate({ collection: key }, { replace: true, force: true })}
							/>
						</PageSection>
					) : null}
					{collection === undefined ? null : (
						<PageSection
							title={
								<CollectionTitle
									name={collections[collection]?.label}
									collection={collection}
									isReadOnly={isReadOnly}
								/>
							}
							actions={
								<>
									{screen.kind === "fields" ? (
										<ToggleButton
											ref={previewButton}
											pressed={isPreviewing}
											onClick={() =>
												onNavigate(isPreviewing ? { collection, view: "fields" } : { collection, preview: "form" })
											}
										>
											{t.preview.open}
										</ToggleButton>
									) : null}
									<SegmentedControl
										aria-label={t.view.label}
										value={screen.kind === "info" ? "info" : "fields"}
										options={[
											{ value: "info", label: t.view.info },
											{ value: "fields", label: t.view.fields },
										]}
										onValueChange={(view) => onNavigate({ collection, view: view === "fields" ? "fields" : undefined })}
									/>
								</>
							}
						>
							{screen.kind === "info" ? (
								<CollectionInfo
									key={collection}
									work={work}
									collection={collection}
									onNavigate={onNavigate}
									onRemove={() => actions.removeCollection(collection)}
								/>
							) : null}
							{screen.kind === "fields" ? (
								<FieldsView
									screen={screen}
									work={work}
									actions={isDev ? actions.field : undefined}
									onNavigate={onNavigate}
									slot={panelSlot}
									previewButton={previewButton}
								/>
							) : null}
						</PageSection>
					)}
				</RailLayout>
			)}
		</div>
	);
}

/** 고른 컬렉션의 이름과 키. */
function CollectionTitle({ name, collection, isReadOnly }: { name?: string; collection: string; isReadOnly: boolean }) {
	return (
		<DevOnlyTitle isReadOnly={isReadOnly}>
			<span className="flex min-w-0 items-baseline gap-2">
				<span className="min-w-0 truncate">{name || collection}</span>
				<span className="min-w-0 shrink-999 truncate font-mono font-normal text-ink-soft text-type-label">
					{collection}
				</span>
			</span>
		</DevOnlyTitle>
	);
}

/** `필드` 보기: 필드 목록과 오른쪽 패널. */
function FieldsView({
	screen: { collection, panel },
	work,
	actions,
	onNavigate,
	slot,
	previewButton,
}: {
	screen: Extract<CollectionsScreen, { kind: "fields" }>;
	work: SettingsWork;
	/** 없으면 읽기 전용이다. */
	actions?: FieldActions;
	onNavigate: NavigateCollections;
	slot: ShellSlot;
	/** 폼 미리보기를 여닫는 버튼. 미리보기가 닫히면 초점이 여기로 돌아온다. */
	previewButton: RefObject<HTMLButtonElement | null>;
}) {
	const openPath = panel && "field" in panel ? panel.field : undefined;
	const createIn = panel && "createIn" in panel ? panel.createIn : undefined;
	const isPreviewing = panel !== undefined && "preview" in panel;
	const openField = (openPath ?? createIn?.branch)?.split(".")[0];
	const expanded = useExpandedFields(collection, openPath ?? createIn?.branch);
	const { collections } = work;
	const place = openPath === undefined ? undefined : { collection, path: openPath };
	const close = () => onNavigate({ collection, view: "fields" });
	const list = useReturnFocus({
		panelKey: panel && JSON.stringify(panel),
		previewButton: isPreviewing ? previewButton : undefined,
		isShellOpen: slot.open,
	});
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
						work={work}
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
						key={`${work.epoch}/${collection}/${createIn.branch ?? ""}`}
						work={work}
						group={createIn}
						onClose={close}
						onCreated={(path) => onNavigate({ collection, field: path }, { replace: true, force: true })}
					/>
				</InShell>
			) : isPreviewing ? (
				<InShell slot={slot}>
					<FormPreviewPanel
						key={`${work.epoch}/${collection}`}
						fields={collections[collection]?.fields ?? {}}
						onClose={close}
					/>
				</InShell>
			) : null}
		</>
	);
}
