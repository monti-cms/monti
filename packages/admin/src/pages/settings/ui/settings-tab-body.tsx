import type { ReactNode } from "react";

/** 폼이나 목록 하나로 된 설정 탭의 본문. 화면의 880px 열을 그대로 채워 구역 버튼이 머리 버튼과 같은 오른쪽 선에 선다. */
export function SettingsTabBody({ children }: { children: ReactNode }) {
	return <div className="flex w-full flex-col gap-8 pt-4">{children}</div>;
}
