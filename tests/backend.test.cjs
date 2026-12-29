const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const http = require('node:http')
const { resolvePaths, sanitizeFolderName } = require('../Backend/Storage/paths.cjs')
const { createLibraryStore } = require('../Backend/Storage/LibraryStore.cjs')
const { createAccountStore } = require('../Backend/Storage/AccountStore.cjs')
const { createScriptStore } = require('../Backend/Storage/ScriptStore.cjs')
const { createReferenceStore } = require('../Backend/Storage/ReferenceStore.cjs')
const { createStyleEntityStore } = require('../Backend/Storage/StyleEntityStore.cjs')
const { createOutputScanner } = require('../Backend/Storage/OutputScanner.cjs')
const { createGuideGenerator } = require('../Backend/Storage/GuideGenerator.cjs')
const {
  buildAccountPrompt,
  detectLaunchers,
  psSingleQuote,
  validateLocalTarget,
} = require('../Backend/Services/LauncherService.cjs')
const { createRadiumServer } = require('../Backend/Server/server.cjs')

const SIX_SKILLS = [
  'hyperframes',
  'hyperframes-cli',
  'hyperframes-registry',
  'media-use',
  'reverse-any-video',
  'style-sampling',
]

function makeFixture() {
  const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'radium-v2-'))
  for (const name of SIX_SKILLS) {
    const dir = path.join(rootDir, '.agents', 'skills', name)
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(
      path.join(dir, 'SKILL.md'),
      `---\nname: ${name}\ndescription: Test skill ${name}\n---\n\n# ${name}\n`,
    )
  }
  fs.mkdirSync(path.join(rootDir, 'dist', 'avatars'), { recursive: true })
  fs.writeFileSync(path.join(rootDir, 'dist', 'index.html'), '<!doctype html><html></html>')
  fs.writeFileSync(path.join(rootDir, 'dist', 'avatars', 'avatar-01.png'), 'PNG_AVATAR')
  const paths = resolvePaths({ rootDir })
  const libraryStore = createLibraryStore(paths)
  const accountStore = createAccountStore(paths, libraryStore)
  const scriptStore = createScriptStore(paths, accountStore)
  const referenceStore = createReferenceStore(paths, accountStore)
  const entityStore = createStyleEntityStore(paths, accountStore)
  const outputScanner = createOutputScanner(paths, accountStore)
  const guideGenerator = createGuideGenerator(paths)
  const cleanup = () => fs.rmSync(rootDir, { recursive: true, force: true })
  return {
    rootDir,
    paths,
    libraryStore,
    accountStore,
    scriptStore,
    referenceStore,
    entityStore,
    outputScanner,
    guideGenerator,
    cleanup,
  }
}

function httpRequest({ port, method = 'GET', reqPath = '/', headers = {}, body = null }) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { hostname: '127.0.0.1', port, method, path: reqPath, headers },
      (res) => {
        const chunks = []
        res.on('data', (chunk) => chunks.push(chunk))
        res.on('end', () =>
          resolve({
            status: res.statusCode,
            headers: res.headers,
            body: Buffer.concat(chunks).toString('utf8'),
          }),
        )
      },
    )
    req.on('error', reject)
    if (body !== null) req.write(body)
    req.end()
  })
}

test('sanitizeFolderName cleans invalid chars, reserved Windows names, and dots', () => {
  assert.equal(sanitizeFolderName('My<>:"/\\|?*Channel'), 'My Channel')
  assert.equal(sanitizeFolderName('CON'), 'CON_studio')
  assert.equal(sanitizeFolderName('nul.txt'), 'nul.txt_studio')
  assert.equal(sanitizeFolderName('...Brand...  '), 'Brand')
  assert.equal(sanitizeFolderName('   ', 'Fallback'), 'Fallback')
})

