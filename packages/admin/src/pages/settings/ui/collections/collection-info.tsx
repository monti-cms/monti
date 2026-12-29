import { Button, DetailItem, DetailList, Icon, ItemLink, SectionStack, StackSection } from "@monti-cms/ui";
import { ChevronRight } from "lucide-react";
import { type MouseEvent, useId } from "react";
import type { Collection } from "../../../../data/types.ts";
import { useMessages } from "../../../../shared/i18n/i18n.tsx";
import { useHrefOf } from "../../../../shared/lib/admin-address.ts";
import { type CollectionsLocation, collectionsPath } from "../../model/collections-location.ts";
import { type CollectionDraft, collectionDraftOf, EMPTY_COLLECTION_DRAFT } from "../../model/schema-draft.ts";
import { type Collections, usesOfCollection } from "../../model/schema-edit.ts";
import { planCollectionCreate, planCollectionEdit } from "../../model/schema-save.ts";
import { CreateActions, SaveActions } from "../form-actions.tsx";
import { InShell, type ShellSlot } from "../shell-slot.tsx";
import { BodySwitch, EditorForm, IdentityFields, SaveConfirm } from "./editor-parts.tsx";
import { type CollectionsEditing, useSchemaEditor } from "./use-schema-editor.ts";

// 컬렉션의 `기본` 보기와 새 컬렉션 폼.

/** 컬렉션 자체의 값을 고치는 폼. 키는 만든 뒤에 바꿀 수 없다. */
function InfoForm({
	editing,
	collection,
	headerSlot,
}: {
	editing: CollectionsEditing;
	collection: string;
	headerSlot: ShellSlot;
}) {
	const formId = useId();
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
			<InShell slot={headerSlot}>
				<SaveActions form={formId} dirty={editor.dirty} pending={editor.pending} onRevert={editor.revert} />
			</InShell>
			<EditorForm editor={editor} id={formId}>
				<DetailList>
					<DetailItem label={m.key} mono>
						{collection}
					</DetailItem>
				</DetailList>
				<IdentityFields editor={editor} />
				<BodySwitch editor={editor} />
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
	headerSlot: ShellSlot;
}

/** `기본` 보기: 컬렉션의 값과 삭제. 다른 컬렉션이 가리키면 지울 수 없고, 가리키는 필드로 가는 링크가 대신 선다. */
export function CollectionInfo({
	collections,
	collection,
	editing,
	onNavigate,
	onRemove,
	headerSlot,
}: CollectionInfoProps) {
	const m = useMessages().settings.collections;
	const uses = usesOfCollection(collections, collection).filter((use) => use.collection !== collection);
	return (
		<SectionStack fit="page">
			<StackSection>
				{editing ? (
					<InfoForm editing={editing} collection={collection} headerSlot={headerSlot} />
				) : (
					<InfoDetails collections={collections} collection={collection} />
				)}
			</StackSection>
			{editing ? (
				<StackSection title={m.removeCollection} layout={uses.length > 0 ? "column" : "row"}>
					{uses.length > 0 ? (
						<UseLinks uses={uses} onNavigate={onNavigate} />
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

/** 이 컬렉션을 가리키는 다른 컬렉션의 필드들(`글 › 작성자`). 누르면 그 필드가 열린다. */
function UseLinks({
	uses,
	onNavigate,
}: {
	uses: ReturnType<typeof usesOfCollection>;
	onNavigate: (next: CollectionsLocation) => void;
}) {
	const hrefOf = useHrefOf();
	const follow = (event: MouseEvent, next: CollectionsLocation) => {
		if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
		event.preventDefault();
		onNavigate(next);
	};
	return (
		<ul className="m-0 flex list-none flex-col gap-1 p-0">
			{uses.map(({ collection, path, collectionLabel, fieldLabel }) => {
				const next = { collection, field: path };
				return (
					<li key={`${collection}/${path}`} className="flex">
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
	);
}

/** 새 컬렉션 폼. 만들면 그 컬렉션이 열린다. */
export function CollectionCreate({
	editing,
	onCancel,
	onCreated,
	headerSlot,
}: {
	editing: CollectionsEditing;
	headerSlot: ShellSlot;
	onCancel: () => void;
	onCreated: (collection: string) => void;
}) {
	const formId = useId();
	const editor = useSchemaEditor<CollectionDraft>(editing, {
		read: () => EMPTY_COLLECTION_DRAFT,
		plan: ({ expected, written }) => planCollectionCreate(expected, written),
		onSaved: (_updated, written) => onCreated(written.key.trim()),
	});
	return (
		<>
			<InShell slot={headerSlot}>
				<CreateActions form={formId} dirty={editor.dirty} pending={editor.pending} onCancel={onCancel} />
			</InShell>
			<EditorForm editor={editor} id={formId}>
				<IdentityFields editor={editor} withKey />
				<BodySwitch editor={editor} />
			</EditorForm>
		</>
	);
}
