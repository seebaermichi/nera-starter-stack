import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from 'yaml'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const cli = path.join(root, 'node_modules', '@nera-static', 'nera', 'bin', 'nera.js')
const searchPlugin = path.join(root, 'node_modules', '@nera-static', 'plugin-search')

const TIMEOUT = 180_000

// What `nera new --starter` copies into a site (nera-cli/src/starter.js).
const STARTER_ENTRIES = ['pages', 'config', 'theme', 'assets', 'plugins', '.neraignore']

// The English posts of the theme's fixture "tinker.log" (nera-theme-stack test/site).
const FIXTURE_POSTS = [
    'caching-model-bill', 'chat-feels-slow', 'chunking', 'evals-in-pest',
    'horizon-dashboards', 'laravel-12-jobs', 'measuring-rag', 'optimistic-ui',
    'pgvector-embeddings', 'prompts-in-blade', 'queue-rate-limiter', 'reranking',
    'retry-strategy', 'streaming-reverb',
]
const PAGES = ['index.html', 'archive.html', 'about.html', 'search.html', 'imprint.html', 'privacy.html']
const TAGS = [
    'ai-llms', 'laravel', 'livewire', 'opinion', 'ops',
    'postgres', 'queues', 'reverb', 'testing', 'websockets',
]

// Every rule of `nera check`, the opt-in ones included.
const RULES = [
    'a11y-html-lang', 'a11y-title', 'a11y-h1', 'a11y-heading-skip', 'a11y-img-alt',
    'a11y-form-label', 'a11y-link-name', 'a11y-main', 'a11y-skip-link', 'a11y-nav-name',
    'a11y-duplicate-id', 'a11y-viewport-zoom', 'a11y-link-lang', 'a11y-target-blank',
    'a11y-reduced-motion', 'privacy-third-party', 'privacy-consent-leak', 'privacy-insecure',
    'privacy-storage', 'legal-imprint-link', 'legal-privacy-link', 'legal-outdated-law',
    'seo-jsonld',
]

// The canonical link plugin-canonical-links writes into every page.
const CANONICAL = /<link href="https:\/\/example\.com\/[^"]*" rel="canonical">/g

let tmp

beforeAll(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nera-starter-stack-'))
})

afterAll(() => {
    fs.rmSync(tmp, { recursive: true, force: true })
})

const nera = (args, cwd) =>
    execFileSync(process.execPath, [cli, ...args], {
        cwd,
        encoding: 'utf-8',
        stdio: 'pipe',
    })

// Scaffold `name` from this repo with the devDependency CLI, offline: a
// local starter path is read in place and --no-install skips npm. The site
// then resolves the CLI, the theme and the plugins from this repo's
// node_modules (they are this package's dependencies).
function scaffold(name, extra = []) {
    nera(['new', name, '--starter', root, '--yes', '--no-install', ...extra], tmp)
    const site = path.join(tmp, name)
    fs.symlinkSync(path.join(root, 'node_modules'), path.join(site, 'node_modules'), 'dir')
    return site
}

const read = (dir, file) => fs.readFileSync(path.join(dir, file), 'utf-8')
const readYaml = (dir, file) => parse(read(dir, file))

// Every file below `dir`, as paths relative to it.
function walk(dir, base = dir) {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = path.join(dir, entry.name)
        return entry.isDirectory() ? walk(full, base) : [path.relative(base, full)]
    })
}

// The files of this repo a site receives.
const starterFiles = () => STARTER_ENTRIES
    .filter((e) => fs.existsSync(path.join(root, e)))
    .flatMap((e) => walk(path.join(root, e)).map((f) => path.join(e, f)))

const postFiles = () => fs.readdirSync(path.join(root, 'pages', 'posts')).filter((f) => f.endsWith('.md'))

