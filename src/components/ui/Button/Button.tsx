import {
	component$,
	createContextId,
	type QwikIntrinsicElements,
	Slot,
	useContext,
} from "@qwik.dev/core";

type ButtonSize = "sm" | "md" | "lg" | "xl";

/**
 * The size of every button below a provider. The admin layout sets "sm", so admin pages never
 * pass `size` (one button look across the admin); public pages keep the default "md".
 */
export const BUTTON_SIZE = createContextId<ButtonSize>("ui.button-size");

type ButtonProps = QwikIntrinsicElements["button"] & {
	variant?: ButtonVariant;
	size?: ButtonSize;
	href?: string;
};

export type ButtonVariant = "primary" | "secondary" | "danger" | "accent";

const variantClasses: Record<ButtonVariant, string> = {
	primary: "bg-primary hover:bg-primary-dark text-white",
	secondary: "bg-gray-200 hover:bg-gray-300 text-gray-800",
	danger: "bg-danger hover:bg-danger-dark text-white",
	accent: "bg-accent hover:bg-accent-dark text-white",
};

const sizeClasses: Record<ButtonSize, string> = {
	sm: "px-3 py-1.5 text-sm",
	md: "px-6 py-2",
	lg: "px-8 py-3 text-lg",
	xl: "px-10 py-4 text-xl",
};

/** The classes of a button, for the few elements that must look like one (a dialog trigger). */
export function buttonClass(variant: ButtonVariant, size: ButtonSize): string {
	return `inline-flex items-center justify-center rounded-lg font-semibold transition-all disabled:opacity-50 disabled:cursor-not-allowed ${sizeClasses[size]} ${variantClasses[variant]}`;
}

export const Button = component$<ButtonProps>(
	({ variant = "primary", size, href, class: className, ...props }) => {
		const inherited = useContext(BUTTON_SIZE, "md");
		const classes = `${buttonClass(variant, size ?? inherited)} ${className || ""}`;

		if (href) {
			return (
				<a href={href} class={classes}>
					<Slot />
				</a>
			);
		}

		return (
			<button {...props} class={classes}>
				<Slot />
			</button>
		);
	},
);
