import { Button, DetailItem, DetailList, Icon, ItemLink, SectionStack, StackSection } from "@monti-cms/ui";
import { ChevronRight } from "lucide-react";
import { type MouseEvent, useId } from "react";
import { useMessages } from "../../../../shared/i18n/i18n.tsx";
import { useHrefOf } from "../../../../shared/lib/admin-address.ts";
import { type CollectionsLocation, collectionsPath } from "../../model/collections-location.ts";
import { EMPTY_COLLECTION_DRAFT } from "../../model/schema-draft.ts";
import { type Collections, usesOfCollection } from "../../model/schema-edit.ts";
import { planCollectionCreate } from "../../model/schema-save.ts";
import { CreateActions } from "../form-actions.tsx";
import type { SettingsWork } from "../use-settings-work.ts";
import { BodySwitch, EditorForm, IdentityFields } from "./editor-parts.tsx";
import { IconField, IconName } from "./icon-field.tsx";
import { useCreateForm } from "./use-create-form.ts";

// 컬렉션의 `기본` 보기와 새 컬렉션 폼.

/** 컬렉션 자체의 값을 고치는 폼. 키는 만든 뒤에 바꿀 수 없어 위의 이름 옆에만 보인다. */
function InfoForm({ work, collection }: { work: SettingsWork; collection: string }) {
	const editor = work.collectionEditor(collection);
	if (editor === undefined) return null;
	return (
		<EditorForm editor={editor} onSubmit={work.save}>
			<IdentityFields editor={editor} />
			<IconField editor={editor} collection={collection} />
			<BodySwitch editor={editor} />
		</EditorForm>
	);
}

function InfoDetails({ collections, collection }: { collections: Collections; collection: string }) {
	const m = useMessages().settings.collections;
	const found = collections[collection];
	return (
		<DetailList fit="page">
			<DetailItem label={m.label}>{found?.label || collection}</DetailItem>
			<DetailItem label={m.key} mono>
				{collection}
			</DetailItem>
			{found?.description ? <DetailItem label={m.description}>{found.description}</DetailItem> : null}
			{found?.icon ? (
				<DetailItem label={m.icon.label}>
					<IconName icon={found.icon} />
				</DetailItem>
			) : null}
			<DetailItem label={m.body}>{found?.body ? m.bodyOn : m.bodyOff}</DetailItem>
		</DetailList>
	);
}

interface CollectionInfoProps {
	work: SettingsWork;
	collection: string;
	onNavigate: (next: CollectionsLocation) => void;
	onRemove: () => void;
}

/** `기본` 보기: 컬렉션의 값과 삭제. 다른 컬렉션이 가리키면 지울 수 없고, 가리키는 필드로 가는 링크가 대신 선다. */
export function CollectionInfo({ work, collection, onNavigate, onRemove }: CollectionInfoProps) {
	const m = useMessages().settings.collections;
	const { collections, isDev, pending } = work;
	const uses = usesOfCollection(collections, collection).filter((use) => use.collection !== collection);
	if (!isDev) return <InfoDetails collections={collections} collection={collection} />;
	return (
		<SectionStack fit="page">
			<StackSection>
				<InfoForm work={work} collection={collection} />
			</StackSection>
			<StackSection title={m.removeCollection} layout={uses.length > 0 ? "column" : "row"}>
				{uses.length > 0 ? (
					<UseLinks uses={uses} onNavigate={onNavigate} />
				) : (
					<Button variant="danger" disabled={pending} onClick={onRemove}>
						{m.remove}
					</Button>
				)}
			</StackSection>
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

/** 새 컬렉션 폼. 만들면 초안에 들어가고 그 컬렉션이 열린다. */
export function CollectionCreate({
	work,
	onCancel,
	onCreated,
}: {
	work: SettingsWork;
	onCancel: () => void;
	onCreated: (collection: string) => void;
}) {
	const m = useMessages().settings.collections;
	const formId = useId();
	const { editor, dirty, submit } = useCreateForm(work, EMPTY_COLLECTION_DRAFT, {
		kind: "collection",
		plan: planCollectionCreate,
		onCreated,
	});
	return (
		<div className="flex flex-col gap-6">
			<EditorForm editor={editor} id={formId} onSubmit={submit}>
				<IdentityFields editor={editor} withKey />
				<IconField editor={editor} collection={editor.draft.key.trim()} />
				<BodySwitch editor={editor} />
			</EditorForm>
			<CreateActions
				form={formId}
				submit={m.createConfirm}
				dirty={dirty}
				pending={editor.pending}
				onCancel={onCancel}
			/>
		</div>
	);
}
