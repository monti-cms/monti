import { BlockBox, Button, Icon, ItemLink, Tooltip } from "@monti-cms/ui";
import { ArrowDownToLine, ArrowUpRight, Check, Copy, ExternalLink, Unlink } from "lucide-react";
import { type MouseEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { memoOf } from "../model/link.ts";
import type { InboxListItem } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { isFallbackName, itemPath, nameOf, safeUrl, siteOf } from "./item-text.ts";
import { MediaImage } from "./media-image.tsx";

/** 짧은 피드백 상태(복사했어요 · 본문에 넣었어요). */
export function useFlashFlag(ms = 1400) {
	const [active, setActive] = useState(false);
	const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
	useEffect(() => () => clearTimeout(timer.current), []);
	return {
		active,
		flash: () => {
			setActive(true);
			clearTimeout(timer.current);
			timer.current = setTimeout(() => setActive(false), ms);
		},
	};
}

/** 1280px 미만 화면에서는 `자료` 패널을 좁은 폭(`sm`, 288px)으로 세워 편집 본문 겹침을 줄인다. */
export function useNarrowPanel() {
	const [narrow, setNarrow] = useState(() =>
		typeof window !== "undefined" ? window.matchMedia("(max-width: 1279px)").matches : false,
	);
	useEffect(() => {
		const media = window.matchMedia("(max-width: 1279px)");
		const update = () => setNarrow(media.matches);
		media.addEventListener("change", update);
		return () => media.removeEventListener("change", update);
	}, []);
	return narrow;
}

export interface ReferenceCardProps {
	item: InboxListItem;
	/** 누르면 패널 안에서 전문 읽기로 들어간다. 생략하면 원본 페이지로 간다. */
	onRead?: (item: InboxListItem) => void;
	/** 편집기 본문에 바로 넣기. */
	onInsert?: (item: InboxListItem) => Promise<boolean>;
	/** 클립보드 복사. 실제로 쓴 경우에만 `true`를 돌려준다. */
	onCopy?: (item: InboxListItem) => Promise<boolean>;
	/** 연결 해제(연결됨 화면) 또는 연결(찾기 화면) 단추. */
	trailing?: ReactNode;
}

/** `자료` 패널 안의 읽기 좋은 참고 카드: 이미지·요약 본체 전체 클릭으로 전문 읽기, 하단 줄에 넣기·복사·원문. */
export function ReferenceCard({ item, onRead, onInsert, onCopy, trailing }: ReferenceCardProps) {
	const { api, m } = useInboxUi();
	const inserted = useFlashFlag();
	const copied = useFlashFlag();
	const [inserting, setInserting] = useState(false);
	const { link, excerpt, preview_media_id, tags } = item;
	const name = nameOf(item, m);
	const heading = item.title || link?.title;
	const text = heading ? memoOf(item) || link?.description : undefined;
	const image = safeUrl(link?.image);
	const source = safeUrl(link?.url);
	const fallback = isFallbackName(item);
	const copyable = Boolean(item.title || source || excerpt);
	const to = itemPath(item.id);
	const openItem = (event: MouseEvent) => {
		if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
		event.preventDefault();
		if (onRead) onRead(item);
		else api.navigate(to);
	};
	const handleInsert = async () => {
		if (!onInsert || inserting) return;
		setInserting(true);
		try {
			if (await onInsert(item)) inserted.flash();
		} finally {
			setInserting(false);
		}
	};
	const handleCopy = async () => {
		if (!onCopy) return;
		if (await onCopy(item)) copied.flash();
	};
	return (
		<BlockBox surface="block" pointable={onRead !== undefined} corner="block">
			<div className="flex w-full min-w-0 flex-col">
				{/* 이미지 · 제목 · 요약 전체가 클릭 대상이 되도록 `fit="cover"` 링크를 이 구역 안에 가둔다. */}
				<div className="relative flex w-full min-w-0 flex-col">
					{preview_media_id ? (
						<div className="max-h-44 overflow-hidden">
							<MediaImage id={preview_media_id} />
						</div>
					) : image ? (
						<img src={image} alt="" loading="lazy" draggable={false} className="block max-h-40 w-full object-cover" />
					) : null}
					<div className="flex min-w-0 flex-col gap-1.5 px-3 pt-3 pb-2">
						{link ? <span className="truncate text-ink-soft text-type-caption">{siteOf(link)}</span> : null}
						<div className="min-w-0 text-type-control">
							<ItemLink fit="cover" tone={fallback ? "soft" : "strong"} href={api.href(to)} onClick={openItem}>
								<span
									className={`whitespace-normal break-words ${heading ? "line-clamp-2" : "line-clamp-4 font-normal"}`}
								>
									{name}
								</span>
							</ItemLink>
						</div>
						{text && text !== name ? (
							<p className="m-0 line-clamp-3 break-words text-ink-soft text-type-menu">{text}</p>
						) : null}
						{tags.length > 0 ? (
							<span className="truncate text-ink-soft text-type-caption">{tags.map((tag) => `#${tag}`).join(" ")}</span>
						) : null}
					</div>
				</div>
				<div className="relative z-10 flex items-center justify-between gap-1 px-2.5 pb-2.5">
					<div className="flex items-center gap-1">
						{onInsert ? (
							<Button variant="quiet" size="xs" loading={inserting} onClick={() => void handleInsert()}>
								<Icon icon={inserted.active ? Check : ArrowDownToLine} size="sm" />
								{inserted.active ? m.inserted : m.insertToBody}
							</Button>
						) : null}
						{onCopy && copyable ? (
							<Tooltip label={copied.active ? m.copied : m.copy}>
								<Button
									variant="quiet"
									size="xs"
									iconOnly
									aria-label={copied.active ? m.copied : m.copy}
									onClick={() => void handleCopy()}
								>
									<Icon icon={copied.active ? Check : Copy} size="sm" />
								</Button>
							</Tooltip>
						) : null}
					</div>
					<div className="flex items-center gap-0.5">
						{source ? (
							<Tooltip label={m.openSource}>
								<Button
									variant="quiet"
									size="xs"
									iconOnly
									aria-label={`${m.openSource}: ${name}`}
									onClick={() => window.open(source, "_blank", "noopener,noreferrer")}
								>
									<Icon icon={ArrowUpRight} size="sm" />
								</Button>
							</Tooltip>
						) : null}
						{onRead ? (
							<Tooltip label={m.openItem}>
								<Button
									variant="quiet"
									size="xs"
									iconOnly
									aria-label={`${m.openItem}: ${name}`}
									onClick={() => api.navigate(to)}
								>
									<Icon icon={ExternalLink} size="sm" />
								</Button>
							</Tooltip>
						) : null}
						{trailing}
					</div>
				</div>
			</div>
		</BlockBox>
	);
}

/** 연결 해제 아이콘 단추. */
export function UnlinkButton({
	item,
	loading,
	disabled,
	onClick,
}: {
	item: InboxListItem;
	loading: boolean;
	disabled: boolean;
	onClick: () => void;
}) {
	const { m } = useInboxUi();
	const label = m.unlinkItem(nameOf(item, m));
	return (
		<Tooltip label={m.unlink}>
			<Button
				variant="quiet"
				size="xs"
				iconOnly
				aria-label={label}
				loading={loading}
				disabled={disabled}
				onClick={onClick}
			>
				{loading ? null : <Icon icon={Unlink} size="sm" />}
			</Button>
		</Tooltip>
	);
}
