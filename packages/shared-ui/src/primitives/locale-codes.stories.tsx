import type { Meta, StoryObj } from "@storybook/react-vite";
import { Grid } from "./layout.tsx";
import { LocaleCodes, type LocaleCodesProps } from "./locale-codes.tsx";

const ONE: LocaleCodesProps = { codes: [{ code: "ko" }], names: "한국어" };
const TWO: LocaleCodesProps = { codes: [{ code: "ko" }, { code: "en", changed: true }], names: "한국어, 영어(바뀜)" };
const FOUR: LocaleCodesProps = {
	codes: [{ code: "ko" }, { code: "en" }, { code: "ja", changed: true }, { code: "fr" }],
	names: "한국어, 영어, 일본어(바뀜), 프랑스어",
};

/** 칸 너비만큼 적는다: 60px "KO +1", 넓히면 "KO · EN". */
function Widths() {
	return (
		<Grid columns={3} gap={16}>
			{[60, 100, 200].map((width) =>
				[ONE, TWO, FOUR].map((props) => (
					// design-allow: 칸 너비를 보이는 이야기
					<div key={`${width}-${props.names}`} style={{ width }}>
						<LocaleCodes {...props} />
					</div>
				)),
			)}
		</Grid>
	);
}

const meta = { title: "Status/LocaleCodes", component: LocaleCodes, args: TWO } satisfies Meta<typeof LocaleCodes>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const ColumnWidths: Story = { render: () => <Widths /> };
