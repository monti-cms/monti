import type { ReactNode } from "react";
import { Button } from "../primitives/button.tsx";
import { Tab, TabList, TabPanel, Tabs } from "../primitives/tabs.tsx";
import { PageHeader } from "./shell.tsx";

export interface SettingsTabDef {
	value: string;
	label: string;
	content: ReactNode;
}

export interface SettingsPageProps {
	title: string;
	tabs: readonly SettingsTabDef[];
	value: string;
	onValueChange: (value: string) => void;
	/** 아직 적용하지 않은 바뀐 곳의 수. 0이면 되돌리기와 저장이 잠긴다. */
	changeCount: number;
	onRevert?: () => void;
	onSave?: () => void;
}

/** 설정 화면 틀: 제목줄(바뀐 곳 수, 모두 되돌리기, 저장하고 적용), 탭, 한 줄짜리 양식 칸. */
export function SettingsPage({ title, tabs, value, onValueChange, changeCount, onRevert, onSave }: SettingsPageProps) {
	const dirty = changeCount > 0;
	return (
		<div className="monti-settings-page">
			<PageHeader title={title}>
				{dirty ? <span className="monti-settings-changes">변경 사항 {changeCount}</span> : null}
				<Button variant="quiet" size="sm" disabled={!dirty} onClick={onRevert}>
					모두 되돌리기
				</Button>
				<Button variant="primary" size="md" disabled={!dirty} onClick={onSave}>
					저장하고 적용
				</Button>
			</PageHeader>
			<Tabs value={value} onValueChange={(next) => onValueChange(String(next))}>
				<TabList>
					{tabs.map((tab) => (
						<Tab key={tab.value} value={tab.value}>
							{tab.label}
						</Tab>
					))}
				</TabList>
				{tabs.map((tab) => (
					<TabPanel key={tab.value} value={tab.value}>
						<div className="monti-settings-form">{tab.content}</div>
					</TabPanel>
				))}
			</Tabs>
		</div>
	);
}

/** 설정 안의 묶음: 작은 제목과 칸들. */
export function SettingsGroup({ title, children }: { title: string; children: ReactNode }) {
	return (
		<section className="monti-settings-group">
			<h3 className="monti-settings-group-title">{title}</h3>
			{children}
		</section>
	);
}
