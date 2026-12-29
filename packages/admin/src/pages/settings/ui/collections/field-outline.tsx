import {
	Button,
	FieldBranch,
	FieldBranches,
	FieldBranchToggle,
	FieldList,
	FieldListItem,
	FieldRow,
	Icon,
	Menu,
	MenuItem,
	MenuSeparator,
	RowGrip,
} from "@monti-cms/ui";
import { ArrowDown, ArrowUp, Ellipsis, Plus, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { useMessages } from "../../../../shared/i18n/i18n.tsx";
import { representativeTextFieldKey } from "../../../../shared/lib/entry-title.ts";
import { SortableArea, useSortableItem } from "../../../../shared/ui/sortable.tsx";
import { type Collections, type FieldPlace, fieldAt, fieldsAt, pathIn, splitPlace } from "../../model/schema-edit.ts";
import { type DescribedField, describeCollectionFields } from "../../model/settings-model.ts";

// 왼쪽 필드 목록. 조건부 필드는 접혀 있다가 펼치면 분기와 하위 필드가 그 아래에 선다.

/** 줄에서 하는 일. 저장 중에는 메뉴 항목이 꺼지고, 손잡이는 남아 초점을 잃지 않는다. */
export interface FieldActions {
	pending: boolean;
	onMove: (path: string, delta: number) => void;
	onRemove: (path: string) => void;
}

/** 필드의 `…` 메뉴. 목록의 줄과 패널 머리가 같은 것을 쓴다. */
export function FieldMenu({
	collections,
	place,
	actions: { pending, onMove, onRemove },
}: {
	collections: Collections;
	place: FieldPlace;
	actions: FieldActions;
}) {
	const m = useMessages().settings.collections;
	const { group, key } = splitPlace(place);
	const siblings = Object.keys(fieldsAt(collections, group) ?? {});
	const index = siblings.indexOf(key);
	return (
		<Menu
			align="end"
			trigger={
				<Button variant="quiet" size="xs" iconOnly aria-label={m.more(fieldAt(collections, place)?.label || key)}>
					<Icon icon={Ellipsis} size="sm" />
				</Button>
			}
		>
			<MenuItem disabled={pending || index <= 0} onClick={() => onMove(place.path, -1)}>
				<Icon icon={ArrowUp} />
				{m.up}
			</MenuItem>
			<MenuItem disabled={pending || index >= siblings.length - 1} onClick={() => onMove(place.path, 1)}>
				<Icon icon={ArrowDown} />
				{m.down}
			</MenuItem>
			<MenuSeparator />
			<MenuItem danger disabled={pending} onClick={() => onRemove(place.path)}>
				<Icon icon={Trash2} />
				{m.remove}
			</MenuItem>
		</Menu>
	);
}

interface OutlineContext {
	collections: Collections;
	collection: string;
	/** 오른쪽 패널에 열린 필드. */
	openPath?: string;
	/** 열린 필드나 새 필드가 들어 있는 최상위 필드. 접혀 있으면 이 줄을 고른 것으로 칠한다. */
	openField?: string;
	isExpanded: (field: string) => boolean;
	onToggle: (field: string) => void;
	onOpen: (path: string) => void;
	onCreate: (branch?: string) => void;
	/** 없으면 읽기 전용이다. */
	actions?: FieldActions;
}

function OutlineItem({
	field,
	branch,
	index,
	outline,
	isTitle = false,
	alignToggle = false,
	children,
}: {
	field: DescribedField;
	branch?: string;
	index: number;
	outline: OutlineContext;
	/** 목록과 편집기가 글 제목으로 쓰는 필드. */
	isTitle?: boolean;
	/** 같은 목록에 펼칠 수 있는 줄이 있어 화살표 자리를 맞추는지. */
	alignToggle?: boolean;
	children?: ReactNode;
}) {
	const m = useMessages().settings.collections;
	const { collections, collection, actions, openPath, openField, isExpanded, onOpen, onToggle } = outline;
	const path = pathIn(branch, field.key);
	const move = actions?.onMove ?? (() => undefined);
	const { item, grip } = useSortableItem({ id: path, group: branch ?? "", index }, move);
	const count = field.branches?.length;
	const expanded = count !== undefined && isExpanded(field.key);
	const isCurrent = openPath === path;
	const name = field.label || field.key;
	return (
		<FieldListItem {...item}>
			<FieldRow
				name={name}
				fieldKey={name === field.key ? undefined : field.key}
				type={m.types[field.type]}
				required={field.required ? m.required : undefined}
				label={[name, m.types[field.type], ...(field.required ? [m.required] : [])].join(", ")}
				current={isCurrent}
				selected={isCurrent || (branch === undefined && !expanded && openField === field.key)}
				onOpen={() => onOpen(path)}
				grip={actions && <RowGrip label={m.reorder(name)} onClick={() => onOpen(path)} {...grip} />}
				badge={isTitle ? { label: m.titleField, hint: m.titleFieldNote } : undefined}
				note={count === undefined ? undefined : `${m.branches} ${count}`}
				alignToggle={alignToggle}
				toggle={
					count === undefined ? undefined : (
						<FieldBranchToggle
							expanded={expanded}
							label={m.toggleBranches(name, count, expanded)}
							onClick={() => onToggle(field.key)}
						/>
					)
				}
				menu={actions && <FieldMenu collections={collections} place={{ collection, path }} actions={actions} />}
			/>
			{expanded ? children : null}
		</FieldListItem>
	);
}

function Branches({ field, outline }: { field: DescribedField; outline: OutlineContext }) {
	const m = useMessages().settings.collections;
	return (
		<FieldBranches>
			{field.branches?.map(({ name, fields }) => {
				const branch = pathIn(field.key, name);
				return (
					<FieldBranch
						key={name}
						name={name}
						before={m.when.before}
						after={m.when.after}
						action={
							outline.actions ? (
								<Button
									variant="quiet"
									size="xs"
									aria-label={m.addFieldIn(name)}
									onClick={() => outline.onCreate(branch)}
								>
									<Icon icon={Plus} size="sm" />
									{m.addSubfield}
								</Button>
							) : fields.length === 0 ? (
								<span className="text-ink-soft text-type-caption">{m.emptyBranch}</span>
							) : null
						}
					>
						{fields.map((sub, index) => (
							<OutlineItem key={sub.key} field={sub} branch={branch} index={index} outline={outline} />
						))}
					</FieldBranch>
				);
			})}
		</FieldBranches>
	);
}

/** 컬렉션 하나의 필드 목록. */
export function FieldOutline(outline: OutlineContext) {
	const m = useMessages().settings.collections;
	const { collections, collection, actions, onCreate } = outline;
	const saved = collections[collection]?.fields;
	const fields = describeCollectionFields(saved ?? {});
	const hasBranches = fields.some(({ branches }) => branches !== undefined);
	const titleKey = representativeTextFieldKey(saved);
	const nameOf = (path: string) => fieldAt(collections, { collection, path })?.label || path;
	return (
		<div className="flex flex-col items-start">
			<div className="w-full">
				{fields.length === 0 ? (
					<p className="m-0 px-3 py-2 text-ink-soft text-type-control">{m.emptyFields}</p>
				) : (
					<SortableArea messages={m.drag} nameOf={nameOf} onMove={actions?.onMove ?? (() => undefined)}>
						<FieldList>
							{fields.map((field, index) => (
								<OutlineItem
									key={field.key}
									field={field}
									index={index}
									outline={outline}
									isTitle={field.key === titleKey}
									alignToggle={hasBranches}
								>
									<Branches field={field} outline={outline} />
								</OutlineItem>
							))}
						</FieldList>
					</SortableArea>
				)}
			</div>
			{actions ? (
				<div className="flex pt-2">
					<Button variant="quiet" onClick={() => onCreate()}>
						<Icon icon={Plus} size="sm" />
						{m.addField}
					</Button>
				</div>
			) : null}
		</div>
	);
}
