import { MontiMotion } from "@monti-cms/shared-ui";
import { EmptyState } from "@monti-cms/ui";
import type { ReactNode } from "react";

export interface PlaceholderViewProps {
	/** 페이지 제목. */
	title: string;
	/** "이 화면은 아직 그리지 않았습니다." */
	note: string;
	/** 머리 끝 칸: Monti AI 알약. */
	headerEnd?: ReactNode;
}

/** 아직 그리지 않은 화면의 자리: 페이지 머리와 빈 상태만(새 디자인을 지어내지 않는다). */
export function PlaceholderView({ title, note, headerEnd }: PlaceholderViewProps) {
	return (
		<div className="flex h-full min-h-0 flex-col gap-4 overflow-y-auto px-8 pt-6">
			<header className="flex min-h-9 items-center justify-between gap-4">
				<h1 className="m-0 min-w-0 truncate text-type-title">{title}</h1>
				{headerEnd ? <div className="flex flex-none items-center gap-3">{headerEnd}</div> : null}
			</header>
			<div className="flex flex-col items-center gap-4 py-16">
				<MontiMotion variant="logo" state="waiting" size="md" />
				<EmptyState title={note} />
			</div>
		</div>
	);
}
