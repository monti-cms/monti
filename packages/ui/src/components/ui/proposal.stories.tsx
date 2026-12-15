import type { Meta, StoryObj } from "@storybook/react-vite";
import { type ReactNode, useState } from "react";
import { expect, fn } from "storybook/test";
import { FileRow } from "../../primitives/file-row.tsx";
import { Checkbox } from "./checkbox.tsx";
import { Field } from "./field.tsx";
import { Input } from "./input.tsx";
import { MultiSelect } from "./multi-select.tsx";
import { DiffAdded, DiffRemoved, type Proposal } from "./proposal.tsx";
import { Radio, RadioGroup } from "./radio-group.tsx";
import { Select } from "./select.tsx";
import { Switch } from "./switch.tsx";
import { Textarea } from "./textarea.tsx";

const onReject = fn();
const onAccept = fn();
const proposal: Proposal = { onReject, onAccept };
const ignore = () => undefined;

// 제안은 글 설정(흰 판) 안의 칸에 선다.
const Panel = ({ children }: { children: ReactNode }) => (
	<div data-monti-surface="block" className="flex w-85 flex-col gap-5 rounded-block bg-block p-5">
		{children}
	</div>
);

const meta = {
	title: "Components/Proposal",
	decorators: [
		(Story) => (
			<div className="bg-frame p-5">
				<Story />
			</div>
		),
	],
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

/** 글자: 일부만 고치기 · 통째로 바꾸기 · 비우기 · 채우기. 칸의 값은 제안한 값이고, 비교는 커서가 없는 동안만 값 대신 보인다. */
export const Text: Story = {
	name: "글자",
	render: () => (
		<Panel>
			<Field label="요약" proposal={proposal}>
				<Textarea
					value="관리 화면에서 API 키를 넣는 방법을 설명한다. 키는 한 번만 보인다."
					onChange={ignore}
					diff={
						<>
							<DiffAdded>관리 화면에서</DiffAdded> API 키를 넣는 방법을 <DiffRemoved>차근차근</DiffRemoved> 설명한다.{" "}
							<DiffAdded>키는 한 번만 보인다.</DiffAdded>
						</>
					}
				/>
			</Field>
			<Field label="소개" proposal={proposal}>
				<Textarea
					value="처음 쓰는 사람도 3분이면 키를 등록할 수 있다."
					onChange={ignore}
					diff={
						<>
							<DiffRemoved>API 키를 넣는 방법을 차근차근 설명한다.</DiffRemoved>
							{"\n"}
							<DiffAdded>처음 쓰는 사람도 3분이면 키를 등록할 수 있다.</DiffAdded>
						</>
					}
				/>
			</Field>
			<Field label="SEO 제목" proposal={proposal}>
				<Input
					value=""
					placeholder="비우면 글 제목을 쓴다"
					onChange={ignore}
					diff={<DiffRemoved>Monti에서 API 키 넣는 법</DiffRemoved>}
				/>
			</Field>
			<Field label="글쓴이" proposal={proposal}>
				<Input value="정유나" onChange={ignore} diff={<DiffAdded>정유나</DiffAdded>} />
			</Field>
		</Panel>
	),
	play: async ({ canvas, userEvent }) => {
		const summary = canvas.getByRole("textbox", { name: "요약" });
		// 고리는 칸의 이름에 섞이지 않고 설명으로 읽힌다.
		await expect(summary).toHaveAccessibleDescription("Monti가 제안한 값");
		await expect(canvas.getByText("차근차근")).toBeVisible();
		await userEvent.click(canvas.getByRole("button", { name: "요약 거절" }));
		await expect(onReject).toHaveBeenCalledOnce();
		await userEvent.click(canvas.getByRole("button", { name: "요약 수락" }));
		await expect(onAccept).toHaveBeenCalledOnce();
	},
};

function TakeOver() {
	const [value, setValue] = useState("관리 화면에서 API 키를 넣는 방법");
	const [pending, setPending] = useState(true);
	return (
		<Panel>
			<Field label="요약" proposal={pending ? proposal : undefined}>
				<Textarea
					value={value}
					onChange={(event) => {
						setValue(event.target.value);
						setPending(false);
					}}
					diff={
						pending ? (
							<>
								<DiffAdded>관리 화면에서</DiffAdded> API 키를 넣는 방법
							</>
						) : undefined
					}
				/>
			</Field>
		</Panel>
	);
}

/** 직접 고치기: 칸을 누르면 비교가 사라지고 제안한 글에 커서가 선다. 고치면 쓰는 쪽이 제안을 떼고, 커서는 그대로 남는다. */
export const Edited: Story = {
	name: "직접 고치기",
	render: () => <TakeOver />,
	play: async ({ canvas, userEvent }) => {
		const box = canvas.getByRole("textbox", { name: "요약" });
		await userEvent.click(box);
		await expect(canvas.getByText("관리 화면에서")).not.toBeVisible();
		await userEvent.tab();
		await expect(canvas.getByText("관리 화면에서")).toBeVisible();
		await userEvent.click(box);
		await userEvent.type(box, "과 순서");
		await expect(canvas.getByRole("textbox", { name: "요약" })).toHaveFocus();
		await expect(canvas.getByRole("textbox", { name: "요약" })).toHaveValue("관리 화면에서 API 키를 넣는 방법과 순서");
		await expect(canvas.queryByRole("button", { name: "요약 수락" })).toBeNull();
	},
};

/** 본문 제목: 테두리 없는 큰 글자 칸에도 같은 자리, 같은 크기로 겹친다. */
export const Title: Story = {
	name: "본문 제목",
	render: () => (
		<Panel>
			<Textarea
				variant="title"
				aria-label="제목"
				rows={1}
				value="관리 화면에서 API 키 넣기"
				onChange={ignore}
				diff={
					<>
						<DiffAdded>관리 화면에서</DiffAdded> API 키 넣기
					</>
				}
			/>
		</Panel>
	),
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("textbox", { name: "제목" }));
		await expect(canvas.getByText("관리 화면에서")).not.toBeVisible();
		await userEvent.tab();
		await expect(canvas.getByText("관리 화면에서")).toBeVisible();
	},
};

