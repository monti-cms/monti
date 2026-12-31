import { FloatingCard } from "@monti-cms/ui";
import { useSiteBlocks } from "../../../shared/lib/site-blocks.ts";
import { markView } from "./custom-mark.ts";
import { CustomMarkForm, type CustomMarkFormProps } from "./custom-mark-form.tsx";

/** 맞춤 마크의 속성을 고치는 카드. 서식 막대와 커서 카드가 그 자리에서 이 카드로 바뀐다. 제목은 보이지 않고 이름만 둔다. */
export function MarkEditCard(props: CustomMarkFormProps) {
	const { editorMarks } = useSiteBlocks();
	const { label, size } = markView(editorMarks, props.definition);
	const form = <CustomMarkForm {...props} />;
	return <FloatingCard label={label}>{size === "md" ? <div className="w-64 p-2">{form}</div> : form}</FloatingCard>;
}
