# @nera-static/starter-stack

[![Test](https://github.com/seebaermichi/nera-starter-stack/actions/workflows/test.yml/badge.svg)](https://github.com/seebaermichi/nera-starter-stack/actions/workflows/test.yml)
[![npm version](https://img.shields.io/npm/v/@nera-static/starter-stack)](https://www.npmjs.com/package/@nera-static/starter-stack)

📖 **Documentation:** [nera.js.org](https://nera.js.org)

A ready-to-edit blog for developers for the
[Nera](https://github.com/seebaermichi/nera) static site generator, on
[`@nera-static/theme-stack`](https://www.npmjs.com/package/@nera-static/theme-stack)
3.x: the sample blog "tinker.log" of the theme, in English. Fifteen sample posts,
three series ("RAG from scratch in Laravel", "Chat that feels instant" and
"Start here", which `write-a-post.md` opens), highlighted code blocks with a file name bar, tags with a page per
tag, an archive by year, prev/next between posts, search, an Atom feed, a
sitemap, structured data (a `BlogPosting` per post), canonical links, a menu,
responsive images, social links and imprint and privacy placeholders. The
only JavaScript is the search script, on the search page; no third-party
requests. A fresh site passes `nera build --check` and `nera validate` without
a single finding, with every rule at `error` except `a11y-target-blank`.

## Usage

```bash
npx @nera-static/nera new my-blog --starter stack
npx @nera-static/nera new my-blog --starter stack --name "My Blog" --lang de
```

`--name` and `--lang` set `name` and `lang` in `config/app.yaml`; a new
language gets a copy of the English `translations:` entry to translate. The
sample pages stay in English.

## What you get

- `pages/index.md` (home), `archive.md`, `about.md`, `search.md`, and fifteen
  posts in `pages/posts/`, among them `write-a-post.md`, which uses every
  frontmatter key the theme reads (`lead`, `updated`, `series`,
  `series_part`, `image`, `image_alt`, `facts`) plus `is_post`
- `pages/imprint.md`, `pages/privacy.md`: **placeholders, not legal texts**
- `config/app.yaml`: name, language, `theme: stack`, `origin`, the theme and
  plugin texts
- `config/theme.yaml`: the code-blocks stylesheet, the footer links,
  `blog.featured_series` (the series shown on the home page) and
  `author.name`, `author.bio`, `author.href` (the about block, and the byline
  of every post without its own `author`)
- `config/structured-data.yaml`: the site entity, a `Person` named like
  `author.name`, and `articles.key: is_post`, so every post with
  `is_post: true` gets a `BlogPosting`, in any language
- `config/search.yaml`, `plugin-order.yaml` (canonical links, structured data
  and search run last, so the tag pages get them too), `tags.yaml`,
  `navigation.yaml`, `images.yaml`, `code-blocks.yaml`,
  `link-attributes.yaml`, `social-media-links.yaml`
- `config/validate.yaml`: every rule of `nera check` at `error` (the checks of
  `nera validate` have fixed severities), except `a11y-target-blank` (external links open in a new tab and
  the theme marks them with ↗; those in page content also say so to screen
  readers, `new_tab_hint` in `config/link-attributes.yaml`)
- `config/cms.yaml`: the editing schema for Nera Pro (format `version: 1`;
  labels, help texts, field types and default values per page type, including a
  post's `series`, `series_part`, `facts` and `location`); Nera ignores it
- `theme/views/partials/`: the theme's seams, filled with the plugins' output
  (`head-extra` carries the canonical links and the structured data,
  `scripts-extra` loads `/_nera/search.js`, where plugin-search puts its
  script on every build, on the search page only)
- `theme/views/pages/search.pug` and `theme/views/vendor/`: the search page
  and the plugins' published templates
- `theme/assets/images/dashboard.jpg`, the one picture of the sample posts
- plugins: tags, page-pagination, feed, sitemap, search, structured-data,
  canonical-links, link-attributes, code-blocks, navigation, images,
  social-media-links

## Picture credit

`theme/assets/images/dashboard.jpg`, the one picture, is a generated
placeholder made for the test site of `@nera-static/theme-stack`; no
photograph, no third-party rights, MIT like the rest of this package.

## German texts for `--lang de`

Replace the copied `de:` entry in `config/app.yaml` with:

```yaml
    de:
        language_name: Deutsch
        Skip to content: Zum Inhalt springen
        Main navigation: Hauptnavigation
        Language: Sprache
        Legal: Rechtliches
        Latest post: Neuester Beitrag
        Recent posts: Neueste Beiträge
        All posts: Alle Beiträge
        Published: Veröffentlicht
        Updated: Aktualisiert
        Series: Serie
        Part: Teil
        About the author: Über den Autor
        Read more: Weiterlesen
        posts: Beiträge
        Imprint: Impressum
        Privacy: Datenschutz
        Pagination: Blätternavigation
        search_label: Suche
        search_placeholder: Suchen …
        search_no_results: Keine Treffer
```

The menu entries in `config/navigation.yaml` are plain text: `Artikel`,
`Über mich`, `Feed`, `Suche`. Set the social links' label in
`config/social-media-links.yaml`:

```yaml
aria_label: Anderswo
```

## Development

```bash
npx vitest run   # scaffolds sites from this repo and builds them with the real CLI
npm run lint     # nera-stan: code, Pug and structure
```

The published templates in `theme/views/vendor/` are the installed plugins'
own, unedited; a test fails when a plugin update changes one, until it is
published again (`npx nera-<name> --force`).

## Requirements

- `@nera-static/nera` 1.11.0 or later, with `@nera-static/core` 4.15.0 or
  later (the theme's floor; a fresh install brings the newest)
- Node.js `>=22.12.0` (its bundled npm 10.9 or later)

## License

MIT

## First steps

After `nera new` the files are yours: a starter has no update path.

1. Replace `origin: https://example.com` in `config/app.yaml` with your
   site's real address. The feed, the sitemap, the canonical links and the
   structured data are built from it.
2. Replace `pages/imprint.md` and `pages/privacy.md` with your own legal texts.
3. Put your name and a sentence about yourself under `author:` in
   `config/theme.yaml`, the same name under `entity:` in
   `config/structured-data.yaml`, and your profiles in
   `config/social-media-links.yaml` and under `same_as:`; then rewrite the
   about page.
4. Add `theme/assets/search-index*.json` to `.gitignore`: plugin-search
   writes the index there on every build.
5. When you delete the sample posts, set `blog.featured_series` in
   `config/theme.yaml` to a series of your own, or to `''` to leave the block
   out. A new post is a Markdown file in `pages/posts/` with `date` and
   `is_post: true`; `write-a-post.md` shows the rest.