/** 고르는 값: 하나 바꾸기, 태그를 빼고 더하기, 날짜 바꾸기. */
export const Choice: Story = {
	name: "고르는 값",
	render: () => (
		<Panel>
			<Field label="카테고리" proposal={proposal}>
				<Select
					aria-label="카테고리"
					value="security"
					options={[
						{ value: "guide", label: "안내" },
						{ value: "security", label: "보안" },
					]}
					diff={
						<>
							<DiffRemoved>안내</DiffRemoved> <DiffAdded>보안</DiffAdded>
						</>
					}
				/>
			</Field>
			<Field label="태그" proposal={proposal}>
				<MultiSelect
					aria-label="태그"
					options={[
						{ value: "guide", label: "안내" },
						{ value: "memo", label: "메모" },
						{ value: "api", label: "API" },
					]}
					value={["guide", "api"]}
					added={["api"]}
					removed={["memo"]}
					removeLabel={(label) => `${label} 빼기`}
					onValueChange={ignore}
				/>
			</Field>
			<Field label="공개일" proposal={proposal}>
				<Input
					type="date"
					value="2026-12-20"
					onChange={ignore}
					diff={
						<>
							<DiffRemoved>2026. 12. 15.</DiffRemoved> <DiffAdded>2026. 12. 20.</DiffAdded>
						</>
					}
				/>
			</Field>
		</Panel>
	),
	play: async ({ canvas }) => {
		// 남는 태그만 지울 수 있다.
		await expect(canvas.getByRole("button", { name: "안내 빼기" })).toBeVisible();
		await expect(canvas.queryByRole("button", { name: "API 빼기" })).toBeNull();
		await expect(canvas.queryByRole("button", { name: "메모 빼기" })).toBeNull();
	},
};

function TakeOverSwitch() {
	const [on, setOn] = useState(true);
	const [pending, setPending] = useState(true);
	return (
		<Panel>
			<Switch
				label="목록에 숨기기"
				checked={on}
				onCheckedChange={(next) => {
					setOn(next);
					setPending(false);
				}}
				proposal={pending ? proposal : undefined}
			/>
		</Panel>
	);
}

/** 제안이 걸린 스위치를 직접 바꾸면 쓰는 쪽이 제안을 떼고, 초점은 스위치에 남는다. */
export const ToggleEdited: Story = {
	name: "스위치 직접 바꾸기",
	render: () => <TakeOverSwitch />,
	play: async ({ canvas, userEvent }) => {
		await userEvent.tab();
		await userEvent.keyboard(" ");
		const hide = canvas.getByRole("switch", { name: "목록에 숨기기" });
		await expect(hide).not.toBeChecked();
		await expect(hide).toHaveFocus();
		await expect(canvas.queryByRole("button", { name: "목록에 숨기기 수락" })).toBeNull();
	},
};

