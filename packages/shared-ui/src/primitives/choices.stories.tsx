import type { Meta, StoryObj } from "@storybook/react-vite";
import { Checkbox, Radio, RadioGroup, Switch, Tab, TabList, TabPanel, Tabs } from "../index.ts";

const meta: Meta = { title: "Choices" };
export default meta;

export const Choices: StoryObj = {
	render: () => (
		<>
			<div className="sb-row">
				<Checkbox label="꺼짐" />
				<Checkbox label="켜짐" defaultChecked />
				<Checkbox label="일부" indeterminate checked />
				<Checkbox label="비활성" disabled />
			</div>
			<div className="sb-row">
				<Switch label="꺼짐" />
				<Switch label="켜짐" defaultChecked />
				<Switch label="비활성" disabled />
			</div>
			<RadioGroup defaultValue="a">
				<Radio value="a" label="첫째" />
				<Radio value="b" label="둘째" />
				<Radio value="c" label="비활성" disabled />
			</RadioGroup>
		</>
	),
};

export const TabsStory: StoryObj = {
	name: "Tabs",
	render: () => (
		<Tabs defaultValue="posts">
			<TabList>
				<Tab value="posts" count={12}>
					글
				</Tab>
				<Tab value="drafts" count={3}>
					초안
				</Tab>
				<Tab value="trash">휴지통</Tab>
			</TabList>
			<TabPanel value="posts">글 목록</TabPanel>
			<TabPanel value="drafts">초안 목록</TabPanel>
			<TabPanel value="trash">비어 있음</TabPanel>
		</Tabs>
	),
};
