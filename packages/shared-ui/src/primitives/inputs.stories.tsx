import type { Meta, StoryObj } from "@storybook/react-vite";
import { Plus, Settings } from "lucide-react";
import { Button, Field, Icon, Input, Select, Textarea } from "../index.ts";

const meta: Meta = { title: "Inputs" };
export default meta;

const options = [
	{ value: "ko", label: "한국어" },
	{ value: "en", label: "English" },
];

export const Buttons: StoryObj = {
	render: () => (
		<>
			{(["primary", "secondary", "quiet", "danger"] as const).map((variant) => (
				<div className="sb-row" key={variant}>
					{(["lg", "md", "sm", "xs"] as const).map((size) => (
						<Button key={size} variant={variant} size={size}>
							{variant} {size}
						</Button>
					))}
					<Button variant={variant} disabled>
						비활성
					</Button>
					<Button variant={variant} loading>
						저장 중
					</Button>
				</div>
			))}
			<div className="sb-row">
				<Button iconOnly aria-label="설정">
					<Icon icon={Settings} />
				</Button>
				<Button variant="primary" iconOnly size="lg" aria-label="추가">
					<Icon icon={Plus} />
				</Button>
			</div>
		</>
	),
};

export const Fields: StoryObj = {
	render: () => (
		<div className="sb-col">
			<Field label="제목">
				<Input placeholder="제목을 입력하세요" />
			</Field>
			<Field label="요약 (AI가 채움)" help="사람이 고치면 보통 색으로 돌아갑니다.">
				<Input ai defaultValue="블로그를 다시 만든 이유" />
			</Field>
			<Field label="주소" error="이미 쓰고 있는 주소입니다.">
				<Input defaultValue="hello" />
			</Field>
			<Field label="설명">
				<Textarea placeholder="설명을 입력하세요" />
			</Field>
			<Field label="언어">
				<Select options={options} placeholder="언어 고르기" />
			</Field>
			<Field label="언어 (AI가 채움)">
				<Select options={options} defaultValue="ko" ai />
			</Field>
		</div>
	),
};
