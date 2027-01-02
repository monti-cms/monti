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
	LoadErrorBanner,
} from "@monti-cms/ui";
import { Image, Link2, StickyNote } from "lucide-react";
import { type KeyboardEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import { blocksForInsert } from "../model/insert.ts";
import { isLinkedTo, isUsedIn } from "../model/references.ts";
import { type InboxDetail, type InboxListItem, inboxOf } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { nameOf } from "./item-text.ts";
import { linkedTest, useInboxSearch, useReferences } from "./queries.ts";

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
	const { api, m, pending } = useInboxUi();
	const listId = useId();
	const inputRef = useRef<HTMLInputElement>(null);
	const [search, setSearch] = useState("");
	const [index, setIndex] = useState(0);
	const [error, setError] = useState<string>();
	/** 이번 창에서 본문 삽입은 끝났으나 연결 · 사용 표시만 실패한 조각. 재시도 시 최신 상세를 다시 읽어 그것만 재시도한다. */
	const [unlinked, setUnlinked] = useState<InboxListItem | null>(null);
	/** 이번 창에서 이미 본문에 삽입한 조각 ID 집합(연속 연결 실패 뒤 재선택해도 본문 중복 삽입 방지). */
	const insertedIdsRef = useRef<Set<string>>(new Set());
	const busyRef = useRef(false);

	const linked = useReferences(api, pending, context);
	const found = useInboxSearch(api, search);
	const searching = found.query.isPending || found.query.isPlaceholderData;
	const failedReads = [linked.query, found.query].filter((query) => query.isLoadingError || query.isRefetchError);
	const initialReadFailure = failedReads.some((query) => query.isLoadingError);
	const retryReads = () => void Promise.all(failedReads.map((query) => query.refetch()));

	const { linkedItems, otherItems, flat } = useMemo(() => {
		const term = search.trim().toLowerCase();
		const allLinked = linked.items ?? [];
		const isLinked = linkedTest(pending, context, allLinked);
		const filteredLinked =
			term === ""
				? allLinked
				: allLinked.filter((item) =>
						`${item.title ?? ""} ${item.link?.title ?? ""} ${item.link?.url ?? ""} ${item.excerpt ?? ""} ${item.tags.join(" ")}`
							.toLowerCase()
							.includes(term),
					);
		// 새 검색어 응답이 도착하기 전 이전 결과(`isPlaceholderData`)는 후보에서 빼 Enter 오삽입을 막는다.
		const candidates = found.query.isPlaceholderData ? [] : found.items;
		const others = candidates.filter((item) => !isLinked(item)).slice(0, 12);
		// 연결했지만 아직 불러오지 않은 묶음의 조각은 검색 결과에서 찾아 연결된 자료로 세운다.
		const shown = new Set(allLinked.map((item) => item.id));
		const linkedItems = [...filteredLinked, ...candidates.filter((item) => isLinked(item) && !shown.has(item.id))];
		return { linkedItems, otherItems: others, flat: [...linkedItems, ...others] };
	}, [pending, context, linked.items, found.items, found.query.isPlaceholderData, search]);

	useEffect(() => {
		inputRef.current?.focus();
	}, []);

	/** 현재 글에 쓴 자료로 연결한다. 이미 연결된 조각이면 사용 표시만 남긴다. */
	const linkAsUsed = async (item: InboxListItem, cached?: InboxDetail) => {
		let failed = m.insertedLinkError;
		try {
			// 재시도(`cached` 없음)에서는 최신 상세를 다시 읽어 `CONFLICT` 이후에도 새 `expected_updated_at`으로 연결한다.
			const detail = cached ?? (await inboxOf(api).get({ id: item.id }));
			const entry = pending.entryOf(context);
			if (entry && isLinkedTo(detail.entries, entry)) failed = m.insertedUsedError;
			if (!entry || !isUsedIn(detail.entries, entry)) {
				await pending.change(api, context, item, { used: true }, detail);
			}
			if (entry) void api.invalidate("inbox");
			setUnlinked(null);
			onClose();
		} catch {
			setUnlinked(item);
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
				await linkAsUsed(item);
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
			await linkAsUsed(item, detail);
		} catch {
			setError(m.detailError);
			inputRef.current?.focus();
		} finally {
			busyRef.current = false;
		}
	};

	const retryPendingLink = async () => {
		if (!unlinked || busyRef.current) return;
		busyRef.current = true;
		setError(undefined);
		try {
			await linkAsUsed(unlinked);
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
							if (!unlinked) setError(undefined);
						}}
						onKeyDown={onKeyDown}
					/>
					{failedReads.length > 0 ? (
						<LoadErrorBanner
							variant="small"
							title={initialReadFailure ? m.listError : m.refreshErrorTitle}
							retryLabel={m.retryRead}
							retrying={failedReads.some((query) => query.isFetching)}
							onRetry={retryReads}
						/>
					) : null}
					{error ? (
						<Banner tone="error">
							<span className="flex items-center justify-between gap-2">
								<span>{error}</span>
								{unlinked ? (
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
			{flat.length === 0 && (searching || !initialReadFailure) ? (
				<CommandListEmpty>{searching ? m.loading : m.noResult}</CommandListEmpty>
			) : null}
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