test('seeds three v2 accounts with 6 default skills, empty entities, and migrates v1 cleanly', () => {
  const fx = makeFixture()
  try {
    const accounts = fx.accountStore.listAccounts()
    assert.equal(accounts.length, 3)
    for (const acc of accounts) {
      assert.equal(acc.format, '9:16')
      assert.equal(acc.durationMode, 'independent')
      assert.equal(acc.voiceMode, 'ai')
      assert.equal(acc.hasPassword, false)
      assert.equal('passwordHash' in acc, false)
      assert.equal(acc.assignedSkillIds.length, 6)
      assert.equal(acc.entityCount, 0)
      assert.equal(fs.existsSync(path.join(acc.path, 'Scripts')), true)
      assert.equal(fs.existsSync(path.join(acc.path, 'Skills')), true)
      assert.equal(fs.existsSync(path.join(acc.path, 'References')), true)
      assert.equal(fs.existsSync(path.join(acc.path, 'Style', 'entities.json')), true)
      assert.equal(fs.existsSync(path.join(acc.path, 'Output')), true)
    }

    const legacyDir = path.join(fx.paths.accountsDir, 'LegacyV1')
    fs.mkdirSync(path.join(legacyDir, 'Briefs'), { recursive: true })
    fs.mkdirSync(path.join(legacyDir, 'Styles'), { recursive: true })
    fs.writeFileSync(
      path.join(legacyDir, 'Styles', 'midnight.json'),
      JSON.stringify({ id: 'style_midnight_studio', name: 'Midnight Studio' }),
    )
    fs.writeFileSync(
      path.join(legacyDir, 'account.json'),
      JSON.stringify({
        id: 'acc_legacy',
        name: 'LegacyV1',
        folderName: 'LegacyV1',
        assignedSkillIds: ['builtin:hyperframes'],
      }),
    )
    const migrated = fx.accountStore.listAccounts().find((a) => a.id === 'acc_legacy')
    assert.equal(migrated.assignedSkillIds.length, 6)
    assert.equal(fs.existsSync(path.join(legacyDir, 'Briefs')), false)
    assert.equal(fs.existsSync(path.join(legacyDir, 'Styles')), false)

    fx.accountStore.assignSkill(migrated.id, 'builtin:style-sampling', false)
    const afterUnassign = fx.accountStore.getAccount(migrated.id)
    assert.equal(afterUnassign.assignedSkillIds.length, 5)
    assert.equal(afterUnassign.assignedSkillIds.includes('builtin:style-sampling'), false)
  } finally {
    fx.cleanup()
  }
})

test('account password uses scrypt hash, never leaks hash, and allows change/removal', () => {
  const fx = makeFixture()
  try {
    const acc = fx.accountStore.createAccount({ name: 'Locked', password: 'secret-pass' })
    assert.equal(acc.hasPassword, true)
    assert.equal('passwordHash' in acc, false)
    const diskManifest = JSON.parse(fs.readFileSync(path.join(acc.path, 'account.json'), 'utf8'))
    assert.equal(diskManifest.passwordHash.includes(':'), true)
    assert.equal(diskManifest.passwordHash.includes('secret-pass'), false)

    assert.equal(fx.accountStore.verifyAccountPassword(acc.id, 'wrong').valid, false)
    assert.equal(fx.accountStore.verifyAccountPassword(acc.id, 'secret-pass').valid, true)
    assert.throws(() => fx.accountStore.setAccountPassword(acc.id, 'wrong', 'next'), /incorrect/i)

    const changed = fx.accountStore.setAccountPassword(acc.id, 'secret-pass', 'next-pass')
    assert.equal(changed.hasPassword, true)
    assert.equal(fx.accountStore.verifyAccountPassword(acc.id, 'next-pass').valid, true)

    const cleared = fx.accountStore.setAccountPassword(acc.id, 'next-pass', null)
    assert.equal(cleared.hasPassword, false)
    assert.equal(fx.accountStore.verifyAccountPassword(acc.id, '').valid, true)
  } finally {
    fx.cleanup()
  }
})

