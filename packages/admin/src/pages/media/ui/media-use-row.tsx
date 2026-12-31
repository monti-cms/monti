import { Icon, ItemLink, Skeleton } from "@monti-cms/ui";
import type { LucideIcon } from "lucide-react";

// `쓰는 곳`의 한 줄. 글 · 템플릿 · 플러그인 출처가 같은 모양을 쓴다.

interface MediaUseRowProps {
	icon: LucideIcon;
	title: string;
	/** 이름 없는 글의 대신 쓰는 이름처럼 흐리게 보일 링크인지. */
	soft?: boolean;
	/** 누르면 갈 곳. 없으면 누를 수 없는 글자다. */
	link?: { href: string; onOpen: () => void };
}

export function MediaUseRow({ icon, title, soft = false, link }: MediaUseRowProps) {
	if (link) {
		return (
			<ItemLink
				fit="row"
				tone={soft ? "soft" : "medium"}
				icon={<Icon icon={icon} size="sm" />}
				href={link.href}
				title={title}
				onClick={(event) => {
					event.preventDefault();
					link.onOpen();
				}}
			>
				{title}
			</ItemLink>
		);
	}
	return (
		<span title={title} className="flex h-7 w-full min-w-0 items-center gap-2 px-2 text-ink-soft text-type-label">
			<span className="shrink-0 text-ink-soft">
				<Icon icon={icon} size="sm" />
			</span>
			<span className="min-w-0 flex-1 truncate">{title}</span>
		</span>
	);
}

/** 이름을 읽는 동안의 줄. */
export function MediaUseSkeleton() {
	return (
		<span className="flex h-7 items-center px-2">
			<span className="w-36">
				<Skeleton corner="mark" height="text" motion="pulse" />
			</span>
		</span>
	);
}
