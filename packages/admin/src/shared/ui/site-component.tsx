import type { RenderComponents } from "@monti-cms/render";
import { Component, type ComponentType, createContext, memo, type ReactNode, Suspense, useContext } from "react";

// 사이트가 준 컴포넌트를 관리자 화면에서 부르는 길. 오류를 던지거나 비동기인 컴포넌트가 화면 전체를 무너뜨리지 않게 한다.

type SiteComponent = ComponentType<Record<string, unknown>>;

interface BoundaryProps {
	/** 바뀌면 다시 그려 보는 것: 컴포넌트와 속성. */
	site: unknown;
	attrs: unknown;
	failed: ReactNode;
	children: ReactNode;
}

interface BoundaryState {
	hasFailed: boolean;
	site: unknown;
	attrs: unknown;
}

class SiteBoundary extends Component<BoundaryProps, BoundaryState> {
	state: BoundaryState = { hasFailed: false, site: this.props.site, attrs: this.props.attrs };

	static getDerivedStateFromError(): Partial<BoundaryState> {
		return { hasFailed: true };
	}

	static getDerivedStateFromProps({ site, attrs }: BoundaryProps, was: BoundaryState): BoundaryState | null {
		return site === was.site && attrs === was.attrs ? null : { hasFailed: false, site, attrs };
	}

	render() {
		return this.state.hasFailed ? this.props.failed : this.props.children;
	}
}

/** 가장 가까운 틀이 그리지 못했을 때 대신 그리는 것. */
const FailedContext = createContext<ReactNode>(null);

/** 사이트 컴포넌트를 감싸는 틀. 그리지 못하면 `failed`를, 늦게 불러오는 동안은 `pending`을 대신 그린다. */
export function SiteFrame({ pending, ...boundary }: BoundaryProps & { pending: ReactNode }) {
	return (
		<SiteBoundary {...boundary}>
			<FailedContext value={boundary.failed}>
				<Suspense fallback={pending}>{boundary.children}</Suspense>
			</FailedContext>
		</SiteBoundary>
	);
}

type Render = (props: Record<string, unknown>) => ReactNode | Promise<ReactNode>;

/** React가 `memo` · `forwardRef` · `lazy`로 감싼 컴포넌트를 담는 모양. */
type Wrapped =
	| { $$typeof: symbol; type: SiteComponent; compare: Parameters<typeof memo<SiteComponent>>[1] | null }
	| { $$typeof: symbol; render: (props: Record<string, unknown>, ref: null) => ReturnType<Render> }
	| { $$typeof: symbol; _init: (payload: unknown) => SiteComponent; _payload: unknown };

/** `render`가 돌려준 것이 Promise면 틀의 `failed`를 대신 그리는 컴포넌트. */
function drawSync(render: Render): SiteComponent {
	return function SyncOnly(props) {
		const failed = useContext(FailedContext);
		const drawn = render(props);
		if (!(drawn instanceof Promise)) return drawn;
		drawn.catch(() => {});
		return failed;
	};
}

function toSync(site: SiteComponent): SiteComponent {
	if (typeof site === "function") return site.prototype?.isReactComponent ? site : drawSync(site as Render);
	const wrapped = site as unknown as Wrapped;
	if ("render" in wrapped) return drawSync((props) => wrapped.render(props, null));
	if ("_init" in wrapped) {
		return function Loaded(props) {
			// 아직 불러오는 중이면 React에서처럼 Promise를 던져 틀이 `pending`을 그리게 한다.
			const Site = syncOnly(wrapped._init(wrapped._payload));
			return <Site {...props} />;
		};
	}
	if (!("compare" in wrapped)) return site;
	const inner = syncOnly(wrapped.type);
	return inner === wrapped.type ? site : (memo(inner, wrapped.compare ?? undefined) as unknown as SiteComponent);
}

const checked = new WeakMap<object, SiteComponent>();

/**
 * Promise를 돌려주는 컴포넌트 자리에 틀(`SiteFrame`)의 `failed`를 그린다. 브라우저의 React는 그런 컴포넌트를 끝없이 다시 부르고 콘솔에
 * 오류를 쌓으므로, `memo` · `forwardRef` · `lazy`로 감싼 것까지 풀어 Promise를 React에 넘기지 않는다. 같은 컴포넌트에는 늘 같은 것을
 * 돌려줘 다시 그릴 때 새로 서지 않는다.
 */
function syncOnly(site: SiteComponent): SiteComponent {
	if (typeof site !== "function" && typeof site !== "object") return site;
	const known = checked.get(site);
	if (known) return known;
	const made = toSync(site);
	checked.set(site, made);
	return made;
}

/** 틀(`SiteFrame`) 안에서 그릴 수 있게 한 사이트의 컴포넌트 하나. */
export const siteComponent = (site: unknown): SiteComponent | null => (site ? syncOnly(site as SiteComponent) : null);

/** 사이트가 `type`에 준 컴포넌트. 프로토타입에서 온 이름은 없는 것으로 본다. */
export function siteComponentOf(
	components: Readonly<Record<string, unknown>> | undefined,
	type: string,
): SiteComponent | null {
	return components && Object.hasOwn(components, type) ? siteComponent(components[type]) : null;
}

const guarded = new WeakMap<object, SiteComponent>();

function guard(site: SiteComponent): SiteComponent {
	const known = guarded.get(site);
	if (known) return known;
	const Site = syncOnly(site);
	const Guarded: SiteComponent = (props) => {
		const plain = props.children as ReactNode;
		return (
			<SiteFrame site={site} attrs={props.attrs} failed={plain} pending={plain}>
				<Site {...props} />
			</SiteFrame>
		);
	};
	guarded.set(site, Guarded);
	return Guarded;
}

/** 읽기 본문이 물려받을 컴포넌트들. 하나가 그리지 못하면 그 자리에 안의 글만 남는다. */
export const guardedComponents = (components: RenderComponents = {}): RenderComponents =>
	Object.fromEntries(
		Object.entries(components).flatMap(([type, site]) => (site ? [[type, guard(site as SiteComponent)]] : [])),
	) as RenderComponents;
