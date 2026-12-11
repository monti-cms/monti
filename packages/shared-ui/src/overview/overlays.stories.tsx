import type { Meta, StoryObj } from "@storybook/react-vite";
import { Document, Link, TrashCan } from "../icons.ts";
import { PropertyPanel, SidePanel } from "../layout/side-panel.tsx";
import {
	AlertDialog,
	AlertDialogEffect,
	AlertDialogEffects,
	Dialog,
	DialogFormFooter,
	OverlayStage,
	Sheet,
	SheetSection,
} from "../patterns/overlay.tsx";
import { PropertyGroup } from "../patterns/property-group.tsx";
import { Button } from "../primitives/button.tsx";
import { Switch } from "../primitives/choice.tsx";
import { Field } from "../primitives/field.tsx";
import { Input } from "../primitives/input.tsx";
import { UiLabelsProvider } from "../primitives/labels.tsx";
import { LONG_SLUG, LONG_TITLE } from "../stories/extremes.ts";
import { Board, Caption } from "../stories/kit.tsx";

const meta = { title: "Overview/Overlays" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const KO = { cancel: "취소", close: "닫기" };

/** 개요의 절: 오버레이 문서의 순서(모달 · 물음, 시트, 사이드 패널). 창마다 제 판 안에 펼친다. */
export const Overview: Story = {
	render: () => (
		<UiLabelsProvider labels={KO}>
			<Board title="모달 · 물음" columns={3}>
				<div>
					<Caption>폼 창(가운데)</Caption>
					<OverlayStage height={300}>
						<Dialog
							defaultOpen
							title="언어 직접 입력"
							onSubmit={() => {}}
							footer={<DialogFormFooter submitLabel="추가" />}
						>
							<Field label="언어 코드">
								<Input placeholder="예: pt-BR" />
							</Field>
						</Dialog>
					</OverlayStage>
				</div>
				<div>
					<Caption>위험한 물음</Caption>
					<OverlayStage height={300}>
						<AlertDialog
							defaultOpen
							title="공개 중인 글을 휴지통으로 옮길까요?"
							description="사이트에서 바로 내려가고 번역 2개도 함께 옮겨집니다."
							actions={<Button variant="danger">휴지통으로</Button>}
						/>
					</OverlayStage>
				</div>
				<div>
					<Caption>일하며 잠긴 창 · 제목 뒤 이름(잘림)</Caption>
					<OverlayStage height={300}>
						<Dialog
							defaultOpen
							title="값 바꾸기"
							of={LONG_SLUG}
							onSubmit={() => {}}
							footer={<DialogFormFooter submitLabel="저장" busy busyLabel="확인 중…" lockWhileBusy />}
						>
							<Field label="키">
								<Input mono defaultValue="sk-…8e42" />
							</Field>
						</Dialog>
					</OverlayStage>
				</div>
			</Board>
			<Board title="세 답의 물음 · 긴 제목" columns={2}>
				<OverlayStage height={260}>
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
				</OverlayStage>
				<OverlayStage height={260}>
					<AlertDialog defaultOpen title={LONG_TITLE} actions={<Button variant="danger">지우기</Button>} />
				</OverlayStage>
			</Board>
			<Board title="건드리는 것의 상자" columns={2}>
				<OverlayStage height={320}>
					<AlertDialog
						defaultOpen
						wide
						title="원문 언어를 English로 바꿀까요?"
						description="모든 글의 기준이 English가 됩니다."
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
				</OverlayStage>
				<OverlayStage height={320}>
					<AlertDialog
						defaultOpen
						wide
						title="원문 언어를 바꿀까요?"
						actions={<Button variant="primary">바꾸기</Button>}
					>
						<AlertDialogEffects>
							<AlertDialogEffect icon={<Document />}>{LONG_TITLE}</AlertDialogEffect>
							<AlertDialogEffect icon={<Link />}>{LONG_SLUG}</AlertDialogEffect>
						</AlertDialogEffects>
					</AlertDialog>
				</OverlayStage>
			</Board>
			<Board title="시트" columns={2}>
				<OverlayStage height={520}>
					<Sheet
						defaultOpen
						title="필드 추가"
						of="노트"
						onSubmit={() => {}}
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
						</SheetSection>
					</Sheet>
				</OverlayStage>
				<OverlayStage height={520}>
					<Sheet defaultOpen title={LONG_TITLE} of={LONG_SLUG} footer={<DialogFormFooter submitLabel="저장" />}>
						{Array.from({ length: 12 }, (_, index) => (
							<Field key={`rule-${index + 1}`} label={`규칙 ${index + 1}`}>
								<Input defaultValue={index === 0 ? LONG_SLUG : ""} />
							</Field>
						))}
					</Sheet>
				</OverlayStage>
			</Board>
			<Board title="사이드 패널" columns={3}>
				<div style={{ height: 420, display: "flex", justifyContent: "flex-end" }}>
					<SidePanel title="cover.jpg" label="파일" onClose={() => {}} footer={<Button variant="primary">저장</Button>}>
						<Field label="대체 텍스트">
							<Input defaultValue="봄의 첫 산책길" />
						</Field>
					</SidePanel>
				</div>
				<div style={{ height: 420, display: "flex", justifyContent: "flex-end" }}>
					<PropertyPanel
						label="속성"
						value="props"
						onValueChange={() => {}}
						tabs={[
							{ value: "props", label: "속성" },
							{ value: "seo", label: "검색 노출", dot: "warning", dotLabel: "저장하지 않은 변경" },
						]}
					>
						<PropertyGroup title="발행">
							<Field label="주소">
								<Input defaultValue="/posts/first-spring" />
							</Field>
						</PropertyGroup>
					</PropertyPanel>
				</div>
				<div style={{ height: 420, display: "flex", justifyContent: "flex-end" }}>
					<SidePanel title={LONG_TITLE} label="긴 제목" onClose={() => {}}>
						<p>{LONG_SLUG}</p>
					</SidePanel>
				</div>
			</Board>
		</UiLabelsProvider>
	),
};
