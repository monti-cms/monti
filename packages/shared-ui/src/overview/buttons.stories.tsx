import type { Meta, StoryObj } from "@storybook/react-vite";
import { Add, ArrowUp, OverflowMenuHorizontal, Settings, TrashCan } from "../icons.ts";
import { Button, type ButtonVariant, type ControlSize } from "../primitives/button.tsx";
import { Caret } from "../primitives/caret.tsx";
import { IconButton } from "../primitives/icon-button.tsx";
import { MenuItem } from "../primitives/menu.tsx";
import { SplitButton } from "../primitives/split-button.tsx";
import { TextButton } from "../primitives/text-button.tsx";
import { Cell, PSEUDO, Row, Sheet, STATES, StateRow } from "../stories/kit.tsx";

/** 버튼 무리 전부를 상태마다 한 장에: 스크린숏 시트용. */
const meta = { title: "Overview/Buttons", parameters: PSEUDO } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const VARIANTS: readonly ButtonVariant[] = [
	"primary",
	"secondary",
	"ghost",
	"ghost-danger",
	"danger",
	"outline-danger",
];
const SIZES: readonly ControlSize[] = ["lg", "md", "sm", "xs"];
const COLUMNS = STATES.map((state) => state.title);

export const Overview: Story = {
	render: () => (
		<>
			<Sheet title="Button · md" columns={[...COLUMNS, "loading", "with icon"]}>
				{VARIANTS.map((variant) => (
					<Row key={variant} name={variant}>
						{STATES.map((state) => (
							<Cell key={state.name} className={state.className}>
								<Button variant={variant} disabled={state.name === "disabled"}>
									저장
								</Button>
							</Cell>
						))}
						<Cell>
							<Button variant={variant} loading>
								저장 중
							</Button>
						</Cell>
						<Cell>
							<Button variant={variant} icon={<Add />}>
								새 글
							</Button>
						</Cell>
					</Row>
				))}
			</Sheet>
			<Sheet title="Button · sizes" columns={["primary", "secondary", "ghost", "loading", "long label"]}>
				{SIZES.map((size) => (
					<Row key={size} name={size}>
						<Cell>
							<Button size={size}>저장</Button>
						</Cell>
						<Cell>
							<Button size={size} variant="secondary">
								미리보기
							</Button>
						</Cell>
						<Cell>
							<Button size={size} variant="ghost">
								취소
							</Button>
						</Cell>
						<Cell>
							<Button size={size} loading>
								저장 중
							</Button>
						</Cell>
						<Cell>
							<Button size={size} variant="secondary">
								저장하고 모든 언어에 적용하기
							</Button>
						</Cell>
					</Row>
				))}
			</Sheet>
			<Sheet title="IconButton" columns={COLUMNS}>
				<StateRow
					name="ghost md"
					render={(disabled) => (
						<IconButton label="더 보기" disabled={disabled}>
							<OverflowMenuHorizontal />
						</IconButton>
					)}
				/>
				<StateRow
					name="pressed sm"
					render={(disabled) => (
						<IconButton size="sm" label="속성" pressed disabled={disabled}>
							<Settings />
						</IconButton>
					)}
				/>
				<StateRow
					name="danger xs"
					render={(disabled) => (
						<IconButton size="xs" tone="danger" label="지우기" disabled={disabled}>
							<TrashCan />
						</IconButton>
					)}
				/>
				<StateRow
					name="primary"
					render={(disabled) => (
						<IconButton variant="primary" label="보내기" disabled={disabled}>
							<ArrowUp />
						</IconButton>
					)}
				/>
			</Sheet>
			<Sheet title="SplitButton" columns={COLUMNS}>
				{(["primary", "secondary"] as const).map((variant) => (
					<StateRow
						key={variant}
						name={variant}
						render={(disabled) => (
							<SplitButton
								variant={variant}
								menuLabel="발행 방법"
								menu={<MenuItem>오늘 날짜로 다시 발행</MenuItem>}
								disabled={disabled}
							>
								발행하기
							</SplitButton>
						)}
					/>
				))}
			</Sheet>
			<Sheet title="TextButton" columns={COLUMNS}>
				{(["plain", "underline", "quiet", "danger"] as const).map((variant) => (
					<StateRow
						key={variant}
						name={variant}
						render={(disabled) => (
							<TextButton variant={variant} disabled={disabled}>
								되돌리기
							</TextButton>
						)}
					/>
				))}
				<StateRow
					name="caption + caret"
					render={(disabled) => (
						<TextButton size="caption" disabled={disabled}>
							정렬
							<Caret />
						</TextButton>
					)}
				/>
			</Sheet>
		</>
	),
};
