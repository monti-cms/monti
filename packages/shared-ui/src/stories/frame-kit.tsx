import { useState } from "react";
import { Document, Image, RecentlyViewed, SettingsAdjust, Tag, Tools, TrashCan, User } from "../icons.ts";
import { type ScreenMode, Sidebar, SidebarGroup, SidebarItem, SidebarScreenMode } from "../patterns/sidebar.tsx";
import { UiLabelsProvider } from "../primitives/labels.tsx";

/** 스토리의 말(한국어). */
export const KO_LABELS = {
	cancel: "취소",
	close: "닫기",
	collapse: "사이드바 접기",
	expand: "사이드바 펼치기",
	themeSystem: "시스템",
	themeLight: "밝게",
	themeDark: "어둡게",
	theme: "화면 모드",
};

/** 관리자 사이드바 한 벌(스토리 예시). `folders`가 많으면 폴더 트리가 길다. */
export function DemoSidebar({
	rail: initialRail = false,
	title = "몬티 블로그",
	folders = 2,
	longNames = false,
}: {
	rail?: boolean;
	title?: string;
	folders?: number;
	longNames?: boolean;
}) {
	const [rail, setRail] = useState(initialRail);
	const [mode, setMode] = useState<ScreenMode>("system");
	const long = "아주 긴 이름의 폴더라서 사이드바 폭을 넘으면 줄을 바꿉니다";
	return (
		<UiLabelsProvider labels={KO_LABELS}>
			<Sidebar
				label="관리자 메뉴"
				title={title}
				rail={rail}
				onRailChange={setRail}
				footer={
					<SidebarGroup>
						<SidebarItem icon={<TrashCan />} label="휴지통" end={6} href="#trash" />
						<SidebarItem
							icon={<RecentlyViewed />}
							label="활동 기록"
							end={25}
							endLabel="실패"
							endTone="warning"
							href="#activity"
						/>
						<SidebarItem icon={<Tools />} label="도구" href="#tools" />
						<SidebarItem icon={<SettingsAdjust />} label="설정" href="#settings" />
					</SidebarGroup>
				}
				foot={<SidebarScreenMode value={mode} onValueChange={setMode} />}
			>
				<SidebarGroup>
					<SidebarItem icon={<Document />} label="글" end={148} current href="#posts">
						{Array.from({ length: folders }, (_, index) => (
							<SidebarItem
								key={`folder-${index + 1}`}
								depth={((index % 3) + 1) as 1 | 2 | 3}
								label={longNames && index === 0 ? long : `폴더 ${index + 1}`}
								end={(index * 7) % 30}
								current={index === 1}
								href={`#folder-${index + 1}`}
							/>
						))}
					</SidebarItem>
					<SidebarItem icon={<Tag />} label={longNames ? long : "태그"} end={8} href="#tags" />
					<SidebarItem icon={<User />} label="사람" end={2} href="#people" />
					<SidebarItem icon={<Image />} label="미디어" href="#media" />
				</SidebarGroup>
			</Sidebar>
		</UiLabelsProvider>
	);
}
