import { Badge, Icon } from "@monti-cms/ui";
import { Lock } from "lucide-react";
import type { ReactNode } from "react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";

/** 운영 서버에서 고칠 수 없는 설정의 이름 옆에 붙는 `읽기 전용`. 이유는 말풍선이 알린다. */
export function ReadOnlyBadge() {
	const m = useMessages().settings;
	return (
		<Badge icon={<Icon icon={Lock} size="sm" />} hint={m.devOnlyNote}>
			{m.readOnly}
		</Badge>
	);
}

/** 개발 서버에서만 고치는 곳의 제목. 이름과 배지가 한 줄에 못 서면 배지가 아랫줄로 간다. */
export function DevOnlyTitle({ isReadOnly, children }: { isReadOnly: boolean; children: ReactNode }) {
	return (
		<span className="flex flex-wrap items-baseline gap-2">
			<span className="min-w-0">{children}</span>
			{isReadOnly ? <ReadOnlyBadge /> : null}
		</span>
	);
}
