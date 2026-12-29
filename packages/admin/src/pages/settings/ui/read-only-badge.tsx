import { IconHint } from "@monti-cms/ui";
import { Lock } from "lucide-react";
import type { ReactNode } from "react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";

/** 개발 서버에서만 고치는 곳의 제목. 운영 서버에서는 이름 옆에 글자 없이 자물쇠만 서고, 이유는 말풍선이 알린다. */
export function DevOnlyTitle({ isReadOnly, children }: { isReadOnly: boolean; children: ReactNode }) {
	const m = useMessages().settings;
	return (
		<span className="flex min-w-0 items-center gap-1.5">
			<span className="min-w-0">{children}</span>
			{isReadOnly ? <IconHint icon={Lock} label={m.readOnly} hint={m.devOnlyNote} /> : null}
		</span>
	);
}