test('account rename moves folder atomically, preserves Output/avatar, supports case-only, and rolls back on failure', () => {
  const fx = makeFixture()
  try {
    const acc = fx.accountStore.createAccount({ name: 'Alpha' })
    const avatarSrc = path.join(fx.rootDir, 'dist', 'avatars', 'avatar-01.png')
    const savedAvatar = fx.accountStore.saveAvatarFile(avatarSrc, acc.id)
    fs.writeFileSync(path.join(acc.outputPath, 'video.mp4'), 'VIDEO_BYTES')

    const renamed = fx.accountStore.renameAccount(acc.id, 'Beta')
    assert.equal(fs.existsSync(acc.path), false)
    assert.equal(fs.existsSync(renamed.path), true)
    assert.equal(fs.readFileSync(path.join(renamed.outputPath, 'video.mp4'), 'utf8'), 'VIDEO_BYTES')
    assert.equal(renamed.avatar.startsWith(renamed.path), true)
    assert.equal(fs.existsSync(renamed.avatar), true)
    assert.notEqual(savedAvatar.avatar, renamed.avatar)

    const cased = fx.accountStore.renameAccount(acc.id, 'beta')
    assert.equal(cased.folderName, 'beta')
    assert.equal(fs.readdirSync(fx.paths.accountsDir).includes('beta'), true)

    const failing = createAccountStore(fx.paths, fx.libraryStore, {
      testHooks: {
        beforeRegistryWrite: () => {
          throw Error('Registry failure')
        },
      },
    })
    assert.throws(() => failing.renameAccount(acc.id, 'Gamma'), /Registry failure/)
    assert.equal(fs.existsSync(path.join(fx.paths.accountsDir, 'beta')), true)
    assert.equal(fs.existsSync(path.join(fx.paths.accountsDir, 'Gamma')), false)
  } finally {
    fx.cleanup()
  }
})

test('script queue supports reorder, link groups, singleton dissolution, and file cleanup', () => {
  const fx = makeFixture()
  try {
    const acc = fx.accountStore.createAccount({ name: 'Queue' })
    const s1 = fx.scriptStore.createScript(acc.id, { title: 'One', content: 'First video' })
    const s2 = fx.scriptStore.createScript(acc.id, { title: 'Two', content: 'Second video' })
    const s3 = fx.scriptStore.createScript(acc.id, { title: 'Three', content: 'Third video' })
    assert.equal(s1.linkGroupId, null)

    const linked = fx.scriptStore.linkScripts(acc.id, [s1.id, s2.id])
    const linked1 = linked.find((s) => s.id === s1.id)
    const linked2 = linked.find((s) => s.id === s2.id)
    const unlinked3 = linked.find((s) => s.id === s3.id)
    assert.equal(Boolean(linked1.linkGroupId), true)
    assert.equal(linked1.linkGroupId, linked2.linkGroupId)
    assert.equal(linked1.linkColor, linked2.linkColor)
    assert.equal(unlinked3.linkGroupId, null)

    const reordered = fx.scriptStore.reorderScripts(acc.id, [s3.id, s1.id, s2.id])
    assert.deepEqual(
      reordered.map((s) => s.id),
      [s3.id, s1.id, s2.id],
    )

    const unlinked = fx.scriptStore.unlinkScripts(acc.id, [s1.id])
    assert.equal(unlinked.every((s) => s.linkGroupId === null), true)

    assert.equal(fx.scriptStore.deleteScript(acc.id, s3.id), true)
    assert.equal(fs.existsSync(s3.path), false)
    assert.equal(fx.scriptStore.listScripts(acc.id).length, 2)
  } finally {
    fx.cleanup()
  }
})

