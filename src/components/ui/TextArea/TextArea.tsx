import { component$, type QwikIntrinsicElements, useId } from "@qwik.dev/core";

type TextAreaProps = QwikIntrinsicElements["textarea"] & {
	label?: string;
	error?: string;
};

export const TextArea = component$<TextAreaProps>(
	({ label, error, class: className, ...props }) => {
		// The label names its field (screen readers, clicking the label) even without an id.
		const fallbackId = useId();
		const id = props.id ?? fallbackId;
		return (
			<div class="flex flex-col gap-1">
				{label && (
					<label for={id} class="text-sm font-medium text-text">
						{label}
						{props.required && <span class="text-error ml-1">*</span>}
					</label>
				)}
				<textarea
					{...props}
					id={id}
					class={`px-3 py-2 border rounded-lg focus:outline-hidden focus:ring-2 focus:ring-focus-ring resize-y ${
						error ? "border-error" : "border-border-strong"
					} ${className || ""}`}
				/>
				{error && <span class="text-sm text-error">{error}</span>}
			</div>
		);
	},
);
