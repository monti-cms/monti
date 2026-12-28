import { Button, DetailItem, DetailList, Icon, ItemLink, SectionStack, StackSection } from "@monti-cms/ui";
import { ChevronRight } from "lucide-react";
import type { MouseEvent } from "react";
import type { Collection } from "../../../../data/types.ts";
import { useMessages } from "../../../../shared/i18n/i18n.tsx";
import { useHrefOf } from "../../../../shared/lib/admin-address.ts";
import { type CollectionsLocation, collectionsPath } from "../../model/collections-location.ts";
import { type CollectionDraft, collectionDraftOf, EMPTY_COLLECTION_DRAFT } from "../../model/schema-draft.ts";
import { type Collections, usesOfCollection } from "../../model/schema-edit.ts";
import { planCollectionCreate, planCollectionEdit } from "../../model/schema-save.ts";
import { BodySwitch, EditorForm, IdentityFields, SaveButtons, SaveConfirm } from "./editor-parts.tsx";
import { type CollectionsEditing, useSchemaEditor } from "./use-schema-editor.ts";

// 컬렉션의 `기본` 보기와 새 컬렉션 폼.

/** 컬렉션 자체의 값을 고치는 폼. 키는 만든 뒤에 바꿀 수 없다. */
function InfoForm({ editing, collection }: { editing: CollectionsEditing; collection: string }) {
	const m = useMessages().settings.collections;
	const editor = useSchemaEditor<CollectionDraft>(editing, {
		read: (collections) => {
			const found = collections[collection];
			return found && collectionDraftOf(collection, found);
		},
		plan: ({ base, expected, written }, confirmed) =>
			planCollectionEdit(expected, collection, {
				base: base[collection] as Collection,
				written,
				bodyConfirmed: confirmed?.kind === "confirmBody",
			}),
	});
	return (
		<>
			<EditorForm editor={editor}>
				<DetailList>
					<DetailItem label={m.key} mono>
						{collection}
					</DetailItem>
				</DetailList>
				<IdentityFields editor={editor} />
				<BodySwitch editor={editor} />
				<SaveButtons editor={editor} />
			</EditorForm>
			<SaveConfirm editor={editor} />
		</>
	);
}

function InfoDetails({ collections, collection }: { collections: Collections; collection: string }) {
	const m = useMessages().settings.collections;
	const found = collections[collection];
	return (
		<DetailList>
			<DetailItem label={m.label}>{found?.label || collection}</DetailItem>
			<DetailItem label={m.key} mono>
				{collection}
			</DetailItem>
			{found?.description ? <DetailItem label={m.description}>{found.description}</DetailItem> : null}
			<DetailItem label={m.body}>{found?.body ? m.bodyOn : m.bodyOff}</DetailItem>
		</DetailList>
	);
}

interface CollectionInfoProps {
	collections: Collections;
	collection: string;
	/** 없으면 읽기 전용이다. */
	editing?: CollectionsEditing;
	onNavigate: (next: CollectionsLocation) => void;
	onRemove: () => void;
}

/** `기본` 보기: 컬렉션의 값 · 쓰는 곳 · 삭제. 다른 컬렉션이 가리키면 지울 수 없다. */
export function CollectionInfo({ collections, collection, editing, onNavigate, onRemove }: CollectionInfoProps) {
	const m = useMessages().settings.collections;
	const hrefOf = useHrefOf();
	const uses = usesOfCollection(collections, collection);
	const users = [...new Set(uses.filter((use) => use.collection !== collection).map((use) => use.collectionLabel))];
	const follow = (event: MouseEvent, next: CollectionsLocation) => {
		if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
		event.preventDefault();
		onNavigate(next);
	};
	return (
		<SectionStack fit="page">
			<StackSection>
				{editing ? (
					<InfoForm editing={editing} collection={collection} />
				) : (
					<InfoDetails collections={collections} collection={collection} />
				)}
			</StackSection>
			{uses.length > 0 ? (
				<StackSection title={m.uses}>
					<ul className="m-0 flex list-none flex-col gap-1 p-0">
						{uses.map(({ collection: user, path, collectionLabel, fieldLabel }) => {
							const next = { collection: user, field: path };
							return (
								<li key={`${user}/${path}`} className="flex">
									<ItemLink
										tone="medium"
										href={hrefOf(collectionsPath(next))}
										aria-label={`${collectionLabel} › ${fieldLabel}`}
										onClick={(event) => follow(event, next)}
									>
										<span className="inline-flex max-w-full items-center gap-1.5 text-type-control">
											{collectionLabel}
											<Icon icon={ChevronRight} size="sm" soft />
											{fieldLabel}
										</span>
									</ItemLink>
								</li>
							);
						})}
					</ul>
				</StackSection>
			) : null}
			{editing ? (
				<StackSection title={m.removeCollection} layout="row">
					{users.length > 0 ? (
						<span className="min-w-0 text-ink-soft text-type-control">{m.usedBy(users)}</span>
					) : (
						<Button variant="danger" disabled={editing.pending} onClick={onRemove}>
							{m.remove}
						</Button>
					)}
				</StackSection>
			) : null}
		</SectionStack>
	);
}

/** 새 컬렉션 폼. 만들면 그 컬렉션의 필드 보기가 열린다. */
export function CollectionCreate({
	editing,
	onCancel,
	onCreated,
}: {
	editing: CollectionsEditing;
	onCancel: () => void;
	onCreated: (collection: string) => void;
}) {
	const m = useMessages();
	const editor = useSchemaEditor<CollectionDraft>(editing, {
		read: () => EMPTY_COLLECTION_DRAFT,
		plan: ({ expected, written }) => planCollectionCreate(expected, written),
		onSaved: (_updated, written) => onCreated(written.key.trim()),
	});
	return (
		<EditorForm editor={editor}>
			<IdentityFields editor={editor} withKey />
			<BodySwitch editor={editor} />
			<div className="flex items-center gap-2">
				<Button type="submit" variant="primary" disabled={!editor.dirty || editor.pending}>
					{m.settings.collections.createConfirm}
				</Button>
				<Button variant="quiet" disabled={editor.pending} onClick={onCancel}>
					{m.cancel}
				</Button>
			</div>
		</EditorForm>
	);
}
