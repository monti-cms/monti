import { Add, Checkmark, Settings } from "../icons.ts";
import { Box, ErrorBox, ErrorNote, Grid, Heading, Icon, Inline, Stack, Text } from "../primitives/index.ts";

export default { title: "Overview/Primitives" };

export function BasePrimitives() {
	return (
		<Stack gap={24}>
			<Heading as="h1" variant="page">
				기본 부품
			</Heading>
			<Grid columns={3} gap={16}>
				<Box padding={16} border="all" radius="md">
					<Stack gap={8}>
						<Text variant="label">배치</Text>
						<Inline gap={8}>
							<Box padding={8} background="muted">
								Box
							</Box>
							<Box padding={8} background="muted">
								Inline
							</Box>
						</Inline>
						<Stack gap={4}>
							<Box padding={8} background="muted">
								Stack
							</Box>
						</Stack>
					</Stack>
				</Box>
				<Box padding={16} border="all" radius="md">
					<Stack gap={8}>
						<Text variant="label">글자와 아이콘</Text>
						<Heading variant="title">제목</Heading>
						<Text variant="body" tone="muted">
							본문 설명
						</Text>
						<Inline gap={8}>
							<Icon icon={Settings} />
							<Icon icon={Add} tone="success" />
							<Icon icon={Checkmark} tone="success" />
						</Inline>
					</Stack>
				</Box>
				<Box padding={16} border="all" radius="md">
					<Stack gap={8}>
						<Text variant="label">오류</Text>
						<ErrorBox>요청을 처리하지 못했습니다.</ErrorBox>
						<ErrorNote title="불러오지 못했습니다.">잠시 후 다시 시도해 주세요.</ErrorNote>
					</Stack>
				</Box>
			</Grid>
		</Stack>
	);
}
