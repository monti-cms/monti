import { MontiLauncher, Tooltip } from "@monti-cms/ui";
import type { ReactNode } from "react";

// 화면 이야기(`*.stories.tsx`)가 함께 쓰는 것: 머리 끝의 Monti AI 알약과, 화면 한 장의 바탕.

/** 머리 끝 칸에 서는 Monti AI 알약(승인 1건을 기다리는 중). */
export const storyLauncher = (
	<Tooltip label="Monti AI · ⌘J">
		<MontiLauncher size="lg" badgeCount={1} />
	</Tooltip>
);

/** 화면 한 장의 바탕: 화면 높이를 다 쓰는 바탕 면. */
export function StoryScreen({ children }: { children: ReactNode }) {
	return <div className="flex h-screen bg-surface-0 font-sans text-ink">{children}</div>;
}
