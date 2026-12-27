import { Banner, Button, EmptyState, Icon, MontiMotion, PageCanvas, Skeleton } from "@monti-cms/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Schema } from "../../../data/types.ts";
import { configQueries, schemaQueries } from "../../../entities/schema/api/queries.ts";
import { isSameActiveSession, sessionEpochOf } from "../../../entities/session/api/queries.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { useScopedWriteLock } from "../../../shared/lib/use-write-lock.ts";
import {
	findCollectionReferences,
	moveConditionalSubfield,
	moveField,
	upsertCollection,
} from "../model/schema-edit-model.ts";
import { describeCollectionFields } from "../model/settings-model.ts";
import { CollectionDialog, type CollectionDialogState } from "./collection-dialog.tsx";
import { CollectionsDeleteDialog, type DeleteConfirmState } from "./collections-delete-dialog.tsx";
import { CollectionsHeader } from "./collections-header.tsx";
import { CollectionsFieldTable } from "./collections-table.tsx";
import { FieldDialog, type FieldDialogState } from "./field-dialog.tsx";
import {
	ConfigLoadErrorBanner,
	refreshSchemaOnConflict,
	reportSettingsWriteError,
	SettingsLoadError,
	useMountedRef,
} from "./settings-load-error.tsx";

export interface CollectionsTabProps {
	onNotify: (message: string) => void;
}

