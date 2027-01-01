import { useState } from "react";
import type { Collection } from "../../../../data/types.ts";
import { SchemaFields } from "../../../../entities/field/ui/schema-fields.tsx";
import { useMessages } from "../../../../shared/i18n/i18n.tsx";

/** 초안의 필드들을 글 편집 화면의 칸 그대로 채워 보는 폼. 적은 값은 이 안에만 있고 닫으면 사라진다. */
export function FormPreview({ fields }: { fields: Collection["fields"] }) {
	const m = useMessages().settings.collections;
	const [values, setValues] = useState<Record<string, unknown>>({});
	if (Object.keys(fields).length === 0) {
		return <p className="m-0 text-ink-soft text-type-control">{m.emptyFields}</p>;
	}
	return (
		<SchemaFields
			preview
			fields={fields}
			values={values}
			onChange={(key, value) => setValues((prev) => ({ ...prev, [key]: value }))}
		/>
	);
}
