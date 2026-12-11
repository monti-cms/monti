import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Document, Link, TrashCan } from "../icons.ts";
import { Button } from "../primitives/button.tsx";
import { Switch } from "../primitives/choice.tsx";
import { Field } from "../primitives/field.tsx";
import { Input } from "../primitives/input.tsx";
import { UiLabelsProvider } from "../primitives/labels.tsx";
import { LONG_LABEL, LONG_SLUG, LONG_TITLE } from "../stories/extremes.ts";
import { forced } from "../stories/kit.tsx";
import {
	AlertDialog,
	AlertDialogEffect,
	AlertDialogEffects,
	Dialog,
	DialogFormFooter,
	OverlayStage,
	Sheet,
	SheetSection,
} from "./overlay.tsx";

const meta = {
	title: "Overlays/Overlays",
	decorators: [
		(Story) => (
			<UiLabelsProvider labels={KO}>
				<Story />
			</UiLabelsProvider>
		),
	],
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const KO = { cancel: "취소", close: "닫기" };

const keyForm = (
	<Field label="언어 코드" error={null}>
		<Input placeholder="예: pt-BR" />
	</Field>
);

/** 키 추가 같은 폼 창: 화면 정가운데(소유자). 필드 안의 Enter가 알약을 누른다. */
export const Default: Story = {
	render: () => (
		<Dialog defaultOpen title="언어 직접 입력" onSubmit={() => {}} footer={<DialogFormFooter submitLabel="추가" />}>
			{keyForm}
		</Dialog>
	),
};
export const WithTrigger: Story = {
	render: () => (
		<Dialog
			trigger={<Button variant="secondary">키 넣기</Button>}
			title="키 넣기"
			size="md"
			onSubmit={() => {}}
			footer={<DialogFormFooter submitLabel="저장" />}
		>
			<Field label="이름">
				<Input defaultValue="Anthropic 개인" />
			</Field>
			<Field label="키">
				<Input mono placeholder="sk-…" />
			</Field>
		</Dialog>
	),
};
/** 일하는 동안 잠긴 창: "취소"가 꺼지고 Esc와 창 밖 누르기가 아무 일을 하지 않는다. 알약은 일하는 말을 보인다. */
export const BusyLocked: Story = {
	render: () => (
		<Dialog
			defaultOpen
			title="키 넣기"
			of="Anthropic 개인"
			onSubmit={() => {}}
			footer={<DialogFormFooter submitLabel="저장" busy busyLabel="확인 중…" lockWhileBusy />}
		>
			{keyForm}
		</Dialog>
	),
};
export const Danger: Story = {
	render: () => (
		<AlertDialog
			defaultOpen
			title="공개 중인 글을 휴지통으로 옮길까요?"
			description="사이트에서 바로 내려가고 번역 2개도 함께 옮겨집니다. 복원하면 초안으로 돌아옵니다."
			actions={<Button variant="danger">휴지통으로</Button>}
		/>
	),
};
/** 세 답: 위험한 답(빨간 ghost)이 맨 앞, 그대로 두는 답(secondary), 하는 답(알약). 창은 520px. */
export const LeaveUnsaved: Story = {
	render: () => (
		<AlertDialog
			defaultOpen
			wide
			title="저장하지 않은 변경이 있습니다"
			description="떠나면 바꾼 3곳이 사라집니다."
			cancelLabel={null}
			danger={<Button variant="ghost-danger">버리고 나가기</Button>}
			actions={
				<>
					<Button variant="secondary">계속 고치기</Button>
					<Button variant="primary">저장하고 나가기</Button>
				</>
			}
		/>
	),
};
export const Hover: Story = { ...Danger, parameters: forced("hover") };
export const FocusVisible: Story = { ...Danger, parameters: forced("focusVisible") };
export const Disabled: Story = {
	render: () => (
		<Dialog
			defaultOpen
			title="키 넣기"
			footer={<DialogFormFooter submitLabel="저장" busy lockWhileBusy busyLabel="저장 중…" />}
		>
			<Field label="키" disabled>
				<Input disabled defaultValue="sk-…8e42" />
			</Field>
		</Dialog>
	),
};
/** 본문 없이 제목과 버튼만. */
export const Empty: Story = {
	render: () => <AlertDialog defaultOpen title="모두 비울까요?" actions={<Button variant="danger">비우기</Button>} />,
};
/** 200자 제목은 줄을 바꾸고, 제목 뒤의 끊김 없는 이름은 잘린다(가리키면 온전히). */
export const LongContent: Story = {
	render: () => (
		<Dialog
			defaultOpen
			title={LONG_TITLE}
			of={LONG_SLUG}
			description={LONG_LABEL}
			onSubmit={() => {}}
			footer={<DialogFormFooter submitLabel="저장" />}
		>
			<Field label={LONG_LABEL}>
				<Input defaultValue={LONG_SLUG} />
			</Field>
		</Dialog>
	),
};

function FieldSheet({ fields = 3 }: { fields?: number }) {
	const [open, setOpen] = useState(true);
	return (
		<Sheet
			open={open}
			onOpenChange={setOpen}
			title="필드 추가"
			of="노트"
			onSubmit={() => setOpen(false)}
			footerStart={
				<Button variant="ghost-danger">
					<TrashCan />
					지우기
				</Button>
			}
			footer={<DialogFormFooter submitLabel="추가" />}
		>
			<SheetSection>
				<Field label="식별자">
					<Input mono defaultValue="readingTime" />
				</Field>
				<Field label="라벨">
					<Input defaultValue="읽는 시간" />
				</Field>
			</SheetSection>
			<SheetSection title="입력 규칙">
				<Switch label="필수" spread />
				<Switch label="여러 줄" defaultChecked spread />
				{Array.from({ length: fields }, (_, index) => (
					<Field key={`field-${index + 1}`} label={`규칙 ${index + 1}`}>
						<Input />
					</Field>
				))}
			</SheetSection>
		</Sheet>
	);
}
export const SheetDefault: Story = { render: () => <FieldSheet /> };
/** 본문이 시트보다 길면 본문만 스크롤되고 머리와 발은 제자리다. */
export const SheetManyItems: Story = { render: () => <FieldSheet fields={24} /> };
export const SheetLongContent: Story = {
	render: () => (
		<Sheet defaultOpen title={LONG_TITLE} of={LONG_SLUG} footer={<DialogFormFooter submitLabel="추가" />}>
			<SheetSection title={LONG_LABEL}>
				<Field label={LONG_LABEL}>
					<Input defaultValue={LONG_SLUG} />
				</Field>
			</SheetSection>
		</Sheet>
	),
};
export const SheetLocked: Story = {
	render: () => (
		<Sheet
			defaultOpen
			title="저장 검토"
			footer={<DialogFormFooter submitLabel="저장" busy busyLabel="저장 중…" lockWhileBusy />}
		>
			<p>바뀐 3곳을 저장합니다.</p>
		</Sheet>
	),
};
export const Dark: Story = { ...Danger, globals: { theme: "dark" } };
export const SheetDark: Story = { render: () => <FieldSheet />, globals: { theme: "dark" } };
/** 판 안에 나란히 펼친 창들(개요와 같은 방식). */
export const Staged: Story = {
	render: () => (
		<OverlayStage height={360}>
			<AlertDialog
				defaultOpen
				title="영구 삭제할까요?"
				description="되돌릴 수 없습니다."
				actions={<Button variant="danger">영구 삭제</Button>}
			/>
		</OverlayStage>
	),
};

/** 무엇을 건드리는지 한 줄씩 적는 상자: 원문 언어 바꾸기(넓은 물음). 꼭 알아야 할 말은 먹색 600. */
export const Effects: Story = {
	render: () => (
		<AlertDialog
			defaultOpen
			wide
			title="원문 언어를 English로 바꿀까요?"
			description="모든 글의 기준이 English가 됩니다. 글 내용은 지워지지 않습니다."
			actions={<Button variant="primary">English를 원문으로</Button>}
		>
			<AlertDialogEffects>
				<AlertDialogEffect icon={<Document />}>
					English 글이 있는 <strong>24편</strong>은 그 글이 원문이 됩니다.
				</AlertDialogEffect>
				<AlertDialogEffect icon={<Link />}>
					공개 주소 <strong>50개</strong>가 바뀝니다.
				</AlertDialogEffect>
			</AlertDialogEffects>
		</AlertDialog>
	),
};
/** 긴 문장은 줄을 바꾸고 아이콘은 첫 줄에 선다. 끊김 없는 값도 상자 안에서 끊는다. */
export const EffectsLongContent: Story = {
	render: () => (
		<AlertDialog defaultOpen wide title="원문 언어를 바꿀까요?" actions={<Button variant="primary">바꾸기</Button>}>
			<AlertDialogEffects>
				<AlertDialogEffect icon={<Document />}>{LONG_TITLE}</AlertDialogEffect>
				<AlertDialogEffect icon={<Link />}>{LONG_SLUG}</AlertDialogEffect>
			</AlertDialogEffects>
		</AlertDialog>
	),
};
export const EffectsManyItems: Story = {
	render: () => (
		<AlertDialog defaultOpen wide title="영구 삭제할까요?" actions={<Button variant="danger">영구 삭제</Button>}>
			<AlertDialogEffects>
				{Array.from({ length: 10 }, (_, index) => (
					<AlertDialogEffect key={`effect-${index + 1}`} icon={<Document />}>
						글 <strong>{index + 1}</strong>편이 사라집니다.
					</AlertDialogEffect>
				))}
			</AlertDialogEffects>
		</AlertDialog>
	),
};
