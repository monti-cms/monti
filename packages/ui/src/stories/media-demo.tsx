// 이미지 · 파일 블록 스토리의 움직이는 예시. 부품 코드는 이 파일을 가져오지 않는다.

import {
	AlignCenter,
	AlignLeft,
	AlignRight,
	ArrowLeftRight,
	ImageOff,
	LoaderCircle,
	type LucideIcon,
	Settings,
	Trash2,
	X,
} from "lucide-react";
import { useState } from "react";
import { Button, Field, Icon, Input, Popover, Switch } from "../foundation.ts";
import { BlockBarPlace, BlockBox, type BlockCorner, ResizeCorner } from "../patterns/block-box.tsx";
import { FileBlockCard } from "../patterns/editor-blocks.tsx";
import { FloatingBar, FloatingBarButton, FloatingBarSeparator } from "../patterns/floating-bar.tsx";
import { UploadingImage } from "../patterns/uploading-image.tsx";
import { DemoImage, Paper, PHOTO, PROSE } from "./editor-demo.tsx";

type Align = "left" | "center" | "right";

const ALIGNS: { value: Align; label: string; icon: LucideIcon }[] = [
	{ value: "left", label: "왼쪽 정렬", icon: AlignLeft },
	{ value: "center", label: "가운데 정렬", icon: AlignCenter },
	{ value: "right", label: "오른쪽 정렬", icon: AlignRight },
];
const JUSTIFY = { left: "justify-start", center: "justify-center", right: "justify-end" };
const CAPTION = { left: "text-start", center: "text-center", right: "text-end" };
/** 정렬마다 움직일 수 있는 모서리. */
const CORNERS: Record<Align, BlockCorner[]> = {
	left: ["ne", "se"],
	center: ["nw", "ne", "sw", "se"],
	right: ["nw", "sw"],
};

const ALT_MAX = 80;
const MIN_WIDTH = 96;
/** 막대와 양옆 여백이 들어가는 이미지 너비. 이보다 좁으면 막대가 이미지 위로 나간다. */
const BAR_ROOM = 260;
/** 예시 그림의 높이 ÷ 너비. */
const RATIO = 300 / 640;

interface ImageWords {
	alt: string;
	decorative: boolean;
}

interface ImageSettingsProps {
	of: ImageWords;
	onChange?: (next: ImageWords) => void;
	readOnly?: boolean;
}

/** 이미지 설정: 대체 텍스트와 장식 이미지. 장식 이미지에는 읽어 줄 글이 없으므로 칸도 없다. */
function ImageSettings({ of: { alt, decorative }, onChange, readOnly = false }: ImageSettingsProps) {
	return (
		<FloatingBarButton
			label="이미지 설정"
			trigger={(button) => (
				<Popover trigger={button} title="이미지 설정" size="md">
					{decorative ? null : (
						<Field label="대체 텍스트" trail={<span className="tabular-nums">{`${alt.length} / ${ALT_MAX}`}</span>}>
							<Input
								readOnly={readOnly}
								maxLength={ALT_MAX}
								value={alt}
								onChange={(event) => onChange?.({ alt: event.target.value, decorative })}
							/>
						</Field>
					)}
					<div className={decorative ? "" : "border-line-soft border-t pt-3"}>
						<Switch
							layout="row"
							label="장식 이미지"
							readOnly={readOnly}
							checked={decorative}
							onCheckedChange={(on) => onChange?.({ alt, decorative: on })}
						/>
					</div>
				</Popover>
			)}
		>
			<Icon icon={Settings} />
		</FloatingBarButton>
	);
}

