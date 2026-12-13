import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { Input as InputPrimitive } from "@base-ui/react/input";
import type { ComponentProps } from "react";
import { cn, fieldGroupFocus } from "../../lib/utils.ts";
import { buttonVariants } from "./button.tsx";
import { type FieldSize, inputVariants } from "./input.tsx";

// shadcn/ui(base-nova) input-group(InputGroup · InputGroupAddon · InputGroupButton · InputGroupInput).
// 바깥 묶음이 채운 면과 초점 고리를 맡는다. 안의 칸과 버튼은 고리를 따로 그리지 않아 고리가 겹치지 않는다.

export function InputGroup({ className, size = "md", ...props }: ComponentProps<"div"> & { size?: FieldSize }) {
	return (
		<div
			data-slot="input-group"
			data-size={size}
			className={cn(
				"group/input-group relative flex h-8 w-full min-w-0 items-center rounded-lg border border-transparent bg-fill outline-none transition-colors hover:not-has-focus-visible:bg-fill-hover data-[size=lg]:h-10 data-[size=sm]:h-7 data-[size=lg]:rounded-xl data-[size=sm]:rounded-md",
				fieldGroupFocus,
				"has-disabled:pointer-events-none has-[[data-slot][aria-invalid=true]]:bg-danger-soft has-disabled:opacity-40 has-[[data-slot][aria-invalid=true]]:ring-[length:var(--monti-stroke-control)] has-[[data-slot][aria-invalid=true]]:ring-danger has-[[data-slot][aria-invalid=true]]:ring-inset has-[>[data-align=inline-end]]:[&>input]:pr-1.5",
				className,
			)}
			{...props}
		/>
	);
}

export function InputGroupAddon({ className, ...props }: ComponentProps<"div">) {
	return (
		<div
			data-slot="input-group-addon"
			data-align="inline-end"
			className={cn(
				"order-last flex h-auto cursor-text select-none items-center justify-center gap-2 py-1.5 pr-2 text-label text-type-control has-[>button]:mr-[-0.3rem] [&>svg:not([class*='size-'])]:size-4",
				className,
			)}
			onPointerDown={(event) => {
				if ((event.target as HTMLElement).closest("button")) return;
				event.currentTarget.parentElement?.querySelector("input")?.focus();
			}}
			{...props}
		/>
	);
}

/** 칸 안의 작은 아이콘 버튼. 초점 고리는 바깥 묶음이 그리고, 버튼은 바탕만 바꿔 알린다. */
export function InputGroupButton({
	className,
	type = "button",
	...props
}: Omit<ComponentProps<typeof ButtonPrimitive>, "className"> & { className?: string }) {
	return (
		<ButtonPrimitive
			data-slot="input-group-button"
			type={type}
			className={cn(
				buttonVariants({ variant: "quiet", size: "xs", iconOnly: true }),
				"focus-visible:bg-hover focus-visible:text-ink focus-visible:not-data-disabled:outline-none focus-visible:not-data-disabled:ring-0 active:bg-primary-soft disabled:not-aria-busy:opacity-100 aria-pressed:text-ink",
				className,
			)}
			{...props}
		/>
	);
}

export function InputGroupInput({
	size = "md",
	...props
}: Omit<ComponentProps<typeof InputPrimitive>, "className" | "size"> & { size?: FieldSize }) {
	return (
		<InputPrimitive
			data-slot="input-group-control"
			className={cn(
				inputVariants({ size }),
				"h-full flex-1 rounded-none border-0 bg-transparent hover:not-focus-visible:bg-transparent focus-visible:border-transparent focus-visible:bg-transparent focus-visible:ring-0 disabled:opacity-100 aria-invalid:border-0 aria-invalid:bg-transparent aria-invalid:ring-0",
			)}
			{...props}
		/>
	);
}
