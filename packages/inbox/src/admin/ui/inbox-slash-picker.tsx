import { type AdminPluginContext, isComposingKey } from "@monti-cms/admin";
import type { Block } from "@monti-cms/core";
import { CommandList, CommandListEmpty, CommandListGroup, CommandListItem, Icon, Input } from "@monti-cms/ui";
import { Image, Link2, StickyNote } from "lucide-react";
import { type KeyboardEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import { blocksForInsert } from "../model/insert.ts";
import { type InboxListItem, inboxOf, updateItem } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { nameOf } from "./item-text.ts";
import { useInboxSearch, useLinkedItems } from "./queries.ts";

export interface InboxSlashPickerProps {
	context: AdminPluginContext;
	insert: (blocks: readonly Block[]) => boolean;
	onClose: () => void;
}

function iconOf(item: InboxListItem) {
	if (item.preview_media_id) return Image;
	if (item.link) return Link2;
	return StickyNote;
}

/** `/인박스` 슬래시 명령 선택 창: 현재 글에 연결된 자료를 상단에, 인박스 검색 결과를 하단에 보여 주고 고르면 커서 자리에 삽입 · 자동 연결한다. */
export function InboxSlashPicker({ context, insert, onClose }: InboxSlashPickerProps) {
	const { api, m } = useInboxUi();
	const listId = useId();
	const inputRef = useRef<HTMLInputElement>(null);
	const [search, setSearch] = useState("");
	const [index, setIndex] = useState(0);
	const busyRef = useRef(false);

	const linked = useLinkedItems(api, context);
	const found = useInboxSearch(api, search);

	const { linkedItems, otherItems, flat } = useMemo(() => {
		const term = search.trim().toLowerCase();
		const allLinked = linked.data?.items ?? [];
		const linkedSet = new Set(allLinked.map((item) => item.id));
		const filteredLinked =
			term === ""
				? allLinked
				: allLinked.filter((item) =>
						`${item.title ?? ""} ${item.link?.title ?? ""} ${item.excerpt ?? ""} ${item.tags.join(" ")}`
							.toLowerCase()
							.includes(term),
					);
		const others = found.items.filter((item) => !linkedSet.has(item.id)).slice(0, 12);
		return {
			linkedItems: filteredLinked,
			otherItems: others,
			flat: [...filteredLinked, ...others],
		};
	}, [linked.data?.items, found.items, search]);

	useEffect(() => {
		inputRef.current?.focus();
	}, []);

	const pick = async (item: InboxListItem) => {
		if (busyRef.current) return;
		busyRef.current = true;
		try {
			const detail = await inboxOf(api).get({ id: item.id });
			const blocks = blocksForInsert(detail);
			if (blocks.length > 0) insert(blocks);
			const { collection, entryId } = context;
			if (collection && entryId && entryId !== "new") {
				const already = detail.entries.some((link) => link.collection === collection && link.entry_id === entryId);
				if (!already) {
					await updateItem(api, {
						id: detail.id,
						entries: [...detail.entries, { collection, entry_id: entryId }],
						expected_updated_at: detail.updated_at,
					}).catch(() => {});
					void api.invalidate("inbox");
				}
			}
			onClose();
		} finally {
			busyRef.current = false;
		}
	};

	const onKeyDown = (event: KeyboardEvent) => {
		if (isComposingKey(event)) return;
		if (event.key === "Escape") {
			event.preventDefault();
			event.stopPropagation();
			onClose();
			return;
		}
		if (flat.length === 0) return;
		if (event.key === "ArrowDown") {
			event.preventDefault();
			setIndex((was) => (was + 1) % flat.length);
		} else if (event.key === "ArrowUp") {
			event.preventDefault();
			setIndex((was) => (was - 1 + flat.length) % flat.length);
		} else if (event.key === "Enter") {
			event.preventDefault();
			const target = flat[index];
			if (target) void pick(target);
		}
	};

	const activeItem = flat[index];
	return (
		<CommandList
			id={listId}
			label={m.slashLabel}
			search={
				<Input
					ref={inputRef}
					size="sm"
					role="combobox"
					aria-expanded="true"
					aria-controls={listId}
					aria-activedescendant={activeItem ? `${listId}-${activeItem.id}` : undefined}
					aria-label={m.slashSearch}
					placeholder={m.slashSearch}
					value={search}
					onValueChange={(next) => {
						setSearch(next);
						setIndex(0);
					}}
					onKeyDown={onKeyDown}
				/>
			}
		>
			{flat.length === 0 ? <CommandListEmpty>{m.noResult}</CommandListEmpty> : null}
			{linkedItems.length > 0 ? (
				<CommandListGroup heading={m.slashGroupLinked}>
					{linkedItems.map((item) => (
						<CommandListItem
							key={item.id}
							id={`${listId}-${item.id}`}
							icon={<Icon icon={iconOf(item)} />}
							label={nameOf(item, m)}
							active={activeItem === item}
							onHover={() => setIndex(flat.indexOf(item))}
							onSelect={() => void pick(item)}
						/>
					))}
				</CommandListGroup>
			) : null}
			{otherItems.length > 0 ? (
				<CommandListGroup heading={m.slashGroupInbox}>
					{otherItems.map((item) => (
						<CommandListItem
							key={item.id}
							id={`${listId}-${item.id}`}
							icon={<Icon icon={iconOf(item)} />}
							label={nameOf(item, m)}
							active={activeItem === item}
							onHover={() => setIndex(flat.indexOf(item))}
							onSelect={() => void pick(item)}
						/>
					))}
				</CommandListGroup>
			) : null}
		</CommandList>
	);
}
