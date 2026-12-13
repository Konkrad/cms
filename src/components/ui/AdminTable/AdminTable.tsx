import { component$, Slot } from "@qwik.dev/core";
import { EmptyState } from "../EmptyState/EmptyState";

export interface AdminColumn {
	label: string;
	/** Extra classes for the header cell (`text-right`, `w-24`). */
	class?: string;
	/** A heading only screen readers announce (an actions column). */
	srOnly?: boolean;
}

/**
 * Every admin list's table: a white card, the column headings and the rows in the slot
 * (one or more `<tbody>`; use `AdminTableGroup` for headed groups). Cells need no classes:
 * the table pads and aligns every `td`, and a cell's own class wins (`align-top`). `empty` replaces the rows with an empty state; the
 * `footer` slot takes the pagination.
 */
export const AdminTable = component$<{
	columns: AdminColumn[];
	/** Shown under the headings when set (the list is empty, so the rows render nothing). */
	empty?: string | null;
	testId?: string;
}>(({ columns, empty, testId }) => (
	<div class="overflow-x-auto rounded-lg bg-white shadow-sm">
		<table
			class="min-w-full text-sm [:where(&)_tbody]:divide-y [:where(&)_tbody]:divide-gray-100 [:where(&)_td]:px-4 [:where(&)_td]:py-3 [:where(&)_td]:align-middle [:where(&)_tbody_tr:hover]:bg-gray-50/60"
			data-testid={testId}
		>
			<thead class="bg-gray-50">
				<tr>
					{columns.map((c, i) => (
						<th
							key={`${i}-${c.label}`}
							scope="col"
							class={`px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500 ${c.class ?? ""}`}
						>
							{c.srOnly ? <span class="sr-only">{c.label}</span> : c.label}
						</th>
					))}
				</tr>
			</thead>
			{/* Always projected: content Qwik keeps aside would land inside <table>,
			    where the browser moves it and Qwik can no longer find it. */}
			<Slot />
		</table>
		{empty && <EmptyState message={empty} class="py-10" />}
		<Slot name="footer" />
	</div>
));

/** A group of rows under a heading ("Team · 3"); its own `<tbody>`. */
export const AdminTableGroup = component$<{
	label: string;
	count?: number;
	colSpan: number;
	testId?: string;
	/** Shown as the group's only row when it has none. */
	empty?: string | null;
}>(({ label, count, colSpan, testId, empty }) => (
	<tbody data-testid={testId}>
		<tr class="bg-gray-50">
			<th
				colSpan={colSpan}
				scope="colgroup"
				class="px-4 py-1.5 text-left text-xs font-semibold uppercase tracking-wider text-gray-600"
			>
				{label}
				{count !== undefined && ` · ${count}`}
			</th>
		</tr>
		<Slot />
		{empty && (
			<tr>
				<td colSpan={colSpan} class="text-gray-500">
					{empty}
				</td>
			</tr>
		)}
	</tbody>
));
