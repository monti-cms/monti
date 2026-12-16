import {
	Field,
	FloatingBar,
	FloatingBarButton,
	FloatingBarSeparator,
	Icon,
	Input,
	Popover,
	Switch,
} from "@monti-cms/ui";
import { AlignCenter, AlignLeft, AlignRight, ArrowLeftRight, Settings, Trash2 } from "lucide-react";
import { useMessages } from "../../../../shared/i18n/i18n.tsx";
import { useComposedField } from "./use-composed-field.ts";

export type ImageAlign = "left" | "center" | "right";

/** 대체 텍스트의 길이 한도. */
const ALT_MAX = 80;

export interface ImageBarProps {
	align: ImageAlign;
	alt: string;
	decorative: boolean;
	readOnly: boolean;
	onChange: (attrs: { align?: ImageAlign; decorative?: true | null }) => void;
	onAlt: (alt: string) => void;
	onReplace: () => void;
	onRemove: () => void;
}

/** 대체 텍스트 칸. 쓴 글자 수는 라벨 줄 끝에 선다. */
function AltField({ alt, readOnly, onAlt }: Pick<ImageBarProps, "alt" | "readOnly" | "onAlt">) {
	const m = useMessages().editor.image;
	const field = useComposedField(alt, onAlt);
	return (
		<Field label={m.alt} trail={<span className="tabular-nums">{`${field.value.length} / ${ALT_MAX}`}</span>}>
			<Input readOnly={readOnly} maxLength={ALT_MAX} {...field} />
		</Field>
	);
}

/** 대체 텍스트와 장식 이미지. 장식 이미지에는 읽어 줄 글이 없으므로 칸도 없다. */
function ImageSettings({ alt, decorative, readOnly, onChange, onAlt }: ImageBarProps) {
	const m = useMessages().editor.image;
	return (
		<FloatingBarButton
			label={m.settings}
			trigger={(button) => (
				<Popover trigger={button} title={m.settings} size="md">
					{decorative ? null : <AltField alt={alt} readOnly={readOnly} onAlt={onAlt} />}
					<div className={decorative ? "" : "border-line-soft border-t pt-3"}>
						<Switch
							layout="row"
							label={m.decorative}
							readOnly={readOnly}
							checked={decorative}
							onCheckedChange={(on) => onChange({ decorative: on ? true : null })}
						/>
					</div>
				</Popover>
			)}
		>
			<Icon icon={Settings} />
		</FloatingBarButton>
	);
}

/** 고른 이미지의 막대. 읽기 전용에는 대체 텍스트를 볼 수 있는 설정만 남는다. */
export function ImageBar(props: ImageBarProps) {
	const m = useMessages().editor.image;
	const { align, readOnly, onChange, onReplace, onRemove } = props;
	const aligns = [
		{ value: "left", label: m.alignLeft, icon: AlignLeft },
		{ value: "center", label: m.alignCenter, icon: AlignCenter },
		{ value: "right", label: m.alignRight, icon: AlignRight },
	] as const;
	if (readOnly) {
		return (
			<FloatingBar label={m.label}>
				<ImageSettings {...props} />
			</FloatingBar>
		);
	}
	return (
		<FloatingBar label={m.label}>
			{aligns.map(({ value, label, icon }) => (
				<FloatingBarButton
					key={value}
					label={label}
					pressed={align === value}
					onClick={() => onChange({ align: value })}
				>
					<Icon icon={icon} />
				</FloatingBarButton>
			))}
			<FloatingBarSeparator />
			<FloatingBarButton label={m.replace} onClick={onReplace}>
				<Icon icon={ArrowLeftRight} />
			</FloatingBarButton>
			<ImageSettings {...props} />
			<FloatingBarSeparator />
			<FloatingBarButton label={m.remove} tone="danger" onClick={onRemove}>
				<Icon icon={Trash2} />
			</FloatingBarButton>
		</FloatingBar>
	);
}
