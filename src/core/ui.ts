/** UI primitives available to feature modules (`src/modules/**`); modules import UI only from here. */

export {
	Alert,
	Badge,
	Button,
	Card,
	Input,
	Modal,
	SectionCard,
	Select,
	TextArea,
} from "~/components/ui";
export { AddressAutocomplete } from "~/components/ui/AddressAutocomplete";
export { ImageUploader } from "~/components/ui/ImageUploader/ImageUploader";
export { SmartDatePicker } from "~/components/ui/SmartDatePicker";
export { ArticleForm } from "~/core/admin/ContentForms/ArticleForm";
export type { ContentFormResult } from "~/core/admin/ContentForms/form-result";
export { NoteForm } from "~/core/admin/ContentForms/NoteForm";
export {
	type AdminTab,
	AdminTabs,
	FilterRow,
	PageHeader,
	type ViewOption,
	ViewSelect,
} from "~/core/admin/Frame/Frame";
export {
	PAGE_SIZE,
	Pagination,
} from "~/core/admin/Pagination/Pagination";
export { SearchBar } from "~/core/admin/SearchBar/SearchBar";
export {
	BreakdownBars,
	DemographicsBars,
	HomesBars,
	monthLabel,
	monthRows,
	PlacesBars,
	StatBars,
	StatColumns,
	type StatRow,
	StatStack,
	StatTile,
} from "~/core/admin/StatBars/StatBars";
export { VisibilitySelector } from "~/core/admin/VisibilitySelector";
export { BlockNoteEditor } from "~/core/content/editor";
export { FormRenderer } from "~/core/forms/FormRenderer";
export {
	formatCountry,
	formatCurrency,
	formatDate,
	formatMoney,
	formatNumber,
	siteLocale,
	t,
} from "~/core/i18n";
export { publicImageUrlFromKey } from "~/core/media/images";
export {
	VISIBILITIES,
	type Visibility,
} from "~/core/scopes/visibility";
export { VISIBILITY_LABELS } from "~/core/scopes/visibility-labels";
