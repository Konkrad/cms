/** UI primitives available to feature modules (`src/modules/**`); modules import UI only from here. */

export {
	Alert,
	Badge,
	Button,
	Card,
	EmptyState,
	Input,
	Modal,
	SectionCard,
	Select,
	TextArea,
} from "~/components/ui";
export { AddressAutocomplete } from "~/components/ui/AddressAutocomplete";
export {
	type AdminColumn,
	AdminTable,
	AdminTableGroup,
} from "~/components/ui/AdminTable/AdminTable";
export { ImageUploader } from "~/components/ui/ImageUploader/ImageUploader";
export { SmartDatePicker } from "~/components/ui/SmartDatePicker";
export { ConfirmButton } from "~/core/admin/ConfirmButton/ConfirmButton";
export { ArticleForm } from "~/core/admin/ContentForms/ArticleForm";
export type { ContentFormResult } from "~/core/admin/ContentForms/form-result";
export { NoteForm } from "~/core/admin/ContentForms/NoteForm";
export { CopyLinkButton } from "~/core/admin/CopyLinkButton/CopyLinkButton";
export { FormDialog } from "~/core/admin/FormDialog/FormDialog";
export {
	type AdminTab,
	AdminTabs,
	FilterRow,
	FormActions,
	FormCard,
	FormSection,
	PageHeader,
	ROW_MENU_DANGER,
	ROW_MENU_ITEM,
	RowMenu,
	type ViewOption,
	ViewSelect,
} from "~/core/admin/Frame/Frame";
export {
	PAGE_SIZE,
	Pagination,
} from "~/core/admin/Pagination/Pagination";
export { PersonPicker } from "~/core/admin/PersonPicker/PersonPicker";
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
