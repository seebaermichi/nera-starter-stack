// Scaffold the sites the tests read once per run, before any test file, and
// hand their paths to them (`inject('sites')`). Their temporary folders are
// removed afterwards.
import fs from 'node:fs'
import path from 'node:path'
import { scaffoldStarter } from '@nera-static/test-utils'

const ROOT = path.resolve(import.meta.dirname, '..')

// Each site: the extra `nera new` arguments.
const SITES = {
    site: [],
    siteDe: ['--name', 'Brot & Zeit', '--lang', 'de'],
}

const sites = {}

export async function setup(project) {
    for (const [name, args] of Object.entries(SITES)) {
        sites[name] = await scaffoldStarter(ROOT, name, args)
    }
    project.provide('sites', sites)
}

export function teardown() {
    for (const site of Object.values(sites)) {
        fs.rmSync(path.dirname(site), { recursive: true, force: true })
    }
}
