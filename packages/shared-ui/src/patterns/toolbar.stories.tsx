import type { Meta, StoryObj } from "@storybook/react-vite";
import { Grid, List } from "../icons.ts";
import { IconButton } from "../primitives/icon-button.tsx";
import { MenuCheckboxItem } from "../primitives/menu.tsx";
import { SearchBox } from "../primitives/search-box.tsx";
import { LONG_LABEL, LONG_TITLE } from "../stories/extremes.ts";
import { forced, Width } from "../stories/kit.tsx";
import { FilterButton, FilterChip } from "./filter.tsx";
import { Toolbar } from "./toolbar.tsx";

const meta = {
	title: "Page/Toolbar",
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

const menu = (
	<>
		<MenuCheckboxItem checked onCheckedChange={() => {}}>
			이미지
		</MenuCheckboxItem>
		<MenuCheckboxItem checked={false} onCheckedChange={() => {}}>
			문서
		</MenuCheckboxItem>
	</>
);
const views = (
	<>
		<IconButton label="격자로 보기" size="sm" pressed>
			<Grid />
		</IconButton>
		<IconButton label="목록으로 보기" size="sm">
			<List />
		</IconButton>
	</>
);

function Filters({ on = false, disabled = false }: { on?: boolean; disabled?: boolean }) {
	return (
		<>
			{on ? (
				<FilterChip label="종류" value="이미지" named menu={menu} onClear={() => {}} />
			) : (
				<FilterButton label="종류" menu={menu} disabled={disabled} />
			)}
			<FilterButton label="사용" menu={menu} disabled={disabled} />
			<FilterButton label="최근 수정순" sort="desc" disabled={disabled} onClick={() => {}} />
		</>
	);
}

export const Default: Story = {
	render: () => (
		<Toolbar label="미디어 거르기" end={views}>
			<Filters />
		</Toolbar>
	),
};
export const Head: Story = {
	render: () => (
		<Toolbar label="미디어 거르기" size="head" end={views}>
			<Filters />
		</Toolbar>
	),
};
/** 조건이 켜져도 이름의 x · y가 같다(위 꺼짐, 아래 켜짐). 칩에는 점이 없다. */
export const FilterOn: Story = {
	render: () => (
		<>
			<Toolbar label="꺼짐" size="head" end={views}>
				<Filters />
			</Toolbar>
			<Toolbar label="켜짐" size="head" end={views}>
				<Filters on />
			</Toolbar>
		</>
	),
};
export const Hover: Story = {
	parameters: forced("hover"),
	render: () => (
		<Toolbar label="거르기" size="head">
			<Filters on />
		</Toolbar>
	),
};
export const FocusVisible: Story = {
	parameters: forced("focusVisible"),
	render: () => (
		<Toolbar label="거르기" size="head">
			<Filters on />
		</Toolbar>
	),
};
export const Disabled: Story = {
	render: () => (
		<Toolbar label="거르기" size="head">
			<Filters disabled />
		</Toolbar>
	),
};
export const Empty: Story = { render: () => <Toolbar label="비어 있음" end={views} /> };
export const WithSearch: Story = {
	render: () => (
		<Toolbar label="글 찾기" end={views}>
			<SearchBox label="검색" placeholder="검색" value="" onValueChange={() => {}} />
		</Toolbar>
	),
};
/** 긴 이름은 줄을 바꾸고, 긴 값은 칩 안에서 잘린다. 조건이 많으면 다음 줄로 넘어간다. */
export const LongContent: Story = {
	render: () => (
		<Toolbar label="긴 조건" size="head" end={views}>
			<FilterButton label={LONG_LABEL} menu={menu} />
			<FilterChip label="태그" value={LONG_TITLE} named menu={menu} onClear={() => {}} />
		</Toolbar>
	),
};
export const ManyItems: Story = {
	render: () => (
		<Toolbar label="조건 여럿" size="head" end={views}>
			{Array.from({ length: 16 }, (_, index) => (
				<FilterButton key={`f-${index + 1}`} label={`조건 ${index + 1}`} menu={menu} />
			))}
		</Toolbar>
	),
};
export const Dark: Story = {
	globals: { theme: "dark" },
	render: () => (
		<Toolbar label="거르기" size="head" end={views}>
			<Filters on />
		</Toolbar>
	),
};
