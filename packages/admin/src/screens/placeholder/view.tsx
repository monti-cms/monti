import { Empty, PageColumn, PageHeader } from "@monti-cms/shared-ui";
import { AssistantSlot } from "../../slots/slots.tsx";

export interface PlaceholderViewProps {
	/** 페이지 제목. */
	title: string;
	/** "이 화면은 아직 그리지 않았습니다." */
	note: string;
}

/** 아직 그리지 않은 화면의 자리: 페이지 머리와 빈 상태만(새 디자인을 지어내지 않는다). */
export function PlaceholderView({ title, note }: PlaceholderViewProps) {
	return (
		<PageColumn>
			<PageHeader title={title} assistant={<AssistantSlot />} />
			<Empty title={note} />
		</PageColumn>
	);
}