// The JSON-LD graphs of a built page.
const jsonLd = (page) => [...page.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .map(([, json]) => JSON.parse(json))

// Every built page with a BlogPosting node, as paths relative to `pub`.
const blogPostings = (pub) => walk(pub)
    .filter((f) => f.endsWith('.html'))
    .filter((f) => jsonLd(read(pub, f)).some((ld) => ld['@graph'].some((node) => node['@type'] === 'BlogPosting')))
    .sort()

const builtPosts = () => postFiles().map((f) => `posts/${f.replace(/\.md$/, '.html')}`).sort()

// Build, check and validate: no finding, and no warning from core or a
// plugin anywhere in the build's text output.
function expectCleanBuild(site) {
    const out = nera(['build', '--check'], site)
    expect(out).toContain('No problems found')
    expect(out).not.toMatch(/\d+ error\(s\), \d+ warning\(s\)/)
    expect(out).not.toMatch(/warn|⚠|❌|deprecat|Views folder not found/i)

    const json = JSON.parse(nera(['build', '--check', '--json'], site))
    expect(json).toEqual({ ok: true, results: [] })

    expect(nera(['validate'], site)).toContain('No problems found')
    expect(JSON.parse(nera(['validate', '--json'], site))).toEqual({ ok: true, results: [] })
}

describe('the starter files', () => {
    it('are English only: no German pages, menu, links or translations', () => {
        expect(fs.existsSync(path.join(root, 'pages', 'de'))).toBe(false)
        expect(Object.keys(readYaml(root, 'config/app.yaml').translations)).toEqual(['en'])
        expect(Array.isArray(readYaml(root, 'config/navigation.yaml').elements)).toBe(true)
        const theme = readYaml(root, 'config/theme.yaml')
        for (const link of theme.footer_links) expect(typeof link.href, link.label).toBe('string')
        expect(typeof theme.author.href).toBe('string')
        const { legal } = readYaml(root, 'config/validate.yaml')
        expect(Object.keys(legal.imprint)).toEqual(['en'])
        expect(Object.keys(legal.privacy)).toEqual(['en'])
        for (const file of starterFiles().filter((f) => /\.(?:md|ya?ml|pug)$/.test(f))) {
            expect(read(root, file), file).not.toMatch(/\/de\/|main_de|^\s*de:/m)
        }
        // A page without `lang` follows `lang` in config/app.yaml, so
        // `nera new --lang` switches every page at once.
        for (const file of starterFiles().filter((f) => f.endsWith('.md'))) {
            expect(read(root, file), file).not.toMatch(/^lang:/m)
        }
    })

    it('use theme-stack and carry every theme and plugin text under translations.en', () => {
        const app = readYaml(root, 'config/app.yaml')
        expect(app.theme).toBe('stack')
        expect(app.lang).toBe('en')
        expect(app.origin).toMatch(/^https:\/\//)
        expect(Object.keys(app.translations.en).sort()).toEqual([
            'About the author', 'All posts', 'Imprint', 'Language', 'Latest post', 'Legal',
            'Main navigation', 'Pagination', 'Part', 'Privacy', 'Published', 'Read more',
            'Recent posts', 'Series', 'Skip to content', 'Updated', 'language_name', 'posts',
            'search_label', 'search_no_results', 'search_placeholder',
        ].sort())
    })

    it('turn every check rule on at error, except a11y-target-blank', () => {
        const { rules } = readYaml(root, 'config/validate.yaml')
        expect(Object.keys(rules).sort()).toEqual([...RULES].sort())
        for (const rule of RULES) expect(rules[rule], rule).toBe(rule === 'a11y-target-blank' ? 'off' : 'error')
    })

    it('ship plugin-search\'s template and client unedited, and no search index', () => {
        for (const [file, source] of [
            ['theme/views/vendor/plugin-search/search.pug', 'views/search.pug'],
            ['theme/assets/js/search.js', 'views/search.js'],
        ]) {
            expect(read(root, file), file).toBe(read(searchPlugin, source))
        }
        expect(readYaml(root, 'config/search.yaml').include_script).toBe(false)
        expect(starterFiles().filter((f) => /search-index/.test(f))).toEqual([])
        expect(starterFiles().filter((f) => f.includes('.nera-cache'))).toEqual([])
    })

    it('ship the canonical-links and structured-data views unedited, included by head-extra', () => {
        const plugins = path.join(root, 'node_modules', '@nera-static')
        for (const [plugin, files] of [
            ['plugin-canonical-links', ['index.pug', 'partials/canonical-link.pug', 'partials/alternate-links.pug']],
            ['plugin-structured-data', ['index.pug']],
        ]) {
            for (const file of files) {
                expect(read(root, `theme/views/vendor/${plugin}/${file}`), `${plugin}/${file}`)
                    .toBe(read(path.join(plugins, plugin), `views/${file}`))
            }
        }
        const head = read(root, 'theme/views/partials/head-extra.pug')
        expect(head).toContain('include /vendor/plugin-canonical-links/index')
        expect(head).toContain('include /vendor/plugin-structured-data/index')
    })

    it('run canonical links, structured data and search after plugin-tags, search last', () => {
        expect(readYaml(root, 'config/plugin-order.yaml')['plugin-order']).toEqual([
            { end: ['plugin-canonical-links', 'plugin-structured-data', 'plugin-search'] },
        ])
    })

    it('give every page a layout and every post a date', () => {
        for (const file of starterFiles().filter((f) => f.endsWith('.md'))) {
            const front = parse(read(root, file).match(/^---\r?\n([\s\S]*?)\r?\n---/)[1])
            expect(front.layout, file).toBeTruthy()
            const isPost = file.startsWith(path.join('pages', 'posts'))
            if (isPost) expect(front.date, file).toBeTruthy()
            // The language-free key config/structured-data.yaml reads.
            expect(front.is_post, file).toBe(isPost ? true : undefined)
        }
        for (const slug of [...FIXTURE_POSTS, 'write-a-post']) expect(postFiles(), slug).toContain(`${slug}.md`)
    })
})

describe('nera new --starter <this repo>', () => {
    let site
    let pub

    beforeAll(() => {
        site = scaffold('site')
        nera(['build'], site)
        pub = path.join(site, 'public')
    }, TIMEOUT)

    it('scaffolds a site that builds, checks and validates clean', () => {
        expectCleanBuild(site)
    }, TIMEOUT)

    it('renders every page, post and tag page, the feed and the search client', () => {
        const posts = postFiles().map((f) => `posts/${f.replace(/\.md$/, '.html')}`)
        for (const file of [
            ...PAGES, ...posts, ...TAGS.map((tag) => `tags/${tag}.html`),
            'feed.xml', 'js/search.js', 'search-index.json', '_nera/code-blocks.css',
        ]) {
            expect(fs.existsSync(path.join(pub, file)), file).toBe(true)
        }
        const feed = read(pub, 'feed.xml')
        expect(feed).toContain('<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="en">')
        expect(feed.match(/<entry>/g)).toHaveLength(posts.length)
        for (const post of posts) {
            expect(feed).toContain(`<link rel="alternate" type="text/html" href="https://example.com/${post}"/>`)
        }
    })

    it('fills the home: latest post, recent posts, the featured series and the author', () => {
        const home = read(pub, 'index.html')
        expect(home).toContain('<h2 class="post-list__title">Latest post</h2>')
        expect(home).toContain('<h2 class="post-list__title">Recent posts</h2>')
        expect(home).toMatch(new RegExp(
            /<section class="home-series">\s*<div>\s*<p>Series<\/p>\s*<h2>RAG from scratch in Laravel<\/h2>/.source
            + /<a class="button" href="\/posts\/chunking\.html">Read more<\/a>/.source,
        ))
        expect(home).toMatch(new RegExp(
            /<section class="home-about"><span class="home-about__mark" aria-hidden="true">JB<\/span>/.source
            + /\s*<div>\s*<p>About the author<\/p>\s*<h2>Jonas Brandt<\/h2>/.source,
        ))
        expect(home).toContain('<ul class="nav nav--list">')
        expect(home).toContain('href="/search.html"')
        expect(home).toMatch(/<link rel="alternate" type="application\/atom\+xml" href="\/feed\.xml"/)
        expect(home).toContain('class="tag-cloud')
    })

    it('fills a post: series, facts, tags, prev/next, code, social links', () => {
        const post = read(pub, 'posts/streaming-reverb.html')
        expect(post).toContain('<p class="post__series">Series: Chat that feels instant · Part 2</p>')
        expect(post).toContain('<nav class="post-series" aria-label="Series">')
        const facts = [...post.matchAll(/<dd class="post-facts__value">([^<]*)<\/dd>/g)].map(([, value]) => value)
        expect(facts).toEqual(['12.4', '1.5', '8.4'])
        expect(post).toContain('<a class="tag-links__item" href="/tags/websockets.html">WebSockets</a>')
        expect(post).toContain('<nav class="page-pagination" aria-label="Pagination">')
        expect(post).toContain('page-pagination__link--previous" href="/posts/evals-in-pest.html"')
        expect(post).toContain('<div class="nera-code"')
        expect(post).not.toContain('nera-code__copy')
        expect(post).toContain('<nav class="social-media-links" aria-label="Elsewhere">')

        const picture = read(pub, 'posts/horizon-dashboards.html')
        expect(picture).toMatch(/<div class="post__media">\s*<picture>/)
        expect(picture).toContain('alt="Four bar charts in red, lime, blue and grey on a dark panel"')
    })

    it('renders the archive by year, a tag page and the search page', () => {
        const archive = read(pub, 'archive.html')
        expect(archive.match(/class="post-archive__year"/g)).toHaveLength(2)

        const tag = read(pub, 'tags/queues.html')
        expect(tag).toContain('<h1 class="tag-overview__title">Queues</h1>')
        expect(tag).toContain('<time class="tag-overview__item-date" datetime="2026-11-19">November 19, 2026</time>')

        const search = read(pub, 'search.html')
        expect(search.match(/<h1[\s>]/g)).toHaveLength(1)
        expect(search).toContain('placeholder="Search …" aria-label="Search" data-search-input data-search-index="/search-index.json"')
        expect(search).toContain('data-search-empty="No results"')
        expect(search.match(/<script src="\/js\/search\.js"><\/script>/g)).toHaveLength(1)

        const index = JSON.parse(read(pub, 'search-index.json'))
        const hrefs = index.map((entry) => entry.href)
        for (const slug of FIXTURE_POSTS) expect(hrefs, slug).toContain(`/posts/${slug}.html`)
        expect(hrefs).toContain('/tags/queues.html')
    })

    it('loads JavaScript on the search page only and makes no third-party request', () => {
        const html = walk(pub).filter((f) => f.endsWith('.html'))
        for (const file of html) {
            const page = read(pub, file)
            // JSON-LD is data, not a script the browser runs.
            if (file !== 'search.html') expect(page, file).not.toMatch(/<script(?![^>]*type="application\/ld\+json")/i)
            // The canonical link names the page's own address, not a request.
            expect(page.replace(CANONICAL, ''), file).not.toMatch(/<(?:link|img|source|iframe|video|audio|script)\b[^>]*\s(?:href|src|srcset)="(?:https?:)?\/\//i)
        }
        for (const file of walk(pub).filter((f) => f.endsWith('.css'))) {
            expect(read(pub, file), file).not.toMatch(/url\(\s*['"]?(?:https?:)?\/\/|@import/i)
        }
        expect(read(pub, 'js/search.js')).not.toMatch(/https?:\/\//)
    })

    it('links only to pages and files that exist', () => {
        for (const file of walk(pub).filter((f) => f.endsWith('.html'))) {
            for (const [, url] of read(pub, file).matchAll(/\s(?:href|src)="(\/[^"#?]*)/g)) {
                expect(fs.existsSync(path.join(pub, url)), `${file} → ${url}`).toBe(true)
            }
        }
    })

    it('gives every page one JSON-LD graph, and a BlogPosting to the posts only', () => {
        const html = walk(pub).filter((f) => f.endsWith('.html'))
        expect(html.length).toBeGreaterThan(PAGES.length + FIXTURE_POSTS.length)
        for (const file of html) {
            const graphs = jsonLd(read(pub, file))
            expect(graphs, file).toHaveLength(1)
            const [{ '@context': context, '@graph': graph }] = graphs
            expect(context, file).toBe('https://schema.org')
            expect(graph[0], file).toMatchObject({
                '@id': 'https://example.com/#entity', '@type': 'Person', name: 'Jonas Brandt',
                url: 'https://example.com/about.html',
            })
            expect(graph[1], file).toMatchObject({ '@type': 'WebSite', name: 'tinker.log', inLanguage: 'en' })
        }
        expect(blogPostings(pub)).toEqual(builtPosts())

        const [{ '@graph': graph }] = jsonLd(read(pub, 'posts/streaming-reverb.html'))
        expect(graph.find((node) => node['@type'] === 'BlogPosting')).toMatchObject({
            '@id': 'https://example.com/posts/streaming-reverb.html#page',
            headline: 'Streaming LLM responses with Laravel Reverb',
            datePublished: '2026-11-19T00:00:00Z',
            dateModified: '2026-11-21T00:00:00Z',
            author: { '@id': 'https://example.com/#entity' },
        })
    })

    it('gives every page an absolute canonical link and lists every indexed page in the sitemap', () => {
        const html = walk(pub).filter((f) => f.endsWith('.html')).sort()
        for (const file of html) {
            const links = read(pub, file).match(CANONICAL)
            expect(links, file).toEqual([`<link href="https://example.com/${file}" rel="canonical">`])
        }
        const sitemap = read(pub, 'sitemap.xml')
        const locs = [...sitemap.matchAll(/<loc>([^<]*)<\/loc>/g)].map(([, loc]) => loc).sort()
        // Imprint and privacy set `robots: noindex,follow`, so they stay out.
        const noindex = ['imprint.html', 'privacy.html']
        for (const file of noindex) expect(read(pub, file), file).toContain('<meta name="robots" content="noindex,follow">')
        expect(locs).toEqual(html.filter((file) => !noindex.includes(file)).map((file) => `https://example.com/${file}`))
        expect(locs).toContain('https://example.com/tags/queues.html')
        expect(read(pub, 'robots.txt')).toContain('Sitemap: https://example.com/sitemap.xml')
    })

    it('renders "Write your first post" with every key, outside the home and both series', () => {
        const post = read(pub, 'posts/write-a-post.html')
        expect(post).toContain('<p class="post__series">Series: Start here · Part 1</p>')
        const facts = [...post.matchAll(/<dd class="post-facts__value">([^<]*)<\/dd>/g)].map(([, value]) => value)
        expect(facts).toEqual(['1', '5'])
        expect(post).toMatch(/<div class="post__media">\s*<picture>/)
        expect(post).toContain('class="post__updated"')
        expect(post).toContain('<a class="tag-links__item" href="/tags/writing.html">Writing</a>')

        const home = read(pub, 'index.html')
        expect(home).not.toContain('/posts/write-a-post.html')
        for (const series of ['chunking', 'streaming-reverb']) {
            expect(read(pub, `posts/${series}.html`), series).not.toContain('/posts/write-a-post.html')
        }
    })

    it('copies only the starter folders into the site, byte for byte', () => {
        for (const file of [
            'README.md', 'CHANGELOG.md', 'LICENSE', 'eslint.config.js',
            'package-lock.json', 'test', '.github', '.husky', 'plans',
        ]) {
            expect(fs.existsSync(path.join(site, file)), file).toBe(false)
        }
        const files = starterFiles()
        expect(files.length).toBeGreaterThan(50)
        for (const file of files) {
            expect(fs.readFileSync(path.join(site, file)).equals(fs.readFileSync(path.join(root, file))), file)
                .toBe(true)
        }
    })

    it('leaves out the scaffold\'s nera:scaffold-default views', () => {
        for (const file of ['theme/views/layouts/layout.pug', 'theme/views/pages/default.pug']) {
            expect(fs.existsSync(path.join(site, file)), file).toBe(false)
        }
    })
})

describe('nera new --starter <this repo> --name "Brot & Zeit" --lang de', () => {
    let site

    beforeAll(() => {
        site = scaffold('site-de', ['--name', 'Brot & Zeit', '--lang', 'de'])
    }, TIMEOUT)

    it('sets name and lang and copies the English texts into a de entry', () => {
        const app = readYaml(site, 'config/app.yaml')
        expect(app.name).toBe('Brot & Zeit')
        expect(app.lang).toBe('de')
        expect(app.theme).toBe('stack')
        expect(app.translations.de).toEqual(app.translations.en)
    })

    it('still builds, checks and validates clean, every page in German markup', () => {
        expectCleanBuild(site)
        const pub = path.join(site, 'public')
        const home = read(pub, 'index.html')
        expect(home).toContain('<html lang="de">')
        expect(home).toContain('– Brot &amp; Zeit</title>')
        // No page sets its own `lang`, so the menu and the links stay at the root.
        expect(home).toContain('href="/archive.html"')
        expect(home).not.toContain('href="/en/')
        expect(read(pub, 'posts/streaming-reverb.html')).toContain('<html lang="de">')
        expect(read(pub, 'search.html')).toContain('data-search-index="/search-index.json"')
        // is_post carries no language, so the posts keep their BlogPosting.
        expect(blogPostings(pub)).toEqual(builtPosts())
        expect(fs.existsSync(path.join(pub, 'feed.xml'))).toBe(true)
        expect(fs.existsSync(path.join(pub, 'tags', 'queues.html'))).toBe(true)
    }, TIMEOUT)
})
