import { describe, it, expect } from 'vitest'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const readJson = (file) => JSON.parse(fs.readFileSync(path.join(root, file), 'utf-8'))
const pkg = readJson('package.json')

// What `nera new --starter` copies into a site (nera-cli/src/starter.js).
const STARTER_ENTRIES = ['pages', 'config', 'theme', 'assets', 'plugins', '.neraignore']

// The theme and the plugins a scaffolded site gets (ROADMAP-themes.md §S14 item 4).
const DEPENDENCIES = [
    '@nera-static/plugin-canonical-links',
    '@nera-static/plugin-code-blocks',
    '@nera-static/plugin-feed',
    '@nera-static/plugin-images',
    '@nera-static/plugin-link-attributes',
    '@nera-static/plugin-navigation',
    '@nera-static/plugin-page-pagination',
    '@nera-static/plugin-search',
    '@nera-static/plugin-sitemap',
    '@nera-static/plugin-social-media-links',
    '@nera-static/plugin-structured-data',
    '@nera-static/plugin-tags',
    '@nera-static/theme-stack',
]

const version = (range) => range.slice(1).split('.').map(Number)
const atLeast = ([a, b, c], [x, y, z]) => a === x && (b > y || (b === y && c >= z))
const floor = (name) => version(pkg.dependencies[`@nera-static/${name}`])

describe('package.json starter contract', () => {
    it('names the starter with a label and a description', () => {
        expect(pkg.name).toBe('@nera-static/starter-stack')
        expect(pkg.nera.starter.label).toBe('Blog for developers')
        expect(pkg.nera.starter.description.trim()).not.toBe('')
        // The `nera new` picker shows the npm description, so both say the same.
        expect(pkg.description).toBe(pkg.nera.starter.description)
    })

    it('is found by the starter search', () => {
        expect(pkg.keywords).toContain('nera-starter')
    })

    it('runs on the Node floor of theme-stack and the CLI', () => {
        expect(pkg.engines).toEqual({ node: '>=22.12.0' })
    })

    it('depends on theme-stack and its twelve plugins, with caret ranges', () => {
        expect(Object.keys(pkg.dependencies).sort()).toEqual(DEPENDENCIES)
        for (const range of Object.values(pkg.dependencies)) expect(range).toMatch(/^\^\d+\.\d+\.\d+$/)
        expect(pkg.peerDependencies).toBeUndefined()
        expect(pkg.optionalDependencies).toBeUndefined()
        // A site keeps its own CLI entry; the starter must not bring one.
        expect(pkg.dependencies['@nera-static/nera']).toBeUndefined()
    })

    it('uses theme-stack 2.1 (search) and every plugin at least at the theme\'s peer floor', () => {
        expect(atLeast(floor('theme-stack'), [2, 1, 0])).toBe(true)
        const theme = readJson('node_modules/@nera-static/theme-stack/package.json')
        for (const [name, peer] of Object.entries(theme.peerDependencies)) {
            expect(pkg.dependencies[name], name).toBeDefined()
            expect(atLeast(version(pkg.dependencies[name]), version(peer)), `${name} ${peer}`).toBe(true)
        }
    })

    it('uses plugin-search 2.4.0 (its search.js) and plugin-page-pagination 2.4.0 (its labelled <nav>)', () => {
        expect(atLeast(floor('plugin-search'), [2, 4, 0])).toBe(true)
        expect(atLeast(floor('plugin-page-pagination'), [2, 4, 0])).toBe(true)
    })

    it('has no lifecycle scripts besides prepare', () => {
        const lifecycle = [
            'preinstall', 'install', 'postinstall', 'prepublish',
            'preprepare', 'postprepare', 'prepublishOnly', 'prepack', 'postpack',
            'publish', 'postpublish',
        ]
        expect(Object.keys(pkg.scripts).filter((s) => lifecycle.includes(s))).toEqual([])
        expect(Object.keys(pkg.scripts).sort()).toEqual(['lint', 'prepare', 'test'])
        expect(pkg.scripts.prepare).toBe('husky')
    })

    it('ships only starter folders plus the changelog, and every starter folder it has', () => {
        expect(pkg.files).toContain('CHANGELOG.md')
        const folders = pkg.files.filter((entry) => entry !== 'CHANGELOG.md' && !entry.startsWith('!'))
        for (const entry of folders) expect(STARTER_ENTRIES, entry).toContain(entry)
        for (const entry of STARTER_ENTRIES.filter((e) => fs.existsSync(path.join(root, e)))) {
            expect(pkg.files, entry).toContain(entry)
        }
    })

    it('leaves out only the search index plugin-search writes into theme/assets/ on a local build', () => {
        expect(pkg.files.filter((entry) => entry.startsWith('!'))).toEqual(['!theme/assets/search-index*.json'])
    })

    it('is published publicly from its own repo', () => {
        expect(pkg.publishConfig).toEqual({ access: 'public' })
        expect(pkg.repository.url).toBe('git+https://github.com/seebaermichi/nera-starter-stack.git')
        expect(pkg.license).toBe('MIT')
    })
})
