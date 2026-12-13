import {
	$,
	component$,
	isBrowser,
	type QRL,
	Slot,
	useContext,
	useSignal,
	useTask$,
} from "@qwik.dev/core";
import {
	BUTTON_SIZE,
	Button,
	type ButtonVariant,
	buttonClass,
} from "~/components/ui/Button/Button";
import { Modal } from "~/components/ui/Modal/Modal";
import { t } from "~/core/i18n";

/**
 * A button that asks in a dialog before it acts (admin-ui skill: every action
 * that removes, revokes or deletes something confirms first). The slot is the
 * button's own content. Inside a `<Form>` the dialog's button submits that
 * form; elsewhere pass `onConfirm$`.
 */
export const ConfirmButton = component$<{
	/** The question, naming what goes and from where. */
	question: string;
	/** The dialog's button, a verb: "Delete", "Remove", "Revoke". */
	label: string;
	/** An optional line under the question (what else goes with it). */
	details?: string;
	/** "danger" (default) for removals; "primary" for a step that is not one. */
	tone?: "danger" | "primary";
	onConfirm$?: QRL<() => unknown>;
	/** Looks like a `Button` of this variant; leave out inside a ⋯ menu (pass its class). */
	variant?: ButtonVariant;
	class?: string;
	title?: string;
	"data-testid"?: string;
}>((props) => {
	const open = useSignal(false);
	const size = useContext(BUTTON_SIZE, "md");
	const triggerClass = props.variant
		? `${buttonClass(props.variant, size)} ${props.class ?? ""}`
		: props.class;
	const dialog = useSignal<HTMLElement>();
	const close = $(() => {
		open.value = false;
	});

	// Focus Cancel when the dialog opens, so Enter never deletes by accident.
	useTask$(({ track }) => {
		track(() => open.value);
		if (isBrowser && open.value) {
			requestAnimationFrame(() =>
				dialog.value?.querySelector<HTMLElement>("[data-cancel]")?.focus(),
			);
		}
	});

	return (
		<>
			<button
				type="button"
				class={triggerClass}
				title={props.title}
				data-testid={props["data-testid"]}
				onClick$={(e) => {
					e.stopPropagation();
					open.value = true;
				}}
				window:onKeyDown$={(e) => {
					if (open.value && e.key === "Escape") open.value = false;
				}}
			>
				<Slot />
			</button>
			{/* Rendered only while open, so its buttons are not in the page otherwise. */}
			{open.value && (
				<Modal open onClose$={close} title={props.question} size="sm">
					<div ref={dialog} class="space-y-4">
						{props.details && (
							<p class="text-sm text-text-muted">{props.details}</p>
						)}
						<div class="flex justify-end gap-3">
							<Button
								type="button"
								variant="secondary"
								data-cancel
								onClick$={close}
							>
								{t("core.ui.confirm.cancel")}
							</Button>
							{props.onConfirm$ ? (
								<Button
									type="button"
									variant={props.tone ?? "danger"}
									onClick$={async () => {
										open.value = false;
										await props.onConfirm$?.();
									}}
								>
									{props.label}
								</Button>
							) : (
								<Button
									type="button"
									variant={props.tone ?? "danger"}
									onClick$={(_, el) => {
										// Send the form without naming this button, so closing the
										// dialog right away cannot take it from under the form.
										const form = el.closest("form");
										open.value = false;
										form?.requestSubmit();
									}}
								>
									{props.label}
								</Button>
							)}
						</div>
					</div>
				</Modal>
			)}
		</>
	);
});
