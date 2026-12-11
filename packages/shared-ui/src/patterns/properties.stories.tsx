import type { Meta, StoryObj } from "@storybook/react-vite";
import { TrashCan } from "../icons.ts";
import { Button } from "../primitives/button.tsx";
import { Switch } from "../primitives/choice.tsx";
import { Field } from "../primitives/field.tsx";
import { Input } from "../primitives/input.tsx";
import { LONG_LABEL, LONG_SLUG, LONG_TITLE } from "../stories/extremes.ts";
import { forced, Width } from "../stories/kit.tsx";
import { CountRow, DescriptionItem, DescriptionList } from "./description-list.tsx";
import { PropertyGroup } from "./property-group.tsx";
import { Section } from "./section.tsx";
import { SettingRow } from "./setting-row.tsx";

/** 설정과 속성의 짜임: 절, 설정 줄, 이름과 값, 속성 묶음. */
const meta = {
	title: "Properties/Properties",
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

const field = (label: string, value: string) => (
	<Field label={label}>
		<Input defaultValue={value} />
	</Field>
);

export const SectionGrid: Story = {
	render: () => (
		<>
			<Section layout="grid" title="사이트" description="사이트 이름과 주소는 공개 화면과 피드에 쓰입니다.">
				{field("사이트 이름", "몬티 블로그")}
			</Section>
			<Section layout="grid" title="공개 주소" description="한 번 정하면 바꾸기 어렵습니다." last>
				{field("주소", "https://monti.blog")}
			</Section>
		</>
	),
};
export const SectionFlow: Story = {
	render: () => (
		<>
			<Section title="사이트">
				{field("사이트 이름", "몬티 블로그")}
				{field("주소", "https://monti.blog")}
			</Section>
			<Section title="공개 주소" last>
				{field("주소에 언어 표시", "항상")}
			</Section>
		</>
	),
};
export const SectionStackedDense: Story = {
	render: () => (
		<div style={{ width: 360 }}>
			<Section title="편집기" stacked>
				{field("기본 언어", "한국어")}
			</Section>
			<Section title="도구" dense>
				<Switch label="본문 템플릿" defaultChecked />
				<Switch label="코드 블록" />
			</Section>
		</div>
	),
};
export const SectionDanger: Story = {
	render: () => (
		<Section layout="grid" title="위험 구역" tone="danger" last>
			<SettingRow
				tone="danger"
				title="컬렉션 지우기"
				description="‘글’ 26편과 필드 22개가 휴지통으로 갑니다. 30일 안에 되살릴 수 있습니다."
				control={
					<Button variant="outline-danger" size="sm">
						<TrashCan />
						지우기…
					</Button>
				}
			/>
		</Section>
	),
};

const settingRows = (
	<>
		<SettingRow
			title="본문 템플릿"
			description="편집기의 / 메뉴에서 미리 만든 본문을 넣습니다. 끄면 ‘도구 › 템플릿’도 숨겨집니다."
			control={<Switch aria-label="본문 템플릿" defaultChecked />}
		/>
		<SettingRow
			align="center"
			lead={<span className="sb-avatar">하</span>}
			title="김하늘"
			description="haneul@example.com · 관리자"
			control={
				<Button variant="secondary" size="sm">
					로그아웃
				</Button>
			}
		/>
	</>
);
export const SettingRows: Story = { render: () => <div style={{ display: "grid", gap: 24 }}>{settingRows}</div> };
export const Hover: Story = {
	parameters: forced("hover"),
	render: () => <div style={{ display: "grid", gap: 24 }}>{settingRows}</div>,
};
export const FocusVisible: Story = {
	parameters: forced("focusVisible"),
	render: () => <div style={{ display: "grid", gap: 24 }}>{settingRows}</div>,
};
export const Disabled: Story = {
	render: () => (
		<SettingRow
			title="본문 템플릿"
			description="개발 모드가 아니라 바꿀 수 없습니다."
			control={<Switch aria-label="본문 템플릿" defaultChecked disabled />}
		/>
	),
};

export const Descriptions: Story = {
	render: () => (
		<div style={{ display: "grid", gap: 32 }}>
			<DescriptionList>
				<DescriptionItem label="종류">글 발행</DescriptionItem>
				<DescriptionItem label="보낸 곳" mono>
					https://hooks.monti.blog/deploy
				</DescriptionItem>
				<DescriptionItem label="결과">503 · 서버가 잠시 응답하지 않아 10분 뒤에 다시 보냅니다</DescriptionItem>
			</DescriptionList>
			<DescriptionList variant="summary">
				<DescriptionItem label="글" note="초안 12 · 발행 130 · 보관 6">
					148
				</DescriptionItem>
				<DescriptionItem label="미디어" note="파일 포함">
					24
				</DescriptionItem>
			</DescriptionList>
			<div style={{ width: 300 }}>
				<CountRow label="글" count={1} />
				<CountRow label="미디어 정보(파일 제외)" count={4} />
			</div>
		</div>
	),
};
export const PropertyGroups: Story = {
	render: () => (
		<div style={{ width: 312, display: "grid", gap: 24 }}>
			<PropertyGroup title="발행">
				{field("주소", "/posts/first-spring")}
				{field("발행한 날", "2026. 11. 3")}
			</PropertyGroup>
			<PropertyGroup>{field("요약", "")}</PropertyGroup>
		</div>
	),
};
/** 이름이 비었으면 아무것도 없다: 절은 제목만, 목록은 비어 있다. */
export const Empty: Story = {
	render: () => (
		<>
			<Section title="빈 절" last>
				{null}
			</Section>
			<DescriptionList>{null}</DescriptionList>
		</>
	),
};
/** 긴 제목 · 이름 · 레이블은 줄을 바꾸고, 끊김 없는 값도 칸 안에서 끊는다. */
export const LongContent: Story = {
	render: () => (
		<>
			<Section layout="grid" title={LONG_LABEL} description={LONG_TITLE}>
				<SettingRow title={LONG_TITLE} description={LONG_SLUG} control={<Switch aria-label="긴 설정" />} />
			</Section>
			<DescriptionList>
				<DescriptionItem label={LONG_LABEL}>{LONG_TITLE}</DescriptionItem>
				<DescriptionItem label="주소" mono>
					{LONG_SLUG}
				</DescriptionItem>
			</DescriptionList>
		</>
	),
};
export const ManyItems: Story = {
	render: () => (
		<DescriptionList>
			{Array.from({ length: 30 }, (_, index) => (
				<DescriptionItem key={`item-${index + 1}`} label={`항목 ${index + 1}`}>
					값 {index + 1}
				</DescriptionItem>
			))}
		</DescriptionList>
	),
};
export const Dark: Story = {
	globals: { theme: "dark" },
	render: () => (
		<>
			<Section layout="grid" title="사이트" description="사이트 이름과 주소는 공개 화면에 쓰입니다.">
				{settingRows}
			</Section>
			<Section layout="grid" title="위험 구역" tone="danger" last>
				<SettingRow
					tone="danger"
					title="컬렉션 지우기"
					description="30일 안에 되살릴 수 있습니다."
					control={
						<Button variant="outline-danger" size="sm">
							지우기…
						</Button>
					}
				/>
			</Section>
		</>
	),
};