/** 켜고 끄는 값: 제안한 상태가 빨갛게 선다. 라디오는 고르자고 한 쪽이 빨갛고, 지금 고른 쪽의 점이 흐리게 남는다. */
export const Toggle: Story = {
	name: "켜고 끄는 값",
	render: () => (
		<Panel>
			<Switch label="목록에 숨기기" proposal={proposal} checked />
			<Switch label="댓글 받기" proposal={proposal} checked={false} />
			<Checkbox label="맨 위에 고정" proposal={proposal} checked />
			<Checkbox label="검색에 노출" proposal={proposal} checked={false} />
			<Field label="공개 범위" proposal={proposal}>
				<RadioGroup aria-label="공개 범위" value="all">
					<Radio value="all" label="전체 공개" proposed="to" />
					<Radio value="members" label="회원 공개" proposed="from" />
					<Radio value="none" label="비공개" />
				</RadioGroup>
			</Field>
		</Panel>
	),
	play: async ({ canvas }) => {
		const hide = canvas.getByRole("switch", { name: "목록에 숨기기" });
		await expect(hide).toBeChecked();
		await expect(hide).toHaveAccessibleDescription("Monti가 제안한 값");
		await expect(canvas.getByRole("checkbox", { name: "검색에 노출" })).not.toBeChecked();
		await expect(canvas.getByRole("button", { name: "댓글 받기 수락" })).toBeVisible();
		await expect(canvas.getByRole("radio", { name: "전체 공개" })).toBeChecked();
		await expect(canvas.getByRole("radio", { name: "회원 공개" })).not.toBeChecked();
		// 고리의 설명은 고르자고 한 쪽에만 읽힌다.
		await expect(canvas.getByRole("radio", { name: "전체 공개" })).toHaveAccessibleDescription("Monti가 제안한 값");
		await expect(canvas.getByRole("radio", { name: "회원 공개" })).not.toHaveAccessibleDescription();
	},
};

/** 파일: 남는 것 · 빼는 것 · 더하는 것. */
export const Files: Story = {
	name: "파일",
	render: () => (
		<Panel>
			<Field label="첨부" proposal={proposal}>
				<div className="flex flex-col gap-1.5">
					<FileRow name="목차.pdf" onRemove={ignore} removeLabel="목차.pdf 빼기" />
					<FileRow name="키-발급-안내.pdf" change="removed" />
					<FileRow name="키-발급-안내-2판.pdf" change="added" />
				</div>
			</Field>
		</Panel>
	),
};

/** 긴 이름과 오류: 이름이 길면 줄을 바꾸고 `거절 | 수락`은 줄 끝에 남는다. */
export const Edge: Story = {
	name: "긴 이름 · 오류",
	render: () => (
		<Panel>
			<Field label="검색 결과와 브라우저 탭, 공유 카드에 함께 보이는 사이트의 이름" proposal={proposal}>
				<Input value="example.dev" onChange={ignore} diff={<DiffAdded>example.dev</DiffAdded>} />
			</Field>
			<Field label="주소" proposal={proposal} error="이미 쓰는 주소예요">
				<Input
					value="api-key"
					onChange={ignore}
					diff={
						<>
							<DiffRemoved>old-key</DiffRemoved> <DiffAdded>api-key</DiffAdded>
						</>
					}
				/>
			</Field>
			<Switch label="검색 결과와 브라우저 탭, 공유 카드에 이 글을 보이지 않기" proposal={proposal} checked />
		</Panel>
	),
	play: async ({ canvas }) => {
		const input = canvas.getByRole("textbox", { name: "주소" });
		// 오류여도 비교 뒤의 값은 보이지 않고, 올림 색이 나오는 글자색은 그대로 남는다.
		await expect(getComputedStyle(input).webkitTextFillColor).toBe("rgba(0, 0, 0, 0)");
		await expect(getComputedStyle(input).color).not.toBe("rgba(0, 0, 0, 0)");
	},
};

const LONG = "관리 화면에서 API 키를 만들고 사이트의 환경 변수에 넣어 두는 길을 처음부터 끝까지 안내";

/** 지금 값이 길 때: 칸이 줄을 늘려 제안한 값까지 다 보인다. */
export const Long: Story = {
	name: "긴 값",
	render: () => (
		<Panel>
			<Field label="SEO 제목" proposal={proposal}>
				<Input
					value="API 키 넣기"
					onChange={ignore}
					diff={
						<>
							<DiffRemoved>{LONG}</DiffRemoved> <DiffAdded>API 키 넣기</DiffAdded>
						</>
					}
				/>
			</Field>
			<Field label="카테고리" proposal={proposal}>
				<Select
					aria-label="카테고리"
					value="guide"
					options={[{ value: "guide", label: "안내" }]}
					diff={
						<>
							<DiffRemoved>{LONG}</DiffRemoved> <DiffAdded>안내</DiffAdded>
						</>
					}
				/>
			</Field>
		</Panel>
	),
	play: async ({ canvas }) => {
		for (const [field, added] of [
			[canvas.getByRole("textbox", { name: "SEO 제목" }), canvas.getByText("API 키 넣기")],
			[canvas.getByRole("combobox", { name: "카테고리" }), canvas.getByText("안내")],
		] as const) {
			const box = field.getBoundingClientRect();
			const text = added.getBoundingClientRect();
			await expect(text.right).toBeLessThan(box.right);
			await expect(text.bottom).toBeLessThan(box.bottom);
		}
	},
};
