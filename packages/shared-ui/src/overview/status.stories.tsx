import type { Meta, StoryObj } from "@storybook/react-vite";
import { Banner } from "../primitives/banner.tsx";
import { Chip } from "../primitives/chip.tsx";
import { Count } from "../primitives/count.tsx";
import { Progress } from "../primitives/progress.tsx";
import { Separator } from "../primitives/separator.tsx";
import { Cell, PSEUDO, Row, Sheet } from "../stories/kit.tsx";

const meta = { title: "Overview/Status", parameters: PSEUDO } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;
export const Overview: Story = {
	render: () => (
		<Sheet title="상태 · 개수 · 진행" columns={["기본", "주의", "위험", "비어 있음"]}>
			<Row name="Chip">
				<Cell>
					<Chip>발행됨</Chip>
				</Cell>
				<Cell>
					<Chip>검토 필요</Chip>
				</Cell>
				<Cell>
					<Chip disabled>사용 안 함</Chip>
				</Cell>
				<Cell>
					<Chip> </Chip>
				</Cell>
			</Row>
			<Row name="Count">
				<Cell>
					<Count>148</Count>
				</Cell>
				<Cell>
					<Count tone="warning">3</Count>
				</Cell>
				<Cell>
					<Count tone="danger">2</Count>
				</Cell>
				<Cell>
					<Count>0</Count>
				</Cell>
			</Row>
			<Row name="Progress">
				<Cell>
					<Progress value={42} label="진행" />
				</Cell>
				<Cell>
					<Progress value={72} label="주의" />
				</Cell>
				<Cell>
					<Progress value={100} label="완료" />
				</Cell>
				<Cell>
					<Progress value={0} label="시작 전" />
				</Cell>
			</Row>
			<Row name="Separator">
				<Cell>
					<Separator />
				</Cell>
				<Cell>
					<Separator label="또는" />
				</Cell>
				<Cell>
					<Separator orientation="vertical" length="control" />
				</Cell>
				<Cell>
					<Separator orientation="vertical" length="bar" />
				</Cell>
			</Row>
			<Row name="Banner">
				<Cell>
					<div style={{ width: 240 }}>
						<Banner title="원문 언어 변경" />
					</div>
				</Cell>
				<Cell>
					<div style={{ width: 240 }}>
						<Banner title="다시 검토해 주세요" tone="warning" />
					</div>
				</Cell>
				<Cell>
					<div style={{ width: 240 }}>
						<Banner title="저장 실패" tone="danger" />
					</div>
				</Cell>
				<Cell>
					<div style={{ width: 240 }}>
						<Banner title="휴지통의 글" tone="neutral" />
					</div>
				</Cell>
			</Row>
		</Sheet>
	),
};
