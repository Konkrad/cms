import { component$ } from "@qwik.dev/core";
import { useLocation } from "@qwik.dev/router";
import { Button } from "~/components/ui/Button/Button";
import { t } from "~/core/i18n";

/** The address without the search (and its page), other filters kept. */
const clearHref = (url: URL) => {
	const params = new URLSearchParams(url.searchParams);
	params.delete("search");
	params.delete("page");
	const qs = params.toString();
	return qs ? `${url.pathname}?${qs}` : url.pathname;
};

interface SearchBarProps {
	value: string;
	placeholder?: string;
}

export const SearchBar = component$<SearchBarProps>(
	({ value, placeholder = t("admin.searchBar.placeholder") }) => {
		const loc = useLocation();
		const action = loc.url.pathname;

		return (
			<form method="get" action={action} class="flex gap-2">
				{/* Keep the page's other filters; a new search starts at page 1. */}
				{[...loc.url.searchParams.entries()]
					.filter(([key]) => key !== "search" && key !== "page")
					.map(([key, v]) => (
						<input key={key} type="hidden" name={key} value={v} />
					))}
				<input
					type="text"
					name="search"
					value={value}
					placeholder={placeholder}
					class="border border-gray-300 rounded-lg px-3 py-2 text-sm w-72 focus:outline-none focus:ring-2 focus:ring-blue-400"
				/>
				<Button type="submit">{t("admin.searchBar.search")}</Button>
				{value && (
					<Button href={clearHref(loc.url)} variant="secondary">
						{t("admin.searchBar.clear")}
					</Button>
				)}
			</form>
		);
	},
);
