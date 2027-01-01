import { BlockBox, Icon, ItemLink, Thumbnail } from "@monti-cms/ui";
import { ArrowUpRight } from "lucide-react";
import { type ReactNode, useState } from "react";
import type { InboxLink } from "../../types.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { safeUrl, siteOf } from "./item-text.ts";

// 조각에 붙은 링크의 가로 한 줄: 작은 정사각 그림 · 제목 · 도메인. 카드와 상세 창이 함께 쓴다.

const THUMB = { md: "size-10 shrink-0", lg: "size-14 shrink-0" } as const;

/** 링크의 그림. 안전한 주소가 아니거나 불러오지 못하면 자리도 남기지 않는다. */
function LinkThumb({ image: src, size }: { image: string | null; size: keyof typeof THUMB }) {
	const [broken, setBroken] = useState<string>();
	const image = safeUrl(src);
	if (!image || image === broken) return null;
	return (
		<span className={THUMB[size]}>
			<Thumbnail size="preview">
				<img
					src={image}
					alt=""
					loading="lazy"
					draggable={false}
					onError={() => setBroken(image)}
					className="size-full object-cover"
				/>
			</Thumbnail>
		</span>
	);
}

/** 그림과 도메인 사이에 `children`(제목)을 놓는 한 줄. */
export function LinkSummary({
	link,
	size = "md",
	children,
}: {
	link: InboxLink;
	size?: keyof typeof THUMB;
	children: ReactNode;
}) {
	return (
		<div className="flex min-w-0 flex-1 items-center gap-3">
			<LinkThumb image={link.image} size={size} />
			<div className="flex min-w-0 flex-1 flex-col gap-0.5">
				{children}
				<span className="truncate text-ink-soft text-type-caption">{siteOf(link)}</span>
			</div>
		</div>
	);
}

/** 조각 맨 아래에 붙는 링크 띠. `action`은 오른쪽 끝에 선다. */
export function LinkStrip({
	link,
	surface = "block",
	action,
	children,
}: {
	link: InboxLink;
	/** 카드(`fill`) 위에서는 `block`, 상세 창(`block`) 위에서는 `fill`. */
	surface?: "fill" | "block";
	action?: ReactNode;
	/** 띠를 덮는 링크. 있으면 띠 전체가 눌린다. */
	children?: ReactNode;
}) {
	return (
		<BlockBox surface={surface} corner="control" pointable={Boolean(children)}>
			<div className="flex min-w-0 items-center gap-2 p-2">
				<LinkSummary link={link}>
					<span className="line-clamp-2 break-words font-semibold text-ink text-type-menu">
						{link.title || link.url}
					</span>
				</LinkSummary>
				{action}
			</div>
			{children}
		</BlockBox>
	);
}

/** 상세 창의 원문 띠. 어디를 눌러도 원문이 새 탭으로 열린다. 안전하지 않은 주소면 글만 남는다. */
export function SourceStrip({ link }: { link: InboxLink }) {
	const { m } = useInboxUi();
	const source = safeUrl(link.url);
	return (
		<LinkStrip link={link} surface="fill" action={source ? <Icon icon={ArrowUpRight} size="sm" soft /> : null}>
			{source ? (
				<ItemLink
					fit="cover"
					href={source}
					target="_blank"
					rel="noopener noreferrer"
					aria-label={`${m.openSource}: ${link.title || link.url}`}
				/>
			) : null}
		</LinkStrip>
	);
}
