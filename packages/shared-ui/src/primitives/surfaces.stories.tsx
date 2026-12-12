import type { Meta, StoryObj } from "@storybook/react-vite";
import { AiText, Button, Card, Checkbox, Chip, Field, Input, Menu, MenuItem, MenuSeparator, Switch } from "../index.ts";

const meta: Meta = { title: "Surfaces" };
export default meta;

export const Cards: StoryObj = {
	render: () => (
		<div className="sb-row" style={{ alignItems: "flex-start" }}>
			{([0, 1, 2] as const).map((level) => (
				<div key={level} style={{ width: 260 }}>
					<Card level={level}>
						<div className="sb-col" style={{ width: "100%" }}>
							<strong>단계 {level}</strong>
							<Field label="칸">
								<Input defaultValue="이 칸의 바탕은 단계를 따른다" />
							</Field>
							<div className="sb-row">
								<Button>보조</Button>
								<Chip>칩</Chip>
							</div>
						</div>
					</Card>
				</div>
			))}
		</div>
	),
};

export const AiChanged: StoryObj = {
	render: () => (
		<div className="sb-col">
			<div className="sb-row">
				<Chip>보통 칩</Chip>
				<Chip ai>AI가 채운 칩</Chip>
				<Chip onRemove={() => {}}>지울 수 있는 칩</Chip>
			</div>
			<Checkbox label="공개" ai defaultChecked />
			<Switch label="댓글 허용" ai defaultChecked />
			<p>
				요약: <AiText>블로그를 다시 만든 이유</AiText>
			</p>
		</div>
	),
};

export const Menus: StoryObj = {
	render: () => (
		<Menu trigger={<Button>메뉴 열기</Button>}>
			<MenuItem>이름 바꾸기</MenuItem>
			<MenuItem trail="⌘D">복제</MenuItem>
			<MenuSeparator />
			<MenuItem danger>지우기</MenuItem>
		</Menu>
	),
};
