import { createHash } from "node:crypto"
import fs from 'node:fs'
const commit = process.env.APP_COMMIT || process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA || 'local-preview'
if (commit !== 'local-preview' && !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Build identity must be a full Git commit SHA')
const basePath = process.env.APP_BASE_PATH || '/'
if (!['/', '/nhl_predictor/'].includes(basePath)) throw new Error('Unsupported app base path')
const archive = fs.readFileSync('dist/data/archive.json')
const archiveSha256 = createHash('sha256').update(archive).digest('hex')
const lock = JSON.parse(fs.readFileSync('src/archive/archive-lock.json', 'utf8'))
if (archiveSha256 !== lock.sha256 || fs.existsSync('dist/tests') ||
    fs.readdirSync('dist/data').join() !== 'archive.json') throw new Error('Unexpected public dataset')
const version = { app: 'Blue Line', commit, basePath, data: 'observed-results', archiveSha256, seasons: ['20172018', '20182019'] }
fs.writeFileSync('dist/version.json', JSON.stringify(version, null, 2) + '\n')