test('skills enrich 6 builtins with metadata and support custom skill lifecycle', () => {
  const fx = makeFixture()
  try {
    const acc = fx.accountStore.createAccount({ name: 'SkillsAcc' })
    const skills = fx.libraryStore.listSkills(acc.assignedSkillIds)
    assert.equal(skills.length, 6)
    const hf = skills.find((s) => s.id === 'builtin:hyperframes')
    assert.equal(hf.assigned, true)
    assert.equal(hf.metaCapabilities.length >= 4, true)
    assert.equal(hf.whatItDoes.length > 20, true)
    assert.throws(() => fx.libraryStore.deleteSkill('builtin:hyperframes'), /cannot be deleted/i)

    const custom = fx.libraryStore.createSkill({
      name: 'Hook Timing',
      description: 'Sharp 2-second hook.',
      content: '## Rules\nCut fast.',
    })
    fx.accountStore.assignSkill(acc.id, custom.id, true)
    assert.equal(fs.existsSync(path.join(acc.path, 'Skills', 'hook-timing', 'SKILL.md')), true)
    fx.accountStore.assignSkill(acc.id, custom.id, false)
    assert.equal(fs.existsSync(path.join(acc.path, 'Skills', 'hook-timing')), false)
    assert.equal(fs.existsSync(custom.skillMdPath), true)
  } finally {
    fx.cleanup()
  }
})

test('references auto-create _Ref.md, delete cleanly, and entities strip height from background/visual_style', () => {
  const fx = makeFixture()
  try {
    const acc = fx.accountStore.createAccount({ name: 'Refs' })
    const refUrl = fx.referenceStore.addReferenceUrl(acc.id, 'Vid_1', 'https://youtube.com/watch?v=abc')
    assert.equal(refUrl.processMode, 'extract')
    assert.equal(fs.existsSync(refUrl.refMdPath), true)
    assert.equal(refUrl.refMdPath.endsWith('Vid_1_Ref.md'), true)
    assert.equal(refUrl.accepted, true)
    assert.equal(fs.readFileSync(refUrl.refMdPath, 'utf8').includes('| Mode | Extract Elements |'), true)

    const simpleUrl = fx.referenceStore.addReferenceUrl(acc.id, 'Vid_Simple', 'https://youtube.com/watch?v=xyz', 'simple')
    assert.equal(simpleUrl.processMode, 'simple')
    assert.equal(fs.readFileSync(simpleUrl.refMdPath, 'utf8').includes('| Mode | Simple Reference |'), true)
    assert.equal(fs.readFileSync(simpleUrl.refMdPath, 'utf8').includes('Pending analysis'), true)

    const saved = fx.referenceStore.saveReferenceMd(acc.id, refUrl.id, '# Reference Breakdown: Vid_1\n\nFast cuts.')
    assert.equal(saved.reference.analysisStatus, 'analyzed')

    const extractPrompt = fx.referenceStore.buildReferenceAnalysisPrompt(acc.id, refUrl.id)
    assert.equal(extractPrompt.includes('Vid_1_Ref.md'), true)
    assert.equal(extractPrompt.includes('Style/entities.json'), true)
    assert.equal(extractPrompt.includes('foreground elements and backgrounds separated'), true)

    const simpleOverridePrompt = fx.referenceStore.buildReferenceAnalysisPrompt(acc.id, refUrl.id, 'simple')
    assert.equal(simpleOverridePrompt.includes('Vid_1_Ref.md'), true)
    assert.equal(simpleOverridePrompt.includes('Do NOT extract visual elements or modify'), true)
    assert.equal(simpleOverridePrompt.includes('Style/entities.json'), true)

    const storedSimplePrompt = fx.referenceStore.buildReferenceAnalysisPrompt(acc.id, simpleUrl.id)
    assert.equal(storedSimplePrompt.includes('Do NOT extract visual elements or modify'), true)

    const extractOverridePrompt = fx.referenceStore.buildReferenceAnalysisPrompt(acc.id, simpleUrl.id, 'extract')
    assert.equal(extractOverridePrompt.includes('frame by frame'), true)
    assert.equal(extractOverridePrompt.includes('Separate all unique visual elements'), true)

    const updatedRef = fx.referenceStore.updateReferenceMode(acc.id, refUrl.id, 'simple')
    assert.equal(updatedRef.processMode, 'simple')
    assert.equal(fx.referenceStore.listReferences(acc.id).find((r) => r.id === refUrl.id).processMode, 'simple')
    assert.throws(() => fx.referenceStore.updateReferenceMode(acc.id, refUrl.id, 'invalid'), /invalid process mode/i)

    const indexPath = path.join(acc.path, 'References', 'references.json')
    const rawMeta = JSON.parse(fs.readFileSync(indexPath, 'utf8'))
    const legacyRecord = rawMeta.references.find((r) => r.id === refUrl.id)
    delete legacyRecord.processMode
    fs.writeFileSync(indexPath, JSON.stringify(rawMeta))
    assert.equal(fx.referenceStore.listReferences(acc.id).find((r) => r.id === refUrl.id).processMode, 'extract')

    const mediaSrc = path.join(fx.rootDir, 'clip.mp4')
    fs.writeFileSync(mediaSrc, 'MP4_CONTENT')
    const refVid = fx.referenceStore.addReferenceFile(acc.id, mediaSrc, 'ClipA', '', 'simple')
    assert.equal(refVid.processMode, 'simple')
    assert.equal(fs.existsSync(refVid.mediaPath), true)
    assert.equal(fs.existsSync(refVid.refMdPath), true)

    assert.equal(fx.referenceStore.deleteReference(acc.id, refVid.id), true)
    assert.equal(fs.existsSync(refVid.mediaPath), false)
    assert.equal(fs.existsSync(refVid.refMdPath), false)

    assert.equal(fx.entityStore.listEntities(acc.id).length, 0)
    const hero = fx.entityStore.createEntity(acc.id, {
      type: 'character',
      name: 'Nova',
      height: '1.7m',
      colors: ['#4af6a8'],
      attributes: { voice: 'calm' },
    })
    assert.equal(hero.height, '1.7m')

    const bg = fx.entityStore.createEntity(acc.id, {
      type: 'background',
      name: 'Obsidian Room',
      height: 'should-be-stripped',
      setting: 'Minimal studio',
    })
    assert.equal('height' in bg, false)

    const vs = fx.entityStore.createEntity(acc.id, {
      type: 'visual_style',
      name: 'Clean Noir',
      height: 'strip-me',
      mood: 'Sharp',
    })
    assert.equal('height' in vs, false)
  } finally {
    fx.cleanup()
  }
})

