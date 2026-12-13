import {
	component$,
	type Signal,
	Slot,
	useSignal,
	useTask$,
	useVisibleTask$,
} from "@qwik.dev/core";
import { Button } from "~/components/ui/Button/Button";
import { Modal } from "~/components/ui/Modal/Modal";
import type { FoundUser } from "~/contracts/users";
import { t } from "~/core/i18n";
import { useUserSearch } from "~/core/users/useUserSearch";

/** A person's picture, or an empty circle. */
/** Focuses the dialog's search field once it is on screen (the dialog renders it on open). */
const FocusOnShow = component$<{
	target: Signal<HTMLInputElement | undefined>;
}>(({ target }) => {
	// biome-ignore lint/correctness/noQwikUseVisibleTask: focus needs the rendered field in the browser
	useVisibleTask$(() => target.value?.focus(), { strategy: "document-ready" });
	return <span hidden />;
});

const Avatar = component$<{ user: FoundUser }>(({ user }) =>
	user.avatarUrl ? (
		<img
			src={user.avatarUrl}
			alt=""
			width={32}
			height={32}
			class="h-8 w-8 shrink-0 rounded-full object-cover"
		/>
	) : (
		<span class="h-8 w-8 shrink-0 rounded-full bg-gray-200" />
	),
);

/**
 * "Add …" next to a list (admin-ui skill): a button that opens a dialog with the user search
 * (results as you type). Picking a person shows them with the page's forms from the slot,
 * which post `picked.value.id`; render them only while someone is picked. The page closes
 * the dialog after its action succeeded (`open.value = false`), which also forgets the pick.
 */
export const PersonPicker = component$<{
	/** The button and the dialog's title: "Add people", "Add to team". */
	label: string;
	/** One line on what adding does. */
	intro?: string;
	placeholder: string;
	open: Signal<boolean>;
	picked: Signal<FoundUser | null>;
	testId?: string;
}>((props) => {
	const { state, search$, clear$ } = useUserSearch();
	const input = useSignal<HTMLInputElement>();
	const { open, picked } = props;

	useTask$(({ track }) => {
		const isOpen = track(() => open.value);
		track(() => picked.value);
		if (!isOpen) {
			picked.value = null;
			clear$();
		}
	});

	const nobodyFound =
		state.query.trim().length >= 2 &&
		!state.loading &&
		!state.error &&
		state.results.length === 0;

	return (
		<>
			<Button
				type="button"
				variant="secondary"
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
				title={props.label}
				size="md"
			>
				<div
					class="space-y-3 text-sm"
					data-testid="person-picker"
					window:onKeyDown$={(e) => {
						if (open.value && e.key === "Escape") open.value = false;
					}}
				>
					{props.intro && <p class="text-gray-600">{props.intro}</p>}
					{picked.value ? (
						<div class="flex items-center gap-3 rounded-lg border border-gray-200 p-3">
							<Avatar user={picked.value} />
							<span
								class="flex-1 font-medium text-gray-900"
								data-testid="picked-person"
							>
								{picked.value?.displayName}
							</span>
							<button
								type="button"
								class="text-blue-700 hover:underline"
								onClick$={() => {
									picked.value = null;
								}}
							>
								{t("admin.personPicker.change")}
							</button>
						</div>
					) : (
						<div>
							<label for="person-picker-search" class="sr-only">
								{props.placeholder}
							</label>
							<input
								ref={input}
								id="person-picker-search"
								type="search"
								autocomplete="off"
								value={state.query}
								placeholder={props.placeholder}
								class="w-full rounded-lg border border-gray-300 px-3 py-2"
								onInput$={(_, el) => search$(el.value)}
							/>
							<FocusOnShow target={input} />
							{state.loading && (
								<p class="mt-2 text-gray-500">
									{t("admin.personPicker.searching")}
								</p>
							)}
							{state.error && (
								<p class="mt-2 text-red-700">
									{state.error === "login"
										? t("admin.personPicker.loginAgain")
										: t("admin.personPicker.failed")}
								</p>
							)}
							{nobodyFound && (
								<p class="mt-2 text-gray-500">{t("admin.frame.nobodyFound")}</p>
							)}
							{state.results.length > 0 && (
								<ul
									class="mt-2 max-h-80 divide-y divide-gray-100 overflow-y-auto rounded-lg border border-gray-200"
									data-testid="person-results"
								>
									{state.results.map((user) => (
										<li key={user.id}>
											<button
												type="button"
												class="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-gray-50"
												onClick$={() => {
													picked.value = user;
												}}
											>
												<Avatar user={user} />
												<span class="font-medium text-gray-900">
													{user.displayName}
												</span>
											</button>
										</li>
									))}
								</ul>
							)}
						</div>
					)}
					<Slot />
				</div>
			</Modal>
		</>
	);
});
