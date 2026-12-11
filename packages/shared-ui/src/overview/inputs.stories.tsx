import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ReactNode } from "react";
import { Renew } from "../icons.ts";
import { Field } from "../primitives/field.tsx";
import { IconButton } from "../primitives/icon-button.tsx";
import { Input, SecretInput, Textarea } from "../primitives/input.tsx";
import { SearchBox } from "../primitives/search-box.tsx";
import { Select } from "../primitives/select.tsx";
import { Cell, PSEUDO, Row, Sheet, STATES } from "../stories/kit.tsx";

/** 입력 무리 전부를 상태마다 한 장에: 스크린숏 시트용. */
const meta = { title: "Overview/Inputs", parameters: PSEUDO } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const TOPICS = [
	{ value: "guide", label: "안내" },
	{ value: "notice", label: "공지" },
];

/** 칸은 한 번에 하나만 포커스를 받는다: 칸의 글(input focus)과 끝 버튼(button focus)을 따로 그린다. */
const FIELD_STATES = STATES.flatMap<{ name: string; title: string; className?: string }>((state) =>
	state.name === "focus"
		? [
				{ name: "input", title: "input focus", className: "sb-focus-input" },
				{ name: "button", title: "button focus", className: "sb-focus-button" },
			]
		: [state],
);

const COLUMNS = [...FIELD_STATES.map((state) => state.title), "error", "empty"];

function Line({
	name,
	action = false,
	draw,
}: {
	name: string;
	/** 끝 버튼이 있는 칸만 button focus 칸을 그린다(없으면 "—"). */
	action?: boolean;
	draw: (state: { disabled?: boolean; invalid?: boolean; empty?: boolean }) => ReactNode;
}) {
	return (
		<Row name={name}>
			{FIELD_STATES.map((state) => (
				<Cell key={state.name} className={state.className}>
					{state.name === "button" && !action ? (
						<span className="sb-col" style={{ width: 150 }}>
							—
						</span>
					) : (
						<div style={{ width: 150 }}>{draw({ disabled: state.name === "disabled" })}</div>
					)}
				</Cell>
			))}
			<Cell>
				<div style={{ width: 150 }}>{draw({ invalid: true })}</div>
			</Cell>
			<Cell>
				<div style={{ width: 150 }}>{draw({ empty: true })}</div>
			</Cell>
		</Row>
	);
}

export const Overview: Story = {
	render: () => (
		<>
			<Sheet title="Fields" columns={COLUMNS}>
				{(["lg", "md", "sm"] as const).map((size) => (
					<Line
						key={size}
						name={`Input ${size}`}
						draw={({ empty, ...state }) => (
							<Input size={size} defaultValue={empty ? "" : "봄 신상품"} placeholder="비어 있음" {...state} />
						)}
					/>
				))}
				<Line
					name="Input + action"
					action
					draw={({ empty, ...state }) => (
						<Input
							mono
							defaultValue={empty ? "" : "spring"}
							placeholder="주소"
							{...state}
							action={
								<IconButton label="다시 만들기">
									<Renew />
								</IconButton>
							}
						/>
					)}
				/>
				<Line
					name="Textarea"
					draw={({ empty, ...state }) => (
						<Textarea defaultValue={empty ? "" : "봄에 새로 들어온 상품"} placeholder="요약" {...state} />
					)}
				/>
				<Line
					name="Textarea + action"
					action
					draw={({ empty, ...state }) => (
						<Textarea
							defaultValue={empty ? "" : "봄에 새로 들어온 상품"}
							placeholder="요약"
							{...state}
							action={
								<IconButton label="다시 만들기">
									<Renew />
								</IconButton>
							}
						/>
					)}
				/>
				<Line
					name="SecretInput"
					action
					draw={({ empty, ...state }) => (
						<SecretInput
							defaultValue={empty ? "" : "sk-ant-api03"}
							placeholder="키"
							showLabel="보기"
							hideLabel="가리기"
							{...state}
						/>
					)}
				/>
				<Line
					name="Select"
					draw={({ empty, ...state }) => (
						<Select
							items={TOPICS}
							label="주제"
							defaultValue={empty ? null : "guide"}
							placeholder="고르기…"
							{...state}
						/>
					)}
				/>
			</Sheet>
			<Sheet title="SearchBox" columns={["search", "search empty"]}>
				<Row name="">
					<Cell>
						<SearchBox value="봄" onValueChange={() => {}} label="글 찾기" />
					</Cell>
					<Cell>
						<SearchBox value="" onValueChange={() => {}} label="글 찾기" placeholder="글 찾기" />
					</Cell>
				</Row>
			</Sheet>
			<Sheet title="Field" columns={["기본", "오류", "설명"]}>
				<Row name="">
					<Cell>
						<div style={{ width: 200 }}>
							<Field label="제목" error={null}>
								<Input defaultValue="봄 신상품" />
							</Field>
						</div>
					</Cell>
					<Cell>
						<div style={{ width: 200 }}>
							<Field label="주소" error="이미 쓰는 주소입니다.">
								<Input mono defaultValue="spring" />
							</Field>
						</div>
					</Cell>
					<Cell>
						<div style={{ width: 200 }}>
							<Field label="비밀번호" description="10자 이상" required>
								<SecretInput kind="password" placeholder="비밀번호" />
							</Field>
						</div>
					</Cell>
				</Row>
			</Sheet>
		</>
	),
};
