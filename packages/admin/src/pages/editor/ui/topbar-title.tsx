import { useMessages } from "../../../shared/i18n/i18n.tsx";

/** 경로 사이의 글자(`/` · `…`). 양옆 간격은 감싼 줄의 `gap` 하나가 정한다. */
function PathMark({ children }: { children: string }) {
	return (
		<span aria-hidden="true" data-slot="path-mark" className="@max-4xl:hidden shrink-0 font-medium text-ink-soft">
			{children}
		</span>
	);
}

/** 편집기 상단바의 `폴더 / 제목`. 폴더가 겹쳐 있으면 `… / 마지막 폴더 / 제목`이고, 상단바가 좁아지면 폴더 경로를 접고 제목을 우선 보인다. */
export function TopbarTitle({ folders, title }: { folders: readonly string[]; title: string }) {
	const m = useMessages();
	const shown = title || m.list.untitled;
	return (
		<span className="inline-flex min-w-0 max-w-full items-center gap-1.5">
			{folders.length > 1 ? (
				<>
					<PathMark>…</PathMark>
					<PathMark>/</PathMark>
				</>
			) : null}
			{folders.length > 0 ? (
				<>
					{/* 구분선만 남지 않게 폴더 이름도 말줄임표만큼은 남긴다. */}
					<span
						title={folders.join(" / ")}
						className="@max-4xl:hidden min-w-6 max-w-52 shrink-[4] truncate font-medium text-ink-soft"
					>
						{folders.at(-1)}
					</span>
					<PathMark>/</PathMark>
				</>
			) : null}
			<span title={shown} className="min-w-0 max-w-72 shrink truncate">
				{shown}
			</span>
		</span>
	);
}