test('GUIDE.md generation contains no personal absolute paths and launcher helpers validate safely', () => {
  const fx = makeFixture()
  try {
    const acc = fx.accountStore.createAccount({ name: 'GuideAcc' })
    const s1 = fx.scriptStore.createScript(acc.id, { title: 'Part A', content: 'A' })
    const s2 = fx.scriptStore.createScript(acc.id, { title: 'Part B', content: 'B' })
    const s3 = fx.scriptStore.createScript(acc.id, { title: 'Done Item', content: 'C' })
    fx.scriptStore.linkScripts(acc.id, [s1.id, s2.id])
    fx.scriptStore.updateScript(acc.id, s2.id, { status: 'in_progress' })
    fx.scriptStore.updateScript(acc.id, s3.id, { status: 'done' })
    const queueScripts = fx.scriptStore.listScripts(acc.id)
    const refExtract = fx.referenceStore.addReferenceUrl(acc.id, 'StyleRef', 'https://example.com/a', 'extract')
    const refSimple = fx.referenceStore.addReferenceUrl(acc.id, 'PaceRef', 'https://example.com/b', 'simple')
    const wsGuide = fx.guideGenerator.writeWorkspaceGuide()
    const accGuide = fx.guideGenerator.writeAccountGuide(acc, {
      scripts: queueScripts,
      skills: [],
      references: [refExtract, refSimple],
      entities: [],
    })
    const wsText = fs.readFileSync(wsGuide, 'utf8')
    const accText = fs.readFileSync(accGuide, 'utf8')
    assert.equal(/Users\\|[A-Z]:\\/i.test(wsText), false)
    assert.equal(/Users\\|[A-Z]:\\/i.test(accText), false)
    assert.equal(wsText.includes('9:16'), true)
    assert.equal(wsText.includes('extract'), true)
    assert.equal(wsText.includes('simple'), true)
    assert.equal(accText.includes('Accounts/GuideAcc/Output/'), true)
    assert.equal(accText.includes('(url, extract, pending)'), true)
    assert.equal(accText.includes('(url, simple, pending)'), true)

    assert.equal(psSingleQuote("it's ok"), "'it''s ok'")
    const queuePrompt = buildAccountPrompt(acc, queueScripts)
    assert.equal(queuePrompt.includes('GUIDE.md'), true)
    assert.equal(queuePrompt.includes('Part A'), true)
    assert.equal(queuePrompt.includes('Part B'), true)
    assert.equal(queuePrompt.includes('Done Item'), false)
    assert.equal(queuePrompt.indexOf('Part A') < queuePrompt.indexOf('Part B'), true)
    assert.equal(queuePrompt.includes('Interlinked script groups'), true)
    assert.equal(queuePrompt.includes('processMode'), true)
    assert.equal(queuePrompt.includes('Accounts/GuideAcc/Output/'), true)
    assert.equal(queuePrompt.includes('9:16'), true)
    assert.equal(buildAccountPrompt(acc).includes('GUIDE.md'), true)
    assert.throws(() => validateLocalTarget(fx.paths, os.tmpdir(), true), /outside allowed/i)
    const launchers = detectLaunchers().publicMap
    assert.equal(typeof launchers.antigravity.available, 'boolean')
    assert.equal(typeof launchers.codex.available, 'boolean')
  } finally {
    fx.cleanup()
  }
})

