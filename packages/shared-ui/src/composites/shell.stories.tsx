import type { Meta, StoryObj } from "@storybook/react-vite";
import { FileText, Image, PanelLeftClose, Settings, Tag, Trash2, Users, Wrench } from "lucide-react";
import { useState } from "react";
import { Button, Icon, PageHeader, Segmented, Sidebar, SidebarItem, SidebarSection, TopBar } from "../index.ts";

const meta: Meta = { title: "App shell", parameters: { layout: "fullscreen" } };
export default meta;

function Nav() {
	const [theme, setTheme] = useState("system");
	return (
		<Sidebar
			title="Monti 블로그"
			headAction={
				<Button variant="quiet" size="sm" iconOnly aria-label="사이드바 접기">
					<Icon icon={PanelLeftClose} />
				</Button>
			}
			footer={
				<Segmented
					aria-label="테마"
					value={theme}
					onValueChange={setTheme}
					options={[
						{ value: "system", label: "시스템" },
						{ value: "light", label: "밝게" },
						{ value: "dark", label: "어둡게" },
					]}
				/>
			}
		>
			<SidebarSection label="콘텐츠">
				<SidebarItem icon={FileText} count={26} current>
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
				<SidebarItem icon={Users} count={6}>
					사람
				</SidebarItem>
				<SidebarItem icon={Image} count={11}>
					미디어
				</SidebarItem>
			</SidebarSection>
			<SidebarSection label="관리" bottom>
				<SidebarItem icon={Trash2} count={3}>
					휴지통
				</SidebarItem>
				<SidebarItem icon={Wrench}>도구</SidebarItem>
				<SidebarItem icon={Settings}>설정</SidebarItem>
			</SidebarSection>
		</Sidebar>
	);
}

export const Sidebars: StoryObj = {
	render: () => (
		<div style={{ height: 640, display: "flex", gap: 24 }}>
			<Nav />
			<div style={{ flex: 1 }}>
				<PageHeader title="글" count={16}>
					<Button variant="primary" size="lg">
						새 글
					</Button>
				</PageHeader>
			</div>
		</div>
	),
};

export const TopBars: StoryObj = {
	render: () => {
		const [version, setVersion] = useState("draft");
		const [open, setOpen] = useState(false);
		return (
			<TopBar
				backLabel="글 목록"
				title="블로그를 다시 만든 이유"
				version={{
					value: version,
					onChange: setVersion,
					options: [
						{ value: "draft", label: "초안", note: "고치는 중" },
						{ value: "published", label: "발행본", note: "08. 15 발행" },
					],
				}}
				savedLabel="2분 전에 저장함"
				settingsOpen={open}
				onToggleSettings={() => setOpen(!open)}
			/>
		);
	},
};
