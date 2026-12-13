import {
	component$,
	type QRL,
	Slot,
	useSignal,
	useTask$,
} from "@qwik.dev/core";
import { type ActionStore, Form } from "@qwik.dev/router";
import { Alert } from "~/components/ui/Alert/Alert";
import { Button, type ButtonVariant } from "~/components/ui/Button/Button";
import { Modal } from "~/components/ui/Modal/Modal";
import { t } from "~/core/i18n";

/** What a failed admin action returns (`event.fail` or zod's field errors). */
type FailedResult = {
	failed?: boolean;
	message?: string;
	fieldErrors?: Record<string, string | string[] | undefined>;
};

/**
 * "New …" / "Add …" for a part of the page you are on (admin-ui skill, "Page or dialog"): a
 * button that opens the one dialog with a form. The fields come from the slot; the dialog adds
 * the error (the action's message, else its field errors), the main button and Cancel. It
 * closes when the action succeeds, so the new item shows in place; a refusal keeps it open.
 */
export const FormDialog = component$<{
	/** The button: "New ticket group", "Add position". */
	label: string;
	/** The dialog's title; the label when left out. */
	title?: string;
	/** The main button: "Create", "Add". */
	submitLabel: string;
	// biome-ignore lint/suspicious/noExplicitAny: any page action; only its result shape is read
	action: ActionStore<any, any, any>;
	/** The opening button's look (default primary). */
	variant?: ButtonVariant;
	size?: "sm" | "md" | "lg";
	/** Runs before submitting (e.g. to start an image upload). */
	onSubmit$?: QRL<() => void>;
	testId?: string;
}>((props) => {
	const open = useSignal(false);
	const { action } = props;
	useTask$(({ track }) => {
		const result = track(() => action.value) as FailedResult | undefined;
		if (result && !result.failed) open.value = false;
	});
	const result = action.value as FailedResult | undefined;
	const error =
		result?.failed &&
		(result.message ??
			Object.values(result.fieldErrors ?? {})
				.flat()
				.filter(Boolean)
				.join(" "));
	return (
		<>
			<Button
				type="button"
				variant={props.variant ?? "primary"}
				data-testid={props.testId}
				onClick$={() => {
					open.value = true;
				}}
			>
				{props.label}
			</Button>
			<Modal
				open={open.value}
				onClose$={() => {
					open.value = false;
				}}
				title={props.title ?? props.label}
				size={props.size ?? "md"}
			>
				<Form
					action={action}
					class="space-y-4"
					data-testid={props.testId ? `${props.testId}-form` : undefined}
				>
					{error && <Alert variant="error">{error}</Alert>}
					<Slot />
					<div class="flex items-center gap-3 border-t border-gray-100 pt-4">
						<Button type="submit" onClick$={props.onSubmit$}>
							{props.submitLabel}
						</Button>
						<Button
							type="button"
							variant="secondary"
							onClick$={() => {
								open.value = false;
							}}
						>
							{t("admin.frame.cancel")}
						</Button>
					</div>
				</Form>
			</Modal>
		</>
	);
});
