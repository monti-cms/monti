import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Field, Input, Select, SettingsGroup, SettingsPage, Switch, Textarea } from "../index.ts";

const meta: Meta = { title: "Settings page", parameters: { layout: "fullscreen" } };
export default meta;

const display = [
	{ value: "translated", label: "번역만" },
	{ value: "always", label: "언제나" },
	{ value: "never", label: "표시 안 함" },
];

export const Page: StoryObj = {
	render: () => {
		const [tab, setTab] = useState("site");
		const [changes, setChanges] = useState(1);
		return (
			<SettingsPage
				title="설정"
				value={tab}
				onValueChange={setTab}
				changeCount={changes}
				onRevert={() => setChanges(0)}
				onSave={() => setChanges(0)}
				tabs={[
					{
						value: "site",
						label: "사이트",
						content: (
							<>
								<SettingsGroup title="이름">
									<Field label="사이트 이름">
										<Input ai defaultValue="example.dev" onChange={() => setChanges(1)} />
									</Field>
								</SettingsGroup>
								<SettingsGroup title="글 쓰는 방식">
									<Field label="말투와 규칙">
										<Textarea
											defaultValue={
												"'~다'체로 쓴다. 한 문장은 짧게, 영어 낱말은 꼭 필요할 때만.\n코드 이름과 제품 이름은 옮기지 않고 그대로 둔다."
											}
										/>
									</Field>
								</SettingsGroup>
								<SettingsGroup title="공개 주소">
									<Field label="주소에 언어 표시">
										<Select options={display} defaultValue="translated" aria-label="주소에 언어 표시" />
									</Field>
								</SettingsGroup>
							</>
						),
					},
					{
						value: "languages",
						label: "언어",
						content: (
							<SettingsGroup title="쓰는 언어">
								<Switch label="한국어 (기본)" defaultChecked disabled />
								<Switch label="English" defaultChecked />
								<Switch label="日本語" />
							</SettingsGroup>
						),
					},
					{
						value: "collections",
						label: "컬렉션",
						content: (
							<SettingsGroup title="글 컬렉션">
								<Field label="이름">
									<Input defaultValue="글" />
								</Field>
							</SettingsGroup>
						),
					},
					{
						value: "admins",
						label: "관리자",
						content: (
							<SettingsGroup title="관리자">
								<Field label="이메일">
									<Input placeholder="name@example.com" />
								</Field>
							</SettingsGroup>
						),
					},
				]}
			/>
		);
	},
};
