// The left menu. One entry per top-level page; keep labels in sentence case.
// Your product's real menu usually comes from its shell: copy it here from the production
// navigation config when you know it (see knowledge packs for the one your domain uses).
export interface NavItem {
  label: string;
  path: string;
  icon: string;
}

export const NAV_ITEMS: readonly NavItem[] = [
  { label: 'Home', path: '/home', icon: 'home' },
  { label: 'Records', path: '/records', icon: 'file-text' }
];
