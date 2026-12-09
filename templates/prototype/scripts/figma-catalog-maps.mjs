// Tag maps for scripts/figma-catalog.mjs. Split out to keep the catalog script under 300 lines.
//
// Prototype tag -> Figma component name in "NDBX 🌎 Web". 👔 = Expert (what the prototype runs,
// NxExpertModule), 🛍 = Retail: never pick 🛍. Names must match the library exactly.
// ASSUMPTION [FC-1]: nx-message maps to Inline Notification (Message Banner is the page-wide one).
// ASSUMPTION [FC-2]: nx-multi-select maps to Selection Menu 👔 (no Multi Select component exists).
// ASSUMPTION [FC-3]: nxIconButton and nxPlainButton are variants of Button (Type/Icon), not own sets.
export const MAP = {
  nxButton: ['Button'],
  nxIconButton: ['Button'],
  nxPlainButton: ['Button'],
  'nx-toggle-button': ['Toggle Button'],
  'nx-formfield': ['Input 👔'],
  nxInput: ['Input 👔'],
  'nx-error': ['Error Message 👔'],
  nxFormfieldError: ['Input Error 👔'],
  'nx-dropdown': ['Dropdown 👔'],
  'nx-dropdown-item': ['Dropdown Flyout 👔'],
  'nx-multi-select': ['Selection Menu 👔'],
  nxDatefield: ['Date Field 👔'],
  'nx-datepicker': ['Date Picker'],
  'nx-timefield': ['Timefield 👔'],
  'nx-checkbox': ['Checkbox'],
  'nx-radio': ['Radio Button'],
  'nx-radio-group': ['Radio Group Horizontal 👔', 'Radio Group Vertical 👔'],
  'nx-switcher': ['Switcher'],
  nxTable: ['Table', 'Table Condensed'],
  nxCell: ['Cell Content/Body'],
  nxHeaderCell: ['Table'],
  nxSortHeaderCell: ['Table Sortable'],
  'nx-pagination': ['Pagination'],
  'nx-message': ['Inline Notification', 'Message Banner'],
  'nx-context-menu': ['Context Menu 👔'],
  nxContextMenuItem: ['Context Menu/Item'],
  'nx-context-menu-header': ['Context Menu Header'],
  'nx-expansion-panel': ['Accordion 👔', 'Accordion Light 👔'],
  'nx-accordion': ['Accordion 👔', 'Accordion Light 👔'],
  'nx-tab-group': ['Tabs 👔'],
  'nx-tab': ['👔 Tab'],
  'nx-card': ['Card'],
  'nx-badge': ['Badge'],
  'nx-link': ['Link'],
  'nx-data-display': ['Data Display 👔'],
  nxTooltip: ['Tooltip'],
  nxPopoverTrigger: ['Popover'],
  'nx-spinner': ['Spinner'],
  nxBreadcrumbItem: ['Breadcrumb'],
  'nx-modal': ['Modal 👔'],
  'nx-tag': ['Tag'],
  'nx-autocomplete': ['Autocomplete 👔'],
  nxAutocomplete: ['Autocomplete Input 👔'],
  'nx-popover': ['Popover'],
  'nx-progressbar': ['Progress Bar'],
  'nx-radio-toggle': ['Circle Toggle Radio 👔'],
  'nx-radio-toggle-button': ['Circle Toggle Radio 👔'],
  'nx-rating': ['Rating'],
  'nx-signal-button': ['Success Button', 'Warning Button', 'Error Button', 'Signal Button with Popover'],
  'nx-toggle-button-group': ['Toggle Button'],
  nxAvatar: ['Avatar 👔'],
  'nx-indicator': ['Indicator'],
  'nx-notification-panel': ['Notification Panel 👔'],
  'nx-notification-panel-item': ['Notification Panel/Item'],
  nxList: ['List'],
  nxBreadcrumb: ['Breadcrumb'],
  'app-shell-header': ['Header Basic 👔'],
  'app-shell-sidebar': ['Side Navigation 👔', 'Item/Text Icon', 'Footer/Expanded'],
  'page-toolbar': ['Toolbar 👔'],
};
// Two library components are both named "Item"; the raw files store them as "Context Menu/Item" and
// "Notification Panel/Item" so a name lookup cannot pick the wrong one.
// Layout and behaviour only, nothing to draw (parts render inside their parent component).
export const NO_VISUAL = new Set(['nxLayout', 'nxRow', 'nxCol', 'nxTableRow', 'nxTableCell', 'nxFormfieldHint',
  'nxFormfieldSuffix', 'nxContextMenuTriggerFor', 'nxContextMenu', 'nxIconPositionStart', 'nx-hint',
  'nx-datepicker-toggle', 'nx-expansion-panel-title', 'nx-expansion-panel-header', 'nxTabLabel',
  'nxTooltipPosition', 'nxSize', 'nx-icon', 'nx-dropdown-group', 'nx-info-icon', 'nx-notification-header',
  'nx-notification-item-content', 'nx-notification-item-metadata', 'nxAction', 'nxActionIcon', 'nxAutocompleteDebounce',
  'nxAutocompleteItems', 'nxCardMainLink', 'nxClosedLabel', 'nxIconPositionEnd', 'nxLabel', 'nxListIcon', 'nxModalActions',
  'nxModalClose', 'nxModalContent', 'nxModalTitle', 'nxNotificationPanelTriggerFor', 'nxPopoverActions', 'nxPopoverCloseable',
  'nxPopoverDirection', 'nxPopoverMainContent', 'nxPopoverModal', 'nxPopoverScrollStrategy', 'nxPopoverShow',
  'nxPopoverShowChange', 'nxPopoverTitle', 'nxPopoverTriggerFor', 'nxSort', 'nxSurface', 'nxHeadline', 'nxUtilityText', 'nxEyebrow', 'nxBodyText']);
