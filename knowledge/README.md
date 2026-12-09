# Knowledge packs

A knowledge pack is what a team knows about a domain, packaged so any new prototype can switch it on: patterns, a cookbook, a screen map, domain rules, Figma notes. It is **knowledge, not data**: never tickets, people, or links to one project's pages and files. `audit:template-clean` checks every pack for that.

Inside Loom this folder sits at the repo root next to `templates/prototype/`. `npm run setup` in a new project copies the packs you pick into that project's `knowledge/`.

## Packs here

| Pack | What |
| ---- | ---- |
| `commercial-claims/` | Commercial Claims cookbook (17 recipes), proven patterns, domain map, cause of loss, shell and menu, Claims UI Kit notes |
| `_example-pack/` | A blank pack to copy when you add your own (folders starting with `_` are never offered by setup) |

## Pack format

```
knowledge/<name>/
├── pack.json          required: name, title, version, covers[]; optional: sources[], entry[], rules
├── README.md          required: what it covers, the order to read it in, how to use it
├── cookbook/          optional: recipes.json (the starter's cookbook format) + examples/<name>.js|.data.json
├── patterns/          optional: BLESSED-style patterns, with where each was proven
├── domain/            optional: domain rules and models, one topic per file
├── shell/             optional: the application frame and menu
└── figma/             optional: Kit structure, styles, generator examples
```

`pack.json`:

```json
{
  "name": "harmonize",
  "title": "Harmonize cookbook",
  "version": "1.0.0",
  "covers": ["What the recipes cover, one line each"],
  "sources": [{ "kind": "figma | confluence | repo | prototype", "what": "plain description, no page ids" }],
  "entry": [{ "path": "cookbook/recipes.json", "what": "the recipes" }],
  "rules": "Knowledge only."
}
```

## Adding a cookbook from another team (e.g. Harmonize)

1. Copy `_example-pack/` to `<name>/` and fill in `pack.json` and `README.md`.
2. Put the recipes in `cookbook/recipes.json` in the starter's format (`start`, `chapters[]`, `recipes[]`; see `commercial-claims/cookbook/recipes.json` and `RECIPE_STRUCTURE.md`). A cookbook that only exists in Figma or Confluence: summarise each recipe in that format, and name the source in `sources[]` without page ids.
3. `node templates/prototype/scripts/knowledge.mjs check knowledge/<name>` (or `npm run knowledge -- check <folder>` in a project) must say ok.
4. In a project: `npm run knowledge -- add <folder>`, and set `"cookbook": "<name>"` in the setup answers to build the cookbook pages in your Kit from it.
