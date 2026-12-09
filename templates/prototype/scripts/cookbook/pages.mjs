// Page names of the cookbook in the Kit file, in one place so every generator and the figma-pipeline
// manifest agree. One written recipe = one page, right under its chapter page ("↳" marks it as a child).
// A planned recipe has no page; it shows on Start here and on its chapter page as Planned.
export const recipePage = (r) => `↳ ${r.id} · ${r.title}`;
export const SCREEN_MAP_PAGE = '↳ Screen map · who owns what';
