import { component$ } from "@qwik.dev/core";

const SIZES = {
	sm: { px: 36, box: "w-9 h-9 text-sm" },
	md: { px: 44, box: "w-11 h-11 text-lg" },
} as const;

/** An author's round thumbnail, or their initial when they have none. */
export const Avatar = component$<{
	displayName: string;
	avatarUrl: string | null;
	size?: keyof typeof SIZES;
}>((props) => {
	const size = SIZES[props.size ?? "md"];
	return props.avatarUrl ? (
		<img
			src={props.avatarUrl}
			alt=""
			width={size.px}
			height={size.px}
			class={`${size.box} shrink-0 object-cover rounded-full`}
		/>
	) : (
		<span
			class={`${size.box} shrink-0 rounded-full bg-primary-dark flex items-center justify-center text-white font-semibold`}
		>
			{props.displayName.charAt(0).toUpperCase()}
		</span>
	);
});
