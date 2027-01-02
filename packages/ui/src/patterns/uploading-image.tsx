import { Image } from "lucide-react";
import type { ReactNode } from "react";
import { Icon } from "../foundation.ts";
import { useUiMessages } from "../lib/i18n.tsx";

export interface UploadingImageProps {
	/** 붙여 넣거나 끌어 놓은 그림의 주소(`blob:`). 없으면 같은 자리에 빈 면이 선다. */
	src?: string;
	/** 올린 만큼(0–100). */
	progress: number;
	/** 하는 일. 올린 만큼이 뒤에 붙는다. */
	label?: string;
	/** 오른쪽 위에 서는 작은 버튼 하나(`올리기 취소`). `Button size="sm"`. */
	action?: ReactNode;
}

/**
 * 올리는 중인 본문 이미지. 흐린 미리보기 아래에 올린 만큼을 보인다. 미리보기가 원본 비율로 자리를 잡으므로, 다 올라가 진짜 이미지로
 * 바뀔 때 아래 글이 움직이지 않는다. 너비는 이미지와 똑같이 `BlockBox width`로 준다.
 */
export function UploadingImage(inputProps: UploadingImageProps) {
	const uiText = useUiMessages();
	const { src, progress, label = uiText.uploading, action } = inputProps;

	const done = Math.round(Math.min(100, Math.max(0, progress)));
	return (
		<div
			data-slot="uploading-image"
			data-monti-surface="block"
			className="relative w-full overflow-hidden rounded-block bg-fill font-sans"
		>
			{src ? (
				<img src={src} alt="" className="block h-auto w-full opacity-40" />
			) : (
				<div className="flex h-60 items-center justify-center">
					<Icon icon={Image} size="lg" soft />
				</div>
			)}
			{action ? <div className="absolute end-2 top-2 rounded-control bg-block">{action}</div> : null}
			<div className="absolute inset-x-4 bottom-4 flex flex-col items-start gap-2">
				<span
					data-monti-inverse=""
					aria-hidden="true"
					className="inline-flex h-6 items-center rounded-control px-2 text-type-label tabular-nums"
				>
					{label} {done}%
				</span>
				<div
					role="progressbar"
					aria-label={label}
					aria-valuenow={done}
					aria-valuemin={0}
					aria-valuemax={100}
					className="h-1 w-full overflow-hidden rounded-full bg-block"
				>
					<div
						className="h-full rounded-full bg-primary transition-[width] duration-150 ease-out motion-reduce:transition-none"
						style={{ width: `${done}%` }}
					/>
				</div>
			</div>
		</div>
	);
}
