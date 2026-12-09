# Pane gaps found while building the Loom Console (2026-11-25)

The user maintains Pane. This list is work for the Pane side, not a place for Loom to patch over with raw values.

1. **No minimal reset.** Without `box-sizing: border-box` and `body { margin: 0 }`, the side menu (Sidebar) is 24px wider than its slot and covers the content (measured: menu 304px in a 280px slot). The README does not say this is needed. Proposal: put it in `all.css` or write it in the getting-started guide. Loom adds these two rules in `src/index.css` for now.
2. **AppShell has no side margins of its own.** It must be wrapped in `Container`, or the content touches the left and right edges of the screen (clear on mobile). The AppShell guide should say so.
3. **No icon set for menus.** `BottomNav` requires an `icon`, but Pane has no icons. Loom draws simple line SVGs itself in `app/src/icons.jsx` (temporary).
4. **The `pane-mcp` text in the docs.** `npx pane-mcp` points to a package that does not exist. See `design-system-pane.md`.
5. **The docs say 0.8.7 but npm has 0.8.2**, and the docs say it is not on npm.
