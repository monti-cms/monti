import { type AdminPluginContext, isComposingKey } from "@monti-cms/admin";
import type { Block } from "@monti-cms/core";
import {
	Banner,
	Button,
	CommandList,
	CommandListEmpty,
	CommandListGroup,
	CommandListItem,
	Icon,
	Input,
} from "@monti-cms/ui";
import { Image, Link2, StickyNote } from "lucide-react";
import { type KeyboardEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import { blocksForInsert } from "../model/insert.ts";
import { isLinkedTo, isUsedIn, linksWith } from "../model/references.ts";
import { type InboxDetail, type InboxListItem, inboxOf, updateItem } from "./client.ts";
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

/** `/인박스` 슬래시 명령 선택 창: 현재 글에 연결된 자료를 상단에, 인박스 검색 결과를 하단에 보여 주고 고르면 커서 자리에 삽입한 뒤 이 글에 쓴 자료로 연결한다. */
export function InboxSlashPicker({ context, insert, onClose }: InboxSlashPickerProps) {
	const { api, m } = useInboxUi();
	const listId = useId();
	const inputRef = useRef<HTMLInputElement>(null);
	const [search, setSearch] = useState("");
	const [index, setIndex] = useState(0);
	const [error, setError] = useState<string>();
	/** 이번 창에서 본문 삽입은 끝났으나 연결 · 사용 표시만 실패한 조각 ID. 재시도 시 최신 상세를 다시 읽어 그것만 재시도한다. */
	const [pendingLinkId, setPendingLinkId] = useState<string | null>(null);
	/** 이번 창에서 이미 본문에 삽입한 조각 ID 집합(연속 연결 실패 뒤 재선택해도 본문 중복 삽입 방지). */
	const insertedIdsRef = useRef<Set<string>>(new Set());
	const busyRef = useRef(false);

	const linked = useLinkedItems(api, context);
	const found = useInboxSearch(api, search);
	const searching = found.query.isPending || found.query.isPlaceholderData;

	const { linkedItems, otherItems, flat } = useMemo(() => {
		const term = search.trim().toLowerCase();
		const allLinked = linked.data?.items ?? [];
		const linkedSet = new Set(allLinked.map((item) => item.id));
		const filteredLinked =
			term === ""
				? allLinked
				: allLinked.filter((item) =>
						`${item.title ?? ""} ${item.link?.title ?? ""} ${item.link?.url ?? ""} ${item.excerpt ?? ""} ${item.tags.join(" ")}`
							.toLowerCase()
							.includes(term),
					);
		// 새 검색어 응답이 도착하기 전 이전 결과(`isPlaceholderData`)는 후보에서 빼 Enter 오삽입을 막는다.
		const others = found.query.isPlaceholderData
			? []
			: found.items.filter((item) => !linkedSet.has(item.id)).slice(0, 12);
		return {
			linkedItems: filteredLinked,
			otherItems: others,
			flat: [...filteredLinked, ...others],
		};
	}, [linked.data?.items, found.items, found.query.isPlaceholderData, search]);

	useEffect(() => {
		inputRef.current?.focus();
	}, []);

	/** 현재 글에 쓴 자료로 연결한다. 이미 연결된 조각이면 사용 표시만 남긴다. */
	const linkAsUsed = async (id: string, cached?: InboxDetail) => {
		const { collection, entryId } = context;
		if (!collection || !entryId || entryId === "new") {
			setPendingLinkId(null);
			onClose();
			return;
		}
		const target = { collection, entry_id: entryId };
		let failed = m.insertedLinkError;
		try {
			// 재시도(`cached` 없음)에서는 최신 상세를 다시 읽어 `CONFLICT` 이후에도 새 `expected_updated_at`으로 연결한다.
			const detail = cached ?? (await inboxOf(api).get({ id }));
			if (isLinkedTo(detail.entries, target)) failed = m.insertedUsedError;
			if (!isUsedIn(detail.entries, target)) {
				await updateItem(api, {
					id: detail.id,
					entries: linksWith(detail.entries, target, { used: true }),
					expected_updated_at: detail.updated_at,
				});
			}
			void api.invalidate("inbox");
			setPendingLinkId(null);
			onClose();
		} catch {
			setPendingLinkId(id);
			setError(failed);
			inputRef.current?.focus();
		}
	};

	const pick = async (item: InboxListItem) => {
		if (busyRef.current) return;
		busyRef.current = true;
		setError(undefined);
		try {
			// 이번 창에서 이미 본문에 넣은 조각이라면 본문을 중복 삽입하지 않고 최신 상세로 연결만 재시도한다.
			if (insertedIdsRef.current.has(item.id)) {
				await linkAsUsed(item.id);
				return;
			}
			const detail = await inboxOf(api).get({ id: item.id });
			const blocks = blocksForInsert(detail);
			if (blocks.length > 0 && !insert(blocks)) {
				setError(m.actionError);
				inputRef.current?.focus();
				return;
			}
			insertedIdsRef.current.add(item.id);
			await linkAsUsed(item.id, detail);
		} catch {
			setError(m.detailError);
			inputRef.current?.focus();
		} finally {
			busyRef.current = false;
		}
	};

	const retryPendingLink = async () => {
		if (!pendingLinkId || busyRef.current) return;
		busyRef.current = true;
		setError(undefined);
		try {
			await linkAsUsed(pendingLinkId);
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
				<div className="flex flex-col gap-1.5">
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
							if (!pendingLinkId) setError(undefined);
						}}
						onKeyDown={onKeyDown}
					/>
					{error ? (
						<Banner tone="error">
							<span className="flex items-center justify-between gap-2">
								<span>{error}</span>
								{pendingLinkId ? (
									<Button size="xs" onClick={() => void retryPendingLink()}>
										{m.retry}
									</Button>
								) : null}
							</span>
						</Banner>
					) : null}
				</div>
			}
		>
			{flat.length === 0 ? <CommandListEmpty>{searching ? m.loading : m.noResult}</CommandListEmpty> : null}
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
