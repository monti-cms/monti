import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./button.tsx";
import {
	Popover,
	PopoverContent,
	PopoverDescription,
	PopoverHeader,
	PopoverTitle,
	PopoverTrigger,
} from "./popover.tsx";

const meta = { title: "Overlays/Popover", component: Popover } satisfies Meta<typeof Popover>;
export default meta;
type Story = StoryObj<typeof meta>;

function Example({
	width,
	padding = "default",
}: {
	width?: "sm" | "md" | "lg" | "auto" | "anchor";
	padding?: "default" | "menu" | "none";
}) {
	return (
		<Popover defaultOpen>
			<PopoverTrigger render={<Button variant="secondary">예약 발행</Button>} />
			<PopoverContent width={width} padding={padding}>
				<PopoverHeader>
					<PopoverTitle>예약 발행</PopoverTitle>
					<PopoverDescription>11월 4일 오전 9:00에 사이트에 올라갑니다.</PopoverDescription>
				</PopoverHeader>
			</PopoverContent>
		</Popover>
	);
}

export const Default: Story = { render: () => <Example /> };
export const SmallMenu: Story = { render: () => <Example width="sm" padding="menu" /> };
export const Large: Story = { render: () => <Example width="lg" /> };
export const AnchorWidth: Story = { render: () => <Example width="anchor" /> };
export const AutoWidth: Story = { render: () => <Example width="auto" /> };
export const NoPadding: Story = { render: () => <Example width="md" padding="none" /> };
export const Empty: Story = {
	render: () => (
		<Popover defaultOpen>
			<PopoverTrigger render={<Button variant="secondary">비어 있음</Button>} />
			<PopoverContent />
		</Popover>
	),
};
export const LongContent: Story = {
	render: () => (
		<Popover defaultOpen>
			<PopoverTrigger render={<Button variant="secondary">자세히</Button>} />
			<PopoverContent width="sm">
				<PopoverHeader>
					<PopoverTitle>화면이 좁아도 문장이 잘리지 않고 줄을 바꿔 모두 읽힙니다</PopoverTitle>
					<PopoverDescription>내용이 길어질 때는 카드 안에서 스크롤하며 끝까지 확인할 수 있습니다.</PopoverDescription>
				</PopoverHeader>
			</PopoverContent>
		</Popover>
	),
};
