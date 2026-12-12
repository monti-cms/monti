import { Toast as BaseToast } from "@base-ui/react/toast";
import { CircleAlert, X } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "./button.tsx";
import { Icon } from "./icon.tsx";

/** 토스트를 띄우는 함수. ToastProvider 안에서 쓴다. */
export const useToast = BaseToast.useToastManager;

function ToastList() {
	const { toasts } = BaseToast.useToastManager();
	return (
		<BaseToast.Viewport className="monti-toast-viewport" data-monti-level="2">
			{toasts.map((toast) => (
				<BaseToast.Root key={toast.id} toast={toast} className="monti-toast" data-type={toast.type}>
					{toast.type === "error" ? <Icon icon={CircleAlert} /> : null}
					<div className="monti-toast-text">
						<BaseToast.Title className="monti-toast-title" />
						<BaseToast.Description className="monti-toast-description" />
					</div>
					{toast.actionProps ? <BaseToast.Action render={<Button size="sm" variant="quiet" />} /> : null}
					<BaseToast.Close render={<Button size="xs" iconOnly variant="quiet" aria-label="닫기" />}>
						<Icon icon={X} size="sm" />
					</BaseToast.Close>
				</BaseToast.Root>
			))}
		</BaseToast.Viewport>
	);
}

/** 앱 맨 위에 한 번 둔다. 오른쪽 아래에 토스트가 쌓인다. */
export function ToastProvider({ children, timeout = 5000 }: { children: ReactNode; timeout?: number }) {
	return (
		<BaseToast.Provider timeout={timeout}>
			{children}
			<BaseToast.Portal>
				<ToastList />
			</BaseToast.Portal>
		</BaseToast.Provider>
	);
}
