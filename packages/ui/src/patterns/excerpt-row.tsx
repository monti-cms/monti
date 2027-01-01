import { Check } from "lucide-react";
import type { MouseEvent, ReactNode } from "react";
import { Icon } from "../primitives/icon.tsx";
import { ItemLink } from "../primitives/item-link.tsx";

// 패널 안에서 훑어 읽는 글감 목록(자료 · 스크랩). 한 줄이 제목 · 발췌 · 출처이고, 줄 어디를 눌러도 그 글감이 열린다.

export interface ExcerptListProps {
	/** 목록의 접근성 이름. */
	label: string;
	/** `ExcerptRow`들. */
	children: ReactNode;
}

/** 글감 줄들을 쌓는 목록. 카드 틀 없이 한 종이 위에 선다. */
export function ExcerptList({ label, children }: ExcerptListProps) {
	return (
		<ul data-slot="excerpt-list" aria-label={label} className="m-0 flex list-none flex-col gap-0.5 p-0 font-sans">
			{children}
		</ul>
	);
}

export interface ExcerptRowProps {
	/** 줄의 이름. 한 줄로 줄인다. */
	title: string;
	/** 제목이 따로 없어 본문이나 대신하는 이름이 설 때. 굵기를 빼고 두 줄까지 보인다. */
	untitled?: boolean;
	/** 제목 아래 흐린 발췌. 두 줄까지 보인다. */
	excerpt?: string | null;
	/** 맨 아래 흐린 한 줄(도메인). `done`이면 제목 오른쪽에 선다. */
	source?: string;
	/** 앞에 서는 56px 그림. `done`이면 보이지 않는다. */
	media?: ReactNode;
	/** 다 쓴 글감. 앞에 체크가 서고 제목만 취소선으로 흐리게 남는다. */
	done?: boolean;
	href: string;
	onClick?: (event: MouseEvent<HTMLAnchorElement>) => void;
	/** 가리키거나 키보드로 들어왔을 때만 오른쪽 위에 뜨는 24px 단추들. 줄 높이와 글의 줄바꿈은 그대로다. */
	actions?: ReactNode;
	/** 오른쪽에 늘 서 있는 단추 하나(`연결`). */
	trailing?: ReactNode;
}

/**
 * 가리킬 때만 드러나는 단추 자리. 글 위에 겹치므로 줄과 같은 바탕을 깔고, 왼쪽 끝은 서서히 비쳐 글이 반쯤 잘려 보이지 않는다.
 * (흐림은 `fade-end-*`가 오른쪽 끝만 만들어 반 바퀴 돌려 왼쪽에 쓴다.)
 * 메뉴가 열려 있거나 단추가 일하는 동안에도 남는다. 가리킬 수 없는 터치 화면에서는 늘 보인다.
 */
const ACTIONS =
	"absolute end-2 top-1.5 z-10 flex items-center gap-0.5 bg-fill opacity-0 transition-opacity duration-150 before:pointer-events-none before:absolute before:inset-y-0 before:end-full before:w-6 before:rotate-180 before:fade-end-6 before:bg-fill group-hover/excerpt:opacity-100 group-has-focus-visible/excerpt:opacity-100 group-has-aria-busy/excerpt:opacity-100 group-has-data-popup-open/excerpt:opacity-100 motion-reduce:transition-none [@media(hover:none)]:opacity-100";

/** 글감 한 줄. 이름 링크가 줄 전체를 덮고, 단추들만 그 위에 선다. */
export function ExcerptRow({
	title,
	untitled = false,
	excerpt,
	source,
	media,
	done = false,
	href,
	onClick,
	actions,
	trailing,
}: ExcerptRowProps) {
	const wraps = untitled && !done;
	const name = (
		<ItemLink fit="cover" tone={done || untitled ? "soft" : "strong"} href={href} onClick={onClick}>
			<span
				className={
					wraps
						? "wrap-anywhere line-clamp-2 whitespace-normal break-keep text-ink"
						: `block truncate ${done ? "line-through" : ""}`
				}
			>
				{title}
			</span>
		</ItemLink>
	);
	return (
		<li
			data-slot="excerpt-row"
			data-done={done || undefined}
			className="group/excerpt relative flex min-w-0 items-start gap-2 rounded-control p-2 transition-colors duration-150 hover:bg-fill has-aria-busy:bg-fill has-data-popup-open:bg-fill has-focus-visible:bg-fill has-[[data-fit=cover]:focus-visible]:outline-1 has-[[data-fit=cover]:focus-visible]:outline-focus has-[[data-fit=cover]:focus-visible]:outline-solid has-[[data-fit=cover]:focus-visible]:ring-3 has-[[data-fit=cover]:focus-visible]:ring-focus/16 motion-reduce:transition-none dark:has-[[data-fit=cover]:focus-visible]:ring-focus/24"
		>
			{done ? (
				<span className="flex h-5 flex-none items-center text-ink-soft">
					<Icon icon={Check} size="sm" />
				</span>
			) : media ? (
				<span data-slot="excerpt-row-media" className="size-14 flex-none">
					{media}
				</span>
			) : null}
			<span className={`flex min-w-0 flex-1 ${done ? "items-center gap-2" : "flex-col gap-0.5"}`}>
				<span className={`flex min-w-0 flex-col text-type-menu ${done ? "flex-1" : ""}`}>{name}</span>
				{excerpt && !done ? (
					<span className="wrap-anywhere line-clamp-2 break-keep text-ink-soft text-type-menu">{excerpt}</span>
				) : null}
				{source ? (
					<span className={`truncate text-ink-soft text-type-caption ${done ? "max-w-2/5 flex-none" : ""}`}>
						{source}
					</span>
				) : null}
			</span>
			{trailing ? <span className="relative z-10 flex-none">{trailing}</span> : null}
			{actions ? <span className={ACTIONS}>{actions}</span> : null}
		</li>
	);
}