/** 설정 > 컬렉션 탭. 운영 서버는 읽기 전용, 개발 서버(`config.dev === true`)는 컬렉션·필드·조건부 하위 필드 편집을 제공한다. */
export function CollectionsTab({ onNotify }: CollectionsTabProps) {
	const client = useAdminClient();
	const queryClient = useQueryClient();
	const m = useMessages();
	const lock = useScopedWriteLock(queryClient, `settings.schema:${sessionEpochOf(queryClient)}`);
	const mountedRef = useMountedRef();
	const nextOpenId = useRef(1);

	const schemaQuery = useQuery(schemaQueries.get(client));
	const configQuery = useQuery(configQueries.get(client));
	const isDev = configQuery.data?.dev === true;
	const configLoadError = configQuery.data === undefined && configQuery.isError;

	const [selectedKey, setSelectedKey] = useState<string | null>(null);
	const [bannerError, setBannerError] = useState<string | null>(null);
	const [collectionDialog, setCollectionDialog] = useState<CollectionDialogState>(null);
	const [fieldDialog, setFieldDialog] = useState<FieldDialogState>(null);
	const [deleteConfirm, setDeleteConfirm] = useState<DeleteConfirmState>(null);
	const openDialogRef = useRef<"collection" | "field" | null>(null);
	openDialogRef.current = collectionDialog ? "collection" : fieldDialog ? "field" : null;

	useEffect(() => {
		if (isDev) return;
		setCollectionDialog(null);
		setFieldDialog(null);
		setDeleteConfirm(null);
	}, [isDev]);

	const collections = useMemo(() => Object.entries(schemaQuery.data?.collections ?? {}), [schemaQuery.data]);
	const activeEntry = useMemo(() => {
		if (collections.length === 0) return null;
		return collections.find(([key]) => key === selectedKey) ?? collections[0];
	}, [collections, selectedKey]);
	const described = useMemo(() => (activeEntry ? describeCollectionFields(activeEntry[1].fields) : []), [activeEntry]);

	const commitCollections = async (
		nextCollections: Schema["collections"],
		expectedCollections: Schema["collections"],
		options?: { selectKey?: string; closeDialog?: "collection" | "field"; rethrow?: boolean },
	) => {
		if (!isDev) return;
		const epochAtStart = sessionEpochOf(queryClient);
		let caught: unknown = null;
		let ran = false;
		await lock.run(async () => {
			ran = true;
			if (mountedRef.current) setBannerError(null);
			try {
				const updated = await client.schema.update({
					collections: nextCollections,
					expected: { collections: expectedCollections },
				});
				if (!isSameActiveSession(queryClient, epochAtStart)) return;
				queryClient.setQueryData(schemaQueries.get(client).queryKey, updated);
				await queryClient.invalidateQueries({ queryKey: schemaQueries.all });
				if (!isSameActiveSession(queryClient, epochAtStart)) return;
				if (mountedRef.current) {
					if (options?.selectKey !== undefined) setSelectedKey(options.selectKey);
					if (options?.closeDialog === "collection") setCollectionDialog(null);
					if (options?.closeDialog === "field") setFieldDialog(null);
				}
				onNotify(m.settings.saved);
			} catch (error) {
				caught = error;
				const fresh = await refreshSchemaOnConflict(client, queryClient, epochAtStart, error);
				if (fresh && mountedRef.current) {
					setCollectionDialog((prev) => (prev ? { ...prev, baseCollections: fresh.collections } : null));
					setFieldDialog((prev) => (prev ? { ...prev, baseCollections: fresh.collections } : null));
				}
				const handledInOpenDialog =
					options?.rethrow === true && mountedRef.current && openDialogRef.current === options.closeDialog;
				if (!handledInOpenDialog) {
					reportSettingsWriteError({
						queryClient,
						epochAtStart,
						mounted: mountedRef.current,
						error,
						messages: m,
						onBanner: setBannerError,
						onNotify,
					});
				}
			}
		});
		if (ran && caught !== null && options?.rethrow) throw caught;
	};

	if (schemaQuery.data === undefined) {
		if (schemaQuery.isError) return <SettingsLoadError onRetry={() => void schemaQuery.refetch()} />;
		return (
			<div className="flex flex-col gap-3 pt-4">
				<Skeleton corner="control" height="control" motion="delayed" />
				<Skeleton corner="control" height="control" motion="delayed" />
			</div>
		);
	}

	const schema = schemaQuery.data;
	const openCreateCollection = () => {
		setBannerError(null);
		setCollectionDialog({ openId: nextOpenId.current++, kind: "create", baseCollections: schema.collections });
	};

	const handleDeleteCollectionClick = (key: string, label: string) => {
		const refs = findCollectionReferences(schema.collections, key);
		if (refs.length > 0) {
			const names = refs.map((refKey) => schema.collections[refKey]?.label ?? refKey).join(", ");
			setBannerError(m.settings.collections.referencedBy(names));
			return;
		}
		setBannerError(null);
		setDeleteConfirm({ kind: "collection", key, label, baseCollections: schema.collections });
	};

	const dialogs = (
		<>
			<CollectionDialog
				state={collectionDialog}
				pending={lock.pending}
				onClose={() => setCollectionDialog(null)}
				onCommit={(next, expected, selectKey) =>
					commitCollections(next, expected, { selectKey, closeDialog: "collection", rethrow: true })
				}
			/>
			<FieldDialog
				state={fieldDialog}
				pending={lock.pending}
				onClose={() => setFieldDialog(null)}
				onCommit={(next, expected) => commitCollections(next, expected, { closeDialog: "field", rethrow: true })}
			/>
			<CollectionsDeleteDialog
				target={deleteConfirm}
				onClose={() => setDeleteConfirm(null)}
				onCommit={(next, expected, selectKey) => void commitCollections(next, expected, { selectKey })}
			/>
		</>
	);

	const content =
		activeEntry === null ? (
			<>
				{configLoadError ? <ConfigLoadErrorBanner onRetry={() => void configQuery.refetch()} /> : null}
				{bannerError ? <Banner tone="error">{bannerError}</Banner> : null}
				<PageCanvas>
					<div className="flex min-h-60 flex-1 items-center justify-center py-20">
						<EmptyState
							illustration={<MontiMotion state="empty" size="lg" />}
							title={m.settings.collections.empty.title}
							description={m.settings.collections.empty.description}
							action={
								isDev ? (
									<Button variant="primary" disabled={lock.pending} onClick={openCreateCollection}>
										<Icon icon={Plus} size="sm" />
										{m.settings.collections.addCollection}
									</Button>
								) : undefined
							}
						/>
					</div>
				</PageCanvas>
			</>
		) : (
			(() => {
				const [activeKey, activeCollection] = activeEntry;
				const baseCollections = schema.collections;
				const commitActiveCol = (nextCol: typeof activeCollection) =>
					void commitCollections(upsertCollection(baseCollections, activeKey, nextCol), baseCollections);
				return (
					<>
						<CollectionsHeader
							collections={collections}
							activeKey={activeKey}
							activeCollection={activeCollection}
							fieldCount={described.length}
							isDev={isDev}
							pending={lock.pending}
							configLoadError={configLoadError}
							bannerError={bannerError}
							onRetryConfig={() => void configQuery.refetch()}
							onSelectCollection={(key) => {
								setSelectedKey(key);
								setBannerError(null);
							}}
							onCreateCollection={openCreateCollection}
							onEditCollection={() =>
								setCollectionDialog({
									openId: nextOpenId.current++,
									kind: "edit",
									key: activeKey,
									initial: activeCollection,
									baseCollections,
								})
							}
							onDeleteCollection={() => handleDeleteCollectionClick(activeKey, activeCollection.label ?? activeKey)}
							onCreateField={() =>
								setFieldDialog({
									openId: nextOpenId.current++,
									kind: "create",
									collectionKey: activeKey,
									baseCollections,
								})
							}
						/>
						<CollectionsFieldTable
							schema={schema}
							collection={activeCollection}
							described={described}
							isDev={isDev}
							pending={lock.pending}
							onEditField={(fieldKey, field) =>
								setFieldDialog({
									openId: nextOpenId.current++,
									kind: "edit",
									collectionKey: activeKey,
									fieldKey,
									initial: field,
									baseCollections,
								})
							}
							onAddSubfield={(fieldKey, branches) =>
								setFieldDialog({
									openId: nextOpenId.current++,
									kind: "createSub",
									collectionKey: activeKey,
									fieldKey,
									branches,
									baseCollections,
								})
							}
							onMoveField={(fieldKey, delta) => commitActiveCol(moveField(activeCollection, fieldKey, delta))}
							onDeleteField={(fieldKey, label) =>
								setDeleteConfirm({ kind: "field", collectionKey: activeKey, fieldKey, label, baseCollections })
							}
							onEditSubfield={(fieldKey, branch, subKey, sub) =>
								setFieldDialog({
									openId: nextOpenId.current++,
									kind: "editSub",
									collectionKey: activeKey,
									fieldKey,
									branch,
									subKey,
									initial: sub,
									baseCollections,
								})
							}
							onMoveSubfield={(fieldKey, branch, subKey, delta) =>
								commitActiveCol(moveConditionalSubfield(activeCollection, fieldKey, branch, subKey, delta))
							}
							onDeleteSubfield={(fieldKey, branch, subKey, label) =>
								setDeleteConfirm({
									kind: "subfield",
									collectionKey: activeKey,
									fieldKey,
									branch,
									subKey,
									label,
									baseCollections,
								})
							}
						/>
					</>
				);
			})()
		);

	return (
		<>
			{content}
			{dialogs}
		</>
	);
}
