import { useMessages } from "../../../shared/i18n/i18n.tsx";

/** 편집기 좌상단 막대의 글 제목. 폴더 경로는 두지 않고, 길면 말줄임한다. 제목이 비었으면 `제목 없음`이다. */
export function TopbarTitle({ title }: { title: string }) {
	const m = useMessages();
	const shown = title || m.list.untitled;
	return (
		<span title={shown} className="block max-w-40 truncate">
			{shown}
		</span>
	);
}