function ImageBar({
	align,
	onAlign,
	...settings
}: { align: Align; onAlign: (next: Align) => void } & ImageSettingsProps) {
	return (
		<FloatingBar label="이미지">
			{ALIGNS.map(({ value, label, icon }) => (
				<FloatingBarButton key={value} label={label} pressed={align === value} onClick={() => onAlign(value)}>
					<Icon icon={icon} />
				</FloatingBarButton>
			))}
			<FloatingBarSeparator />
			<FloatingBarButton label="이미지 바꾸기">
				<Icon icon={ArrowLeftRight} />
			</FloatingBarButton>
			<ImageSettings {...settings} />
			<FloatingBarSeparator />
			<FloatingBarButton label="이미지 지우기" tone="danger">
				<Icon icon={Trash2} />
			</FloatingBarButton>
		</FloatingBar>
	);
}

function FileBar({ name, onName }: { name: string; onName: (next: string) => void }) {
	return (
		<FloatingBar label="파일">
			<FloatingBarButton label="파일 바꾸기">
				<Icon icon={ArrowLeftRight} />
			</FloatingBarButton>
			<FloatingBarButton
				label="파일 설정"
				trigger={(button) => (
					<Popover trigger={button} title="파일 설정" size="md">
						<Field label="표시 이름">
							<Input value={name} onChange={(event) => onName(event.target.value)} />
						</Field>
					</Popover>
				)}
			>
				<Icon icon={Settings} />
			</FloatingBarButton>
			<FloatingBarSeparator />
			<FloatingBarButton label="파일 지우기" tone="danger">
				<Icon icon={Trash2} />
			</FloatingBarButton>
		</FloatingBar>
	);
}

interface BoxState {
	pointable: boolean;
	selected: boolean;
	onPointerDown: () => void;
}

/** 정렬과 크기를 바꿀 수 있는 이미지. 너비는 글 칸을 채우면 비워 둔다. */
function ImageFigure({ box }: { box: BoxState }) {
	const [row, setRow] = useState<HTMLElement | null>(null);
	const [align, setAlign] = useState<Align>("center");
	const [width, setWidth] = useState<number>();
	const [resizing, setResizing] = useState(false);
	const [words, setWords] = useState<ImageWords>({ alt: "해 뜨는 강가", decorative: false });
	const column = row?.clientWidth ?? 0;
	const shown = Math.min(width ?? column, column);
	const size = `${shown} × ${Math.round(shown * RATIO)}`;
	return (
		<figure className="m-0">
			<div ref={setRow} className={`flex ${JUSTIFY[align]}`}>
				<BlockBox
					data-testid="image"
					width={width === undefined ? undefined : `${width}px`}
					measure={resizing ? size : undefined}
					{...box}
				>
					<DemoImage label="해 뜨는 강가" />
					{box.selected ? (
						<>
							{resizing ? null : (
								<BlockBarPlace placement={shown < BAR_ROOM ? "above" : "inset-top-right"} align={align}>
									<ImageBar align={align} onAlign={setAlign} of={words} onChange={setWords} />
								</BlockBarPlace>
							)}
							{CORNERS[align].map((corner) => (
								<ResizeCorner
									key={corner}
									corner={corner}
									centered={align === "center"}
									label={corner === "sw" ? "왼쪽에서 크기 조절" : "오른쪽에서 크기 조절"}
									value={shown}
									min={MIN_WIDTH}
									max={column}
									valueText={size}
									onChange={(next, done) => {
										setWidth(next >= column ? undefined : next);
										setResizing(!done);
									}}
								/>
							))}
						</>
					) : null}
				</BlockBox>
			</div>
			<figcaption className="mt-2">
				<input
					aria-label="이미지 설명"
					placeholder="설명 쓰기"
					defaultValue="둑길 북쪽 끝, 오전 일곱 시"
					className={`w-full border-0 bg-transparent p-0 text-ink-soft text-type-menu outline-none placeholder:text-ink-soft ${CAPTION[align]}`}
				/>
			</figcaption>
		</figure>
	);
}

