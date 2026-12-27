import { Button, EmptyState, PageShell } from "@monti-cms/ui";
import { Component, type ReactNode } from "react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";

// 플러그인 UI(배지 훅 · 상태 줄 팝업 · 사이드바 페이지)의 렌더 오류를 해당 영역 안에만 격리한다.

interface InnerProps {
	children: ReactNode;
	renderFallback: (reset: () => void) => ReactNode;
}

interface InnerState {
	hasError: boolean;
}

class ErrorBoundaryInner extends Component<InnerProps, InnerState> {
	state: InnerState = { hasError: false };

	static getDerivedStateFromError(): InnerState {
		return { hasError: true };
	}

	private readonly reset = () => {
		this.setState({ hasError: false });
	};

	render() {
		if (this.state.hasError) return this.props.renderFallback(this.reset);
		return this.props.children;
	}
}

export interface PluginErrorBoundaryProps {
	children: ReactNode;
	/** 지정하면 오류 시 기본 안내 대신 이 노드를 표시한다(배지 오류 격리용). */
	fallback?: ReactNode;
	/** 전체 페이지 영역이면 오류 안내를 `PageShell` 캔버스 안에 감싼다. */
	fullPage?: boolean;
	/** 오류 안내를 감쌀 틀. 제 창을 직접 그리는 팝업(`frame: "none"`)이 깨지면 안내를 담을 창이 없어, 호스트가 이것으로 창을 준다. */
	wrapError?: (content: ReactNode) => ReactNode;
	/** `다시 시도` 옆에 두는, 이 영역을 떠나는 단추. */
	exit?: ReactNode;
}

/** 플러그인 렌더 오류를 잡아 기본 오류 안내(`화면을 열지 못했어요` + `다시 시도`) 또는 지정한 `fallback`으로 격리한다. */
export function PluginErrorBoundary({ children, fallback, fullPage, wrapError, exit }: PluginErrorBoundaryProps) {
	const m = useMessages();
	return (
		<ErrorBoundaryInner
			renderFallback={(reset) => {
				if (fallback !== undefined) return fallback;
				const content = (
					<div className="flex flex-1 items-center justify-center p-4">
						<EmptyState
							title={m.plugin.errorTitle}
							action={
								<>
									<Button variant="primary" onClick={reset}>
										{m.plugin.retry}
									</Button>
									{exit}
								</>
							}
						/>
					</div>
				);
				if (wrapError) return wrapError(content);
				return fullPage ? <PageShell flushBottom>{content}</PageShell> : content;
			}}
		>
			{children}
		</ErrorBoundaryInner>
	);
}