test('loopback HTTP server serves RPC, Range 206 media, uploads, avatars, and blocks cross-origin/traversal', async () => {
  const fx = makeFixture()
  const instance = createRadiumServer({ rootDir: fx.rootDir, autoExit: false })
  try {
    const { port } = await instance.listen(0)
    const ping = await httpRequest({ port, reqPath: '/api/ping' })
    assert.equal(ping.status, 200)
    assert.equal(JSON.parse(ping.body).app, 'radium')

    const crossOrigin = await httpRequest({
      port,
      method: 'POST',
      reqPath: '/api/listAccounts',
      headers: { Origin: 'https://evil.example', 'Content-Type': 'application/json' },
      body: '{}',
    })
    assert.equal(crossOrigin.status, 403)

    const badHost = await httpRequest({
      port,
      reqPath: '/api/ping',
      headers: { Host: 'evil.example' },
    })
    assert.equal(badHost.status, 403)

    const createRes = await httpRequest({
      port,
      method: 'POST',
      reqPath: '/api/createAccount',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'HttpTest' }),
    })
    assert.equal(createRes.status, 200)
    const createdAcc = JSON.parse(createRes.body).data

    const uploadRes = await httpRequest({
      port,
      method: 'POST',
      reqPath: `/api/upload?kind=script&accountId=${createdAcc.id}&name=intro.md`,
      headers: { 'X-Kind': 'script', 'X-File-Name': encodeURIComponent('intro.md'), 'X-Account-Id': createdAcc.id },
      body: '# Intro\nHello video',
    })
    assert.equal(uploadRes.status, 200)
    assert.equal(JSON.parse(uploadRes.body).data.title, 'intro')

    const refUploadHeader = await httpRequest({
      port,
      method: 'POST',
      reqPath: `/api/upload?kind=reference&accountId=${createdAcc.id}&name=header-ref.mp4`,
      headers: {
        'X-Kind': 'reference',
        'X-File-Name': encodeURIComponent('header-ref.mp4'),
        'X-Account-Id': createdAcc.id,
        'X-Process-Mode': 'simple',
      },
      body: 'REF_BYTES_1',
    })
    assert.equal(refUploadHeader.status, 200)
    const uploadedHeaderRef = JSON.parse(refUploadHeader.body).data
    assert.equal(uploadedHeaderRef.processMode, 'simple')

    const refUploadQuery = await httpRequest({
      port,
      method: 'POST',
      reqPath: `/api/upload?kind=reference&accountId=${createdAcc.id}&name=query-ref.mp4&processMode=simple`,
      headers: {
        'X-Kind': 'reference',
        'X-File-Name': encodeURIComponent('query-ref.mp4'),
        'X-Account-Id': createdAcc.id,
      },
      body: 'REF_BYTES_2',
    })
    assert.equal(refUploadQuery.status, 200)
    assert.equal(JSON.parse(refUploadQuery.body).data.processMode, 'simple')

    const modeUpdateRes = await httpRequest({
      port,
      method: 'POST',
      reqPath: '/api/updateReferenceMode',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountId: createdAcc.id, refId: uploadedHeaderRef.id, processMode: 'extract' }),
    })
    assert.equal(modeUpdateRes.status, 200)
    assert.equal(JSON.parse(modeUpdateRes.body).data.processMode, 'extract')

    const refGuideText = fs.readFileSync(path.join(createdAcc.path, 'GUIDE.md'), 'utf8')
    assert.equal(refGuideText.includes('(video, extract, pending)'), true)
    assert.equal(refGuideText.includes('(video, simple, pending)'), true)

    const promptRes = await httpRequest({
      port,
      method: 'POST',
      reqPath: '/api/buildReferenceAnalysisPrompt',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountId: createdAcc.id, refId: uploadedHeaderRef.id, processMode: 'simple' }),
    })
    assert.equal(promptRes.status, 200)
    assert.equal(JSON.parse(promptRes.body).data.prompt.includes('Do NOT extract visual elements or modify'), true)

    const urlRefRes = await httpRequest({
      port,
      method: 'POST',
      reqPath: '/api/addReferenceUrl',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        accountId: createdAcc.id,
        name: 'HttpSimple',
        url: 'https://example.com/ref',
        processMode: 'simple',
      }),
    })
    assert.equal(urlRefRes.status, 200)
    assert.equal(JSON.parse(urlRefRes.body).data.processMode, 'simple')

    const badModeRes = await httpRequest({
      port,
      method: 'POST',
      reqPath: '/api/updateReferenceMode',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountId: createdAcc.id, refId: uploadedHeaderRef.id, processMode: 'bogus' }),
    })
    assert.equal(badModeRes.status, 400)

    const sampleMp4 = path.join(createdAcc.outputPath, 'sample.mp4')
    fs.writeFileSync(sampleMp4, '0123456789ABCDEF')
    const mediaRes = await httpRequest({
      port,
      reqPath: `/media?path=${encodeURIComponent(sampleMp4)}`,
      headers: { Range: 'bytes=4-7' },
    })
    assert.equal(mediaRes.status, 206)
    assert.equal(mediaRes.body, '4567')

    const blockedMedia = await httpRequest({
      port,
      reqPath: `/media?path=${encodeURIComponent(path.join(os.tmpdir(), 'nope.mp4'))}`,
    })
    assert.equal(blockedMedia.status, 403)

    const avatarRes = await httpRequest({ port, reqPath: '/avatars/avatar-01.png' })
    assert.equal(avatarRes.status, 200)
    assert.equal(avatarRes.body, 'PNG_AVATAR')
  } finally {
    instance.shutdown()
    fx.cleanup()
  }
})
