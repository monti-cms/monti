import type { Meta, StoryObj } from "@storybook/react-vite";
import { CountRow, DescriptionItem, DescriptionList } from "../patterns/description-list.tsx";
import { PropertyGroup } from "../patterns/property-group.tsx";
import { Section } from "../patterns/section.tsx";
import { SettingRow } from "../patterns/setting-row.tsx";
import { Button } from "../primitives/button.tsx";
import { Switch } from "../primitives/choice.tsx";
import { Field } from "../primitives/field.tsx";
import { Input } from "../primitives/input.tsx";
import { LONG_LABEL, LONG_SLUG, LONG_TITLE } from "../stories/extremes.ts";
import { Board, Caption, PSEUDO } from "../stories/kit.tsx";

const meta = { title: "Overview/Properties", parameters: PSEUDO } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const field = (label: string, value: string) => (
	<Field label={label}>
		<Input defaultValue={value} />
	</Field>
);

/** 개요의 절: 페이지 머리 문서의 절(Section) · 설정 줄(SettingRow), 오버레이 문서의 이름과 값, 속성 묶음 순서. */
export const Overview: Story = {
	render: () => (
		<>
			<Board title="절" columns={2}>
				<div>
					<Caption>grid (설정 · 도구 페이지)</Caption>
					<Section layout="grid" title="사이트" description="사이트 이름과 주소는 공개 화면과 피드에 쓰입니다.">
						{field("사이트 이름", "몬티 블로그")}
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
				</div>
				<div>
					<Caption>flow · 긴 제목(줄 바꿈)</Caption>
					<Section title="사이트">{field("주소", "https://monti.blog")}</Section>
					<Section title={LONG_LABEL} last>
						{field("주소에 언어 표시", "항상")}
					</Section>
				</div>
			</Board>
			<Board title="설정 줄" columns={2}>
				<div style={{ display: "grid", gap: 24 }}>
					<Caption>rest</Caption>
					<SettingRow
						title="본문 템플릿"
						description="편집기의 / 메뉴에서 미리 만든 본문을 넣습니다."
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
					<Caption>disabled</Caption>
					<SettingRow
						title="코드 블록"
						description="개발 모드가 아니라 바꿀 수 없습니다."
						control={<Switch aria-label="코드 블록" disabled />}
					/>
				</div>
				<div style={{ display: "grid", gap: 24 }}>
					<Caption>hover · focus-visible</Caption>
					<div className="sb-hover">
						<SettingRow title="본문 템플릿" control={<Switch aria-label="본문 템플릿 hover" defaultChecked />} />
					</div>
					<div className="sb-focus">
						<SettingRow title="본문 템플릿" control={<Switch aria-label="본문 템플릿 focus" defaultChecked />} />
					</div>
					<Caption>긴 이름 · 끊김 없는 풀이</Caption>
					<SettingRow title={LONG_TITLE} description={LONG_SLUG} control={<Switch aria-label="긴 설정" />} />
				</div>
			</Board>
			<Board title="이름과 값 · 속성 묶음" columns={3}>
				<div>
					<Caption>default · 긴 값</Caption>
					<DescriptionList>
						<DescriptionItem label="종류">글 발행</DescriptionItem>
						<DescriptionItem label="보낸 곳" mono>
							{LONG_SLUG}
						</DescriptionItem>
						<DescriptionItem label={LONG_LABEL}>{LONG_TITLE}</DescriptionItem>
					</DescriptionList>
				</div>
				<div>
					<Caption>summary · 개수 줄</Caption>
					<DescriptionList variant="summary">
						<DescriptionItem label="글" note="초안 12 · 발행 130">
							148
						</DescriptionItem>
						<DescriptionItem label="미디어" note="파일 포함">
							24
						</DescriptionItem>
					</DescriptionList>
					<CountRow label="글" count={1} />
					<CountRow label="미디어 정보(파일 제외)" count={4} />
				</div>
				<div>
					<Caption>속성 묶음</Caption>
					<PropertyGroup title="발행">
						{field("주소", "/posts/first-spring")}
						{field("발행한 날", "2026. 11. 3")}
					</PropertyGroup>
				</div>
			</Board>
		</>
	),
};
