// 스토리 전용 시안 조각: 부품 스토리와 화면 미리보기가 같은 사이드바·막대를 쓴다. 부품 코드는 이 파일을 가져오지 않는다.
import { Button, Icon, SegmentedControl } from "@monti-cms/shared-ui";
import { ChevronDown, FileText, Image, SlidersHorizontal, Tag, Trash2, User, Wrench } from "lucide-react";
import { Sidebar, SidebarGroup, SidebarItem } from "../sidebar.tsx";

const themes = [
	{ value: "system", label: "시스템" },
	{ value: "light", label: "밝게" },
	{ value: "dark", label: "어둡게" },
];

type Active = "posts" | "settings";

/** 시안 사이드바의 바닥 칸(테마 고르기). */
export function DemoSidebarFooter() {
	return <SegmentedControl aria-label="테마" options={themes} defaultValue="system" />;
}

/** 시안 사이드바의 두 묶음(콘텐츠 · 관리). `active`로 지금 보는 항목을 고른다. */
export function DemoSidebarGroups({ active }: { active: Active }) {
	return (
		<>
			<SidebarGroup label="콘텐츠">
				<SidebarItem icon={FileText} count={26} active={active === "posts"}>
					글
				</SidebarItem>
				<SidebarItem depth={1} count={4}>
					안내
				</SidebarItem>
				<SidebarItem depth={2} count={2}>
					국내
				</SidebarItem>
				<SidebarItem depth={1} count={4}>
					소식
				</SidebarItem>
				<SidebarItem icon={Tag} count={8}>
					태그
				</SidebarItem>
				<SidebarItem icon={User} count={6}>
					사람
				</SidebarItem>
				<SidebarItem icon={Image} count={11}>
					미디어
				</SidebarItem>
			</SidebarGroup>
			<SidebarGroup label="관리">
				<SidebarItem icon={Trash2} count={3}>
					휴지통
				</SidebarItem>
				<SidebarItem icon={Wrench}>도구</SidebarItem>
				<SidebarItem icon={SlidersHorizontal} active={active === "settings"}>
					설정
				</SidebarItem>
			</SidebarGroup>
		</>
	);
}

/** 시안의 사이드바 전체. */
export function DemoSidebar({ active }: { active: Active }) {
	return (
		<Sidebar siteName="Monti 블로그" onToggle={() => {}} footer={<DemoSidebarFooter />}>
			<DemoSidebarGroups active={active} />
		</Sidebar>
	);
}

/** 시안의 일괄 작업 막대 버튼들. */
export function DemoBulkActions() {
	return (
		<>
			<Button variant="quiet">
				폴더로 옮기기 <Icon icon={ChevronDown} />
			</Button>
			<Button variant="quiet">발행</Button>
			<Button variant="quiet">발행 취소</Button>
			<Button variant="danger">
				<Icon icon={Trash2} />
				휴지통으로
			</Button>
		</>
	);
}