// nx-icon is handled per glyph through the "NDBX 🌎 Icons" library (see README); text directives
// (nxHeadline etc.) use NDBX text styles, not components.


// Prototype tag -> component name in "A1 Components 5.4.0-beta" (theme switch to A1). Names must
// match raw/a1-components-file.json exactly. ⚛️ partials only inside their parent; 📦 patterns
// may be detached; never 🚧 WIP, 🔭 PREVIEW or ⛔️ DEPRECATED.
// ASSUMPTION [FC-4]: nx-radio-toggle maps to Segmented Toggle Button (A1 has no circle toggle).
// ASSUMPTION [FC-5]: nx-message maps to Contained Message (boxed) with Plain Message as the inline one.
// Not published (import fails): Dropdown Multiselect Item ⚛️, Dropdown Group Header ⚛️, Breadcrumb Item ⚛️,
// Modal Header ⚛️, Modal Footer ⚛️. Use the parent (Dropdown with Multiselect, Breadcrumb levels, Modal).
// ASSUMPTION [FC-6]: nx-timefield maps to Time Input Pattern 📦 (A1 has no time field component).
export const MAP_A1 = {
  nxButton: ['Contained Button'], nxIconButton: ['Contained Button'], nxPlainButton: ['Plain Button'],
  'nx-signal-button': ['Signal Button'], 'nx-toggle-button': ['Toggle Button'],
  'nx-toggle-button-group': ['Toggle Button Group Pattern 📦', 'Segmented Toggle Button'],
  'nx-formfield': ['Text Input'], nxInput: ['Text Input'], 'nx-error': ['Text Input Combined Message Pattern 📦'],
  nxFormfieldError: ['Text Input Combined Message Pattern 📦'], 'nx-hint': ['Hint'], nxLabel: ['Label'],
  'nx-dropdown': ['Dropdown'], 'nx-dropdown-item': ['Dropdown Single Select Item ⚛️'],
  'nx-multi-select': ['Dropdown'],
  nxDatefield: ['Date Input'], 'nx-datepicker': ['Date Picker'], 'nx-timefield': ['Time Input Pattern 📦'],
  'nx-checkbox': ['Checkbox'], 'nx-radio': ['Radio Button'], 'nx-radio-group': ['Radio Button Group Pattern 📦'],
  'nx-switcher': ['Switch'], 'nx-radio-toggle': ['Segmented Toggle Button'], 'nx-radio-toggle-button': ['Segmented Toggle Button'],
  nxTable: ['Table'], nxCell: ['Table Body Cell ⚛️'], nxHeaderCell: ['Table Header Cell ⚛️'], nxSortHeaderCell: ['Table Sortable Pattern 📦'],
  'nx-pagination': ['Pagination Grouped', 'Pagination Controls'],
  'nx-message': ['Contained Message', 'Plain Message', 'Banner Message'],
  'nx-context-menu': ['Context Menu'], nxContextMenuItem: ['Context Menu Item ⚛️'], 'nx-context-menu-header': ['Context Menu Group Header ⚛️'],
  'nx-expansion-panel': ['Accordion Item M ⚛️'], 'nx-accordion': ['Accordion'],
  'nx-tab-group': ['Tab Bar'], 'nx-tab': ['Tab Item ⚛️'], 'nx-card': ['Card'], 'nx-badge': ['Badge'], 'nx-link': ['Link'],
  'nx-data-display': ['Data Display', 'Data Display Group Pattern 📦'], nxTooltip: ['Tooltip'], nxPopoverTrigger: ['Popover'],
  'nx-popover': ['Popover'], 'nx-spinner': ['Loading Spinner'], 'nx-progressbar': ['Progress Bar'],
  nxBreadcrumb: ['Breadcrumb'], nxBreadcrumbItem: ['Breadcrumb'], 'nx-modal': ['Modal'],
  'nx-tag': ['Tag'], 'nx-autocomplete': ['Autocomplete Menu'], nxAutocomplete: ['Autocomplete Pattern 📦'],
  'nx-rating': ['Star Rating'], nxAvatar: ['Avatar Initials'], 'nx-indicator': ['Count Indicator'],
  'nx-notification-panel': ['Notification Panel'], 'nx-notification-panel-item': ['Notification'], nxList: ['List'],
  nxHeadline: ['Headline'], nxBodyText: ['Body Text'], nxUtilityText: ['Utility Text'], nxEyebrow: ['Eyebrow Text'],
  'nx-icon': ['Functional Icon', 'Illustrative Icon'],
  'app-shell-header': ['Header'], 'app-shell-sidebar': ['Side Navigation', 'Side Navigation Item ⚛️'], 'page-toolbar': ['Toolbar'],
};
