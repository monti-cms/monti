import { EmptyState, PageColumn, PageHeader } from "@monti-cms/shared-ui";

export interface PlaceholderViewProps {
	title: string;
	note: string;
}

/** 아직 그리지 않은 화면의 자리: 페이지 머리와 빈 상태만. */
export function PlaceholderView({ title, note }: PlaceholderViewProps) {
	return (
		<PageColumn>
			<PageHeader title={title} />
			<EmptyState title={note} />
		</PageColumn>
	);
}
