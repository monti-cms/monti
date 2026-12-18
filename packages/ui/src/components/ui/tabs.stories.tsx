import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { Tab, TabList, TabPanel, Tabs } from "./tabs.tsx";

const meta = {
	title: "Components/Display/Tabs",
	component: Tabs,
	args: { defaultValue: "site" },
	render: (args) => (
		<Tabs {...args}>
			<TabList>
				<Tab value="site">사이트</Tab>
				<Tab value="locale" count={3}>
					언어
				</Tab>
				<Tab value="collection">컬렉션</Tab>
				<Tab value="admin" disabled>
					관리자
				</Tab>
			</TabList>
			<TabPanel value="site">사이트 설정</TabPanel>
			<TabPanel value="locale">언어 설정</TabPanel>
			<TabPanel value="collection">컬렉션 설정</TabPanel>
		</Tabs>
	),
} satisfies Meta<typeof Tabs>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "기본",
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("tab", { name: /언어/ }));
		await expect(canvas.getByText("언어 설정")).toBeVisible();
	},
};
