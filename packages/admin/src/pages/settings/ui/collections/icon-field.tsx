import type { CollectionIcon } from "@monti-cms/core/icons";
import { Icon, IconPicker, type IconPickerGroup } from "@monti-cms/ui";
import { useState } from "react";
import { ICON_CATALOG, ICON_CATEGORIES } from "../../../../entities/schema/model/icon-catalog.ts";
import { searchCollectionIcons } from "../../../../entities/schema/model/icon-search.ts";
import { defaultIconOf, lucideOf } from "../../../../entities/schema/ui/collection-icon.ts";
import { type Language, useLanguage, useMessages } from "../../../../shared/i18n/i18n.tsx";
import type { CollectionDraft } from "../../model/schema-draft.ts";
import type { FormEditor } from "../use-settings-work.ts";

// 컬렉션의 아이콘: 고르는 칸과 읽기 전용 표시.

const itemOf = (name: CollectionIcon, language: Language) => ({
	value: name,
	label: ICON_CATALOG[name][language],
	icon: lucideOf(name),
});

/** 아이콘을 고르는 칸. 고르지 않으면 `collection`의 기본 아이콘을 쓴다. */
export function IconField({
	editor: { draft, pending, change },
	collection,
}: {
	editor: FormEditor<CollectionDraft>;
	collection: string;
}) {
	const m = useMessages().settings.collections.icon;
	const language = useLanguage();
	const [query, setQuery] = useState("");
	const found = searchCollectionIcons(query);
	const groups: IconPickerGroup[] = ICON_CATEGORIES.map((category) => ({
		label: m.categories[category],
		items: found.filter((name) => ICON_CATALOG[name].category === category).map((name) => itemOf(name, language)),
	}));
	return (
		<IconPicker
			label={m.label}
			value={draft.icon && itemOf(draft.icon, language)}
			fallback={{ label: m.fallback, icon: defaultIconOf(collection) }}
			groups={groups.filter(({ items }) => items.length > 0)}
			query={query}
			onQueryChange={setQuery}
			onValueChange={(icon) => change({ icon: icon as CollectionIcon | undefined })}
			searchPlaceholder={m.search}
			emptyLabel={m.empty}
			disabled={pending}
		/>
	);
}

/** 고른 아이콘의 그림과 이름. */
export function IconName({ icon }: { icon: CollectionIcon }) {
	const { label, icon: glyph } = itemOf(icon, useLanguage());
	return (
		<span className="inline-flex items-center gap-1.5">
			<Icon icon={glyph} size="sm" />
			{label}
		</span>
	);
}