export function MediaDemo() {
	const [selected, setSelected] = useState<string | null>("image");
	const [name, setName] = useState("둑길 지도.pdf");
	const box = (id: string): BoxState => ({
		pointable: true,
		selected: selected === id,
		onPointerDown: () => setSelected(id),
	});
	return (
		<Paper label="이미지를 누르고 모서리를 끌면 크기가 바뀌어요">
			<div className="flex flex-col gap-4">
				<p className={PROSE}>둑길에서 내려다본 강이다. 이른 봄이라 물이 아직 얕다.</p>
				<ImageFigure box={box("image")} />
				<p className={PROSE}>
					지도와 준비물은 아래 파일에 모아 두었다. 비가 오면 둑길 대신 시장 쪽으로 돌아가니, 나서기 전에 지도를 한 번 더
					보고 우산과 따뜻한 물도 챙긴다. 모이는 곳은 역 앞 빵집이고 늦으면 정류장에서 기다린다.
				</p>
				<BlockBox corner="control" data-testid="file" {...box("file")}>
					<FileBlockCard name={name} meta="PDF · 2.3 MB" />
					{selected === "file" ? (
						<BlockBarPlace placement="above">
							<FileBar name={name} onName={setName} />
						</BlockBarPlace>
					) : null}
				</BlockBox>
				<BlockBox corner="control" data-testid="long-file" {...box("long-file")}>
					<FileBlockCard
						name="2026년 봄 둑길 걷기 모임 준비물과 일정 안내(비가 올 때 바뀌는 길과 돌아오는 버스 시간 포함) 최종 확인본.docx"
						meta="DOCX · 128.4 MB"
					/>
				</BlockBox>
			</div>
		</Paper>
	);
}

const SPINNER = <LoaderCircle className="size-4 motion-safe:animate-spin" strokeWidth={1.75} aria-hidden="true" />;

/** 올리는 중 · 올리지 못함 · 찾을 수 없음. `다시 시도`를 누르면 올리는 중으로 돌아간다. */
export function MediaStates() {
	const [failed, setFailed] = useState(true);
	return (
		<Paper label="올리는 중 · 올리지 못함 · 찾을 수 없음">
			<div className="flex flex-col gap-4">
				<UploadingImage
					src={PHOTO}
					progress={62}
					action={
						<Button size="sm" iconOnly aria-label="올리기 취소">
							<Icon icon={X} size="sm" />
						</Button>
					}
				/>
				<div className="flex gap-4">
					<BlockBox width="50%">
						<UploadingImage progress={18} label="이미지 올리는 중" />
					</BlockBox>
				</div>
				<FileBlockCard name="모임 사진 모음.zip" meta="올리는 중 62%" icon={SPINNER} />
				{failed ? (
					<FileBlockCard
						name="둑길 소리.wav"
						meta="올리지 못했어요"
						tone="danger"
						action={
							<Button size="sm" onClick={() => setFailed(false)}>
								다시 시도
							</Button>
						}
					/>
				) : (
					<FileBlockCard name="둑길 소리.wav" meta="올리는 중 0%" icon={SPINNER} />
				)}
				<FileBlockCard
					name="둑길 저녁.jpg"
					meta="이미지를 찾을 수 없어요"
					tone="danger"
					icon={<Icon icon={ImageOff} />}
				/>
				<FileBlockCard name="준비물 목록.xlsx" meta="파일을 찾을 수 없어요" tone="danger" />
			</div>
		</Paper>
	);
}

/** 읽기 전용에서는 바꾸는 것만 없어지고, 적어 둔 대체 텍스트는 그대로 볼 수 있다. */
export function ReadOnlyImage() {
	return (
		<Paper label="읽기 전용">
			<BlockBox selected>
				<DemoImage label="해 질 녘 강가" />
				<BlockBarPlace>
					<FloatingBar label="읽기 전용 이미지">
						<ImageSettings readOnly of={{ alt: "해 질 녘 강가", decorative: false }} />
					</FloatingBar>
				</BlockBarPlace>
			</BlockBox>
		</Paper>
	);
}
