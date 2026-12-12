import type { ReactNode } from "react";

/** 글이 서 있는 곳(core `PublicationState`): 초안, 발행됨, 발행 뒤 바뀜. */
export type EntryStatusKind = "draft" | "published" | "changed";

export interface EntryStatusProps {
	status: EntryStatusKind;
	/** 상태의 이름("초안"). 없으면 표시만 남고, 그때는 꾸밈이라 상태를 가까운 말로 함께 적는다. */
	children?: ReactNode;
	/** 목록의 상태 열: 이름은 `fg-subtle` 보통 굵기이고 표시만 제 색을 지킨다. */
	quiet?: boolean;
}

/**
 * 글의 상태: 7px 표시와 이름. 뜻은 모양과 이름이 함께 말한다(색만으로 말하지 않는다): 발행됨은 채운 점, 바뀜은 경고 표시색의 채운 점,
 * 초안은 빈 고리. 표의 칸에서는 이름이 "…"로 잘리고 표시는 남는다.
 */
export function EntryStatus({ status, children, quiet }: EntryStatusProps) {
	return (
		<span className="mt-entry-status" data-status={status} data-quiet={quiet || undefined}>
			<span className="mt-entry-status-mark" aria-hidden="true" />
			{children !== undefined && children !== null && <span className="mt-entry-status-name">{children}</span>}
		</span>
	);
}
