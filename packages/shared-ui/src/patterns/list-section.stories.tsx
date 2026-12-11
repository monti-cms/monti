import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "../primitives/button.tsx";
import { Select } from "../primitives/select.tsx";
import { LONG_LABEL, LONG_SLUG, LONG_TITLE } from "../stories/extremes.ts";
import { forced, Width } from "../stories/kit.tsx";
import { ListSection, ListSectionRow } from "./list-section.tsx";

const meta = {
	title: "Table/ListSection",
	decorators: [
		(Story) => (
			<Width>
				<Story />
			</Width>
		),
	],
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const keys = (
	<ListSection title="저장된 키" count={3}>
		<ListSectionRow
			title="Anthropic 개인"
			titleCount="…a1b2"
			meta="1.24M 토큰"
			end={
				<>
					<Button size="sm" variant="ghost">
						바꾸기
					</Button>
					<Button size="sm" variant="ghost-danger">
						지우기
					</Button>
				</>
			}
		/>
		<ListSectionRow title="OpenAI" titleCount="…9f2c" muted meta="사용 없음" metaTone="faint" />
		<ListSectionRow title="검색 노출" meta="읽을 수 없음" metaTone="danger" />
	</ListSection>
);

export const Default: Story = { render: () => keys };
export const Hover: Story = { parameters: forced("hover"), render: () => keys };
export const FocusVisible: Story = { parameters: forced("focusVisible"), render: () => keys };
export const WithControl: Story = {
	render: () => (
		<ListSection
			title="모델"
			count={1}
			countTone="warning"
			actions={
				<Button size="sm" variant="ghost">
					모두 보기
				</Button>
			}
		>
			<ListSectionRow
				title="빠른 작업"
				meta="채우기 · 요청 · 번역"
				control
				end={
					<Select
						label="빠른 작업 모델"
						value="llama"
						items={[
							{ value: "llama", label: "Meta: Llama 4 Maverick (free)" },
							{ value: "claude", label: "Claude" },
						]}
					/>
				}
			/>
			<ListSectionRow title="플러그인 코드" meta="bareun" metaMono metaTone="subtle" />
		</ListSection>
	),
};
export const Empty: Story = {
	render: () => (
		<ListSection title="저장된 키" count={0}>
			{null}
		</ListSection>
	),
};
/** 긴 이름은 줄을 바꾸고(행이 커진다), 보조 줄의 값은 잘린다. */
export const LongContent: Story = {
	render: () => (
		<ListSection title={LONG_LABEL} count={2}>
			<ListSectionRow
				title={LONG_TITLE}
				titleCount="…a1b2"
				meta={LONG_SLUG}
				metaMono
				end={
					<Button size="sm" variant="ghost">
						바꾸기
					</Button>
				}
			/>
			<ListSectionRow title={LONG_SLUG} meta={LONG_TITLE} />
		</ListSection>
	),
};
export const ManyItems: Story = {
	render: () => (
		<ListSection title="저장된 키" count={40}>
			{Array.from({ length: 40 }, (_, index) => (
				<ListSectionRow
					key={`key-${index + 1}`}
					title={`키 ${index + 1}`}
					titleCount={`…${(index * 7919).toString(16).slice(-4)}`}
					meta="사용 없음"
					metaTone="faint"
				/>
			))}
		</ListSection>
	),
};
export const Dark: Story = { globals: { theme: "dark" }, render: () => keys };
