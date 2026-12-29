import type { ReactNode } from "react";

/** 폼이나 목록 하나로 된 설정 탭의 본문. 화면은 폭을 다 쓰고, 이 안만 읽기 좋은 폭으로 좁힌다. */
export function SettingsTabBody({ children }: { children: ReactNode }) {
	return <div className="flex w-full max-w-160 flex-col gap-8 pt-4">{children}</div>;
}
