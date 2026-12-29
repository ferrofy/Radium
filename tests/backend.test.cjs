const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const http = require('node:http')
const { EventEmitter } = require('node:events')
const { resolvePaths, sanitizeFolderName } = require('../Backend/Storage/paths.cjs')
const { createLibraryStore } = require('../Backend/Storage/LibraryStore.cjs')
const { createAccountStore } = require('../Backend/Storage/AccountStore.cjs')
const { createScriptStore } = require('../Backend/Storage/ScriptStore.cjs')
const { createReferenceStore } = require('../Backend/Storage/ReferenceStore.cjs')
const { createInstructionStore } = require('../Backend/Storage/InstructionStore.cjs')
const { MAX_ATTACHMENT_BYTES, createAttachmentStore } = require('../Backend/Storage/AttachmentStore.cjs')
const { createSettingsStore } = require('../Backend/Storage/SettingsStore.cjs')
const { createOutputScanner } = require('../Backend/Storage/OutputScanner.cjs')
const { createGuideGenerator } = require('../Backend/Storage/GuideGenerator.cjs')
const {
  CHATGPT_WEB_URL,
  buildAccountPrompt,
  detectLaunchers,
  psSingleQuote,
  validateLocalTarget,
} = require('../Backend/Services/LauncherService.cjs')
const { createRadiumServer } = require('../Backend/Server/server.cjs')
const { createAgentJobService, buildAgyArgs } = require('../Backend/Services/AgentJobService.cjs')

const SIX_SKILLS = [
  'hyperframes',
  'hyperframes-cli',
  'hyperframes-registry',
  'media-use',
  'reverse-any-video',
  'style-sampling',
]

function makeFixture() {
  const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'radium-v1-'))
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
  const settingsStore = createSettingsStore(paths)
  const libraryStore = createLibraryStore(paths)
  const accountStore = createAccountStore(paths, libraryStore)
  const scriptStore = createScriptStore(paths, accountStore)
  const referenceStore = createReferenceStore(paths, accountStore)
  const instructionStore = createInstructionStore(paths, accountStore)
  const attachmentStore = createAttachmentStore(paths, accountStore)
  const outputScanner = createOutputScanner(paths, accountStore)
  const guideGenerator = createGuideGenerator(paths)
  const cleanup = () => fs.rmSync(rootDir, { recursive: true, force: true })
  return {
    rootDir,
    paths,
    settingsStore,
    libraryStore,
    accountStore,
    scriptStore,
    referenceStore,
    instructionStore,
    attachmentStore,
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

test('seeds accounts with Instructions and Attachments, no Style entities, and migrates legacy dirs', () => {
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
      assert.equal('entityCount' in acc, false)
      assert.equal(acc.instructionCount, 0)
      assert.equal(acc.assignedSkillIds.length, 6)
      assert.equal(fs.existsSync(path.join(acc.path, 'Scripts')), true)
      assert.equal(fs.existsSync(path.join(acc.path, 'Instructions', 'instructions.json')), true)
      assert.equal(fs.existsSync(path.join(acc.path, 'Skills')), true)
      assert.equal(fs.existsSync(path.join(acc.path, 'References')), true)
      assert.equal(fs.existsSync(path.join(acc.path, 'Attachments', 'attachments.json')), true)
      assert.equal(fs.existsSync(path.join(acc.path, 'Output')), true)
      assert.equal(fs.existsSync(path.join(acc.path, 'Style')), false)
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

test('settings store defaults launcher to antigravity and validates chatgpt persistence', () => {
  const fx = makeFixture()
  try {
    assert.equal(fx.settingsStore.get().defaultLauncher, 'antigravity')
    const saved = fx.settingsStore.saveDefaultLauncher('chatgpt')
    assert.equal(saved.defaultLauncher, 'chatgpt')
    const themed = fx.settingsStore.saveTheme('light')
    assert.equal(themed.theme, 'light')
    assert.equal(themed.defaultLauncher, 'chatgpt')
    assert.throws(() => fx.settingsStore.saveDefaultLauncher('invalid'), /antigravity|chatgpt/i)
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

test('custom instructions support CRUD, reorder, toggle, and INSTRUCTIONS.md sync', () => {
  const fx = makeFixture()
  try {
    const acc = fx.accountStore.createAccount({ name: 'RulesAcc' })
    const i1 = fx.instructionStore.createInstruction(acc.id, {
      title: 'Fast Hooks',
      content: 'Open with movement in the first 2 seconds.',
      emoji: '⚡',
    })
    const i2 = fx.instructionStore.createInstruction(acc.id, {
      title: 'Mute BGM',
      content: 'Keep music at -20dB under voice.',
      emoji: '🎵',
      enabled: false,
    })
    const mdPath = path.join(acc.path, 'Instructions', 'INSTRUCTIONS.md')
    let mdText = fs.readFileSync(mdPath, 'utf8')
    assert.equal(mdText.includes('Fast Hooks'), true)
    assert.equal(mdText.includes('Mute BGM'), false)

    const updated = fx.instructionStore.updateInstruction(acc.id, i2.id, {
      enabled: true,
      title: 'Duck BGM',
    })
    assert.equal(updated.enabled, true)
    mdText = fs.readFileSync(mdPath, 'utf8')
    assert.equal(mdText.includes('Duck BGM'), true)

    const reordered = fx.instructionStore.reorderInstructions(acc.id, [i2.id, i1.id])
    assert.deepEqual(
      reordered.map((item) => item.id),
      [i2.id, i1.id],
    )

    const dup = fx.accountStore.duplicateAccount(acc.id, 'RulesCopy')
    assert.equal(fx.instructionStore.listInstructions(dup.id).length, 2)

    assert.equal(fx.instructionStore.deleteInstruction(acc.id, i1.id), true)
    assert.equal(fx.instructionStore.deleteInstruction(acc.id, 'missing'), false)
    assert.equal(fx.instructionStore.listInstructions(acc.id).length, 1)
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

test('references auto-create comprehensive _Ref.md without processMode or Style entities', () => {
  const fx = makeFixture()
  try {
    const acc = fx.accountStore.createAccount({ name: 'Refs' })
    const refUrl = fx.referenceStore.addReferenceUrl(acc.id, 'Vid_1', 'https://youtube.com/watch?v=abc')
    assert.equal('processMode' in refUrl, false)
    assert.equal(fs.existsSync(refUrl.refMdPath), true)
    assert.equal(refUrl.refMdPath.endsWith('Vid_1_Ref.md'), true)
    assert.equal(refUrl.accepted, true)

    const md = fs.readFileSync(refUrl.refMdPath, 'utf8')
    assert.equal(md.includes('| Mode |'), false)
    assert.equal(md.includes('## Overview & Hook'), true)
    assert.equal(md.includes('## Pacing, Rhythm & Cuts'), true)
    assert.equal(md.includes('## Camera, Framing & Zooms'), true)
    assert.equal(md.includes('## Transitions & Motion Graphics'), true)
    assert.equal(md.includes('## Editing Style & Timeline Breakdown'), true)
    assert.equal(md.includes('## Typography, Captions & Layout'), true)
    assert.equal(md.includes('## Visual Look, Color Grade & Lighting'), true)
    assert.equal(md.includes('## Characters, Subjects & Props'), true)
    assert.equal(md.includes('## Audio (Voice, BGM & SFX)'), true)
    assert.equal(md.includes('## Reusable Style Notes & Prompt Rules'), true)
    assert.equal(md.includes('## Analysis Checklist'), true)

    const autoNamed = fx.referenceStore.addReferenceUrl(acc.id, '', 'https://www.example.com/demo')
    assert.equal(autoNamed.name, 'example.com')

    const saved = fx.referenceStore.saveReferenceMd(acc.id, refUrl.id, '# Reference Breakdown: Vid_1\n\nFast cuts.')
    assert.equal(saved.reference.analysisStatus, 'analyzed')

    const prompt = fx.referenceStore.buildReferenceAnalysisPrompt(acc.id, refUrl.id)
    assert.equal(prompt.includes('Vid_1_Ref.md'), true)
    assert.equal(prompt.includes('entities.json'), false)
    assert.equal(prompt.includes('processMode'), false)

    const indexPath = path.join(acc.path, 'References', 'references.json')
    const rawMeta = JSON.parse(fs.readFileSync(indexPath, 'utf8'))
    rawMeta.references[0].processMode = 'simple'
    fs.writeFileSync(indexPath, JSON.stringify(rawMeta))
    const reloaded = fx.referenceStore.listReferences(acc.id).find((r) => r.id === rawMeta.references[0].id)
    assert.equal('processMode' in reloaded, false)

    const mediaSrc = path.join(fx.rootDir, 'clip.mp4')
    fs.writeFileSync(mediaSrc, 'MP4_CONTENT')
    const refVid = fx.referenceStore.addReferenceFile(acc.id, mediaSrc, 'ClipA')
    assert.equal(fs.existsSync(refVid.mediaPath), true)
    assert.equal(fs.existsSync(refVid.refMdPath), true)
    assert.equal(fx.referenceStore.deleteReference(acc.id, refVid.id), true)
    assert.equal(fs.existsSync(refVid.mediaPath), false)
    assert.equal(fs.existsSync(refVid.refMdPath), false)
  } finally {
    fx.cleanup()
  }
})

test('attachment store validates extension, MIME, size, and safe filenames', () => {
  const fx = makeFixture()
  try {
    const acc = fx.accountStore.createAccount({ name: 'AttachAcc' })
    const imgSrc = path.join(fx.rootDir, 'hero.png')
    fs.writeFileSync(imgSrc, 'PNG_DATA')
    const added = fx.attachmentStore.addAttachmentFromTempFile(acc.id, '../My Hero!.png', imgSrc, 'image/png')
    assert.equal(added.fileName.startsWith('att_'), true)
    assert.equal(added.fileName.endsWith('.png'), true)
    assert.equal(added.fileName.includes('..'), false)
    assert.equal(added.mimeType, 'image/png')
    assert.equal(fs.existsSync(added.filePath), true)

    assert.throws(
      () => fx.attachmentStore.addAttachmentFromTempFile(acc.id, 'bad.exe', imgSrc, 'image/png'),
      /PNG, JPG, JPEG, WEBP, and GIF/i,
    )
    assert.throws(
      () => fx.attachmentStore.addAttachmentFromTempFile(acc.id, 'bad.png', imgSrc, 'text/html'),
      /MIME/i,
    )

    const emptySrc = path.join(fx.rootDir, 'empty.png')
    fs.writeFileSync(emptySrc, '')
    assert.throws(
      () => fx.attachmentStore.addAttachmentFromTempFile(acc.id, 'empty.png', emptySrc, 'image/png'),
      /empty/i,
    )

    const list = fx.attachmentStore.listAttachments(acc.id)
    assert.equal(list.length, 1)
    assert.equal(fx.attachmentStore.deleteAttachment(acc.id, added.id), true)
    assert.equal(fs.existsSync(added.filePath), false)
    assert.equal(fx.attachmentStore.listAttachments(acc.id).length, 0)
  } finally {
    fx.cleanup()
  }
})

test('GUIDE.md and launch prompt include instructions, attachments, References style rule, and ChatGPT', () => {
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
    const refUrl = fx.referenceStore.addReferenceUrl(acc.id, 'StyleRef', 'https://example.com/a')
    const ins = fx.instructionStore.createInstruction(acc.id, {
      title: 'Bold Captions',
      content: 'Use high-contrast subtitles.',
      emoji: '💬',
    })
    const disabledIns = fx.instructionStore.createInstruction(acc.id, {
      title: 'Skip Me',
      content: 'Disabled rule.',
      enabled: false,
    })
    const imgSrc = path.join(fx.rootDir, 'frame.jpg')
    fs.writeFileSync(imgSrc, 'JPG_BYTES')
    const att = fx.attachmentStore.addAttachmentFromTempFile(acc.id, 'frame.jpg', imgSrc, 'image/jpeg')

    const wsGuide = fx.guideGenerator.writeWorkspaceGuide()
    const accGuide = fx.guideGenerator.writeAccountGuide(acc, {
      scripts: queueScripts,
      skills: [],
      references: [refUrl],
      instructions: [ins, disabledIns],
    })
    const wsText = fs.readFileSync(wsGuide, 'utf8')
    const accText = fs.readFileSync(accGuide, 'utf8')
    assert.equal(/Users\\|[A-Z]:\\/i.test(wsText), false)
    assert.equal(/Users\\|[A-Z]:\\/i.test(accText), false)
    assert.equal(wsText.includes('entities.json'), false)
    assert.equal(wsText.includes('processMode'), false)
    assert.equal(wsText.includes('References/*_Ref.md'), true)
    assert.equal(wsText.includes('Instructions/INSTRUCTIONS.md'), true)
    assert.equal(accText.includes('Accounts/GuideAcc/Output/'), true)
    assert.equal(accText.includes('(url, pending)'), true)
    assert.equal(accText.includes('Bold Captions'), true)
    assert.equal(accText.includes('Skip Me'), false)

    assert.equal(psSingleQuote("it's ok"), "'it''s ok'")
    const promptWithAll = buildAccountPrompt(acc, queueScripts, '', {
      instructions: [ins, disabledIns],
      includeInstructions: true,
      attachments: [att],
    })
    assert.equal(promptWithAll.includes('GUIDE.md'), true)
    assert.equal(promptWithAll.includes('Part A'), true)
    assert.equal(promptWithAll.includes('Part B'), true)
    assert.equal(promptWithAll.includes('Done Item'), false)
    assert.equal(promptWithAll.includes('Interlinked script groups'), true)
    assert.equal(promptWithAll.includes('## Custom Instructions'), true)
    assert.equal(promptWithAll.includes('Bold Captions'), true)
    assert.equal(promptWithAll.includes('Skip Me'), false)
    assert.equal(promptWithAll.includes('## Attached Images'), true)
    assert.equal(promptWithAll.includes(att.filePath), true)
    assert.equal(promptWithAll.includes('References/*_Ref.md'), true)
    assert.equal(promptWithAll.includes('entities.json'), false)
    assert.equal(promptWithAll.includes('Accounts/GuideAcc/Output/'), true)

    const promptNoIns = buildAccountPrompt(acc, queueScripts, '', {
      instructions: [ins],
      includeInstructions: false,
      attachments: [],
    })
    assert.equal(promptNoIns.includes('## Custom Instructions'), false)
    assert.equal(promptNoIns.includes('## Attached Images'), false)

    assert.throws(() => validateLocalTarget(fx.paths, os.tmpdir(), true), /outside allowed/i)
    const launchers = detectLaunchers().publicMap
    assert.equal(typeof launchers.antigravity.available, 'boolean')
    assert.equal(launchers.chatgpt.available, true)
    assert.equal(launchers.chatgpt.label, 'ChatGPT')
    assert.equal(Boolean(launchers.chatgpt.path || CHATGPT_WEB_URL), true)
    assert.equal('codex' in launchers, false)
  } finally {
    fx.cleanup()
  }
})

test('loopback HTTP server serves v1.0.0, instructions CRUD, attachments, prompt builder, and removes old routes', async () => {
  const fx = makeFixture()
  const instance = createRadiumServer({ rootDir: fx.rootDir, autoExit: false })
  try {
    const { port } = await instance.listen(0)
    const ping = await httpRequest({ port, reqPath: '/api/ping' })
    assert.equal(ping.status, 200)
    const pingJson = JSON.parse(ping.body)
    assert.equal(pingJson.app, 'radium')
    assert.equal(pingJson.version, '1.0.0')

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

    for (const removed of [
      '/api/listEntities',
      '/api/createEntity',
      '/api/updateEntity',
      '/api/deleteEntity',
      '/api/updateReferenceMode',
      '/api/openCodex',
    ]) {
      const removedRes = await httpRequest({
        port,
        method: 'POST',
        reqPath: removed,
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      })
      assert.equal(removedRes.status, 404, `Expected 404 for ${removed}`)
    }

    const createRes = await httpRequest({
      port,
      method: 'POST',
      reqPath: '/api/createAccount',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'HttpTest' }),
    })
    assert.equal(createRes.status, 200)
    const createdAcc = JSON.parse(createRes.body).data
    assert.equal('entityCount' in createdAcc, false)

    const launcherRes = await httpRequest({
      port,
      method: 'POST',
      reqPath: '/api/saveDefaultLauncher',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ launcher: 'chatgpt' }),
    })
    assert.equal(launcherRes.status, 200)
    assert.equal(JSON.parse(launcherRes.body).data.defaultLauncher, 'chatgpt')

    const insCreate1 = await httpRequest({
      port,
      method: 'POST',
      reqPath: '/api/instructions',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        accountId: createdAcc.id,
        title: 'Rule One',
        content: 'Keep pacing snappy.',
        emoji: '🔥',
      }),
    })
    assert.equal(insCreate1.status, 200)
    const ins1 = JSON.parse(insCreate1.body).data

    const insCreate2 = await httpRequest({
      port,
      method: 'POST',
      reqPath: '/api/instructions',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        accountId: createdAcc.id,
        title: 'Rule Two',
        content: 'Subtitles centered.',
      }),
    })
    assert.equal(insCreate2.status, 200)
    const ins2 = JSON.parse(insCreate2.body).data

    const insReorder = await httpRequest({
      port,
      method: 'PUT',
      reqPath: '/api/instructions/reorder',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountId: createdAcc.id, orderedIds: [ins2.id, ins1.id] }),
    })
    assert.equal(insReorder.status, 200)
    assert.deepEqual(
      JSON.parse(insReorder.body).data.map((item) => item.id),
      [ins2.id, ins1.id],
    )

    const insUpdate = await httpRequest({
      port,
      method: 'PUT',
      reqPath: `/api/instructions/${ins2.id}`,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountId: createdAcc.id, enabled: false }),
    })
    assert.equal(insUpdate.status, 200)
    assert.equal(JSON.parse(insUpdate.body).data.enabled, false)

    const insList = await httpRequest({
      port,
      reqPath: `/api/instructions?accountId=${createdAcc.id}`,
    })
    assert.equal(insList.status, 200)
    assert.equal(JSON.parse(insList.body).data.length, 2)

    const insMissing = await httpRequest({
      port,
      method: 'PUT',
      reqPath: '/api/instructions/nope',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountId: createdAcc.id, title: 'X' }),
    })
    assert.equal(insMissing.status, 404)

    const attUpload = await httpRequest({
      port,
      method: 'POST',
      reqPath: `/api/upload?kind=attachment&accountId=${createdAcc.id}&name=ref-frame.png`,
      headers: {
        'X-Kind': 'attachment',
        'X-File-Name': encodeURIComponent('ref-frame.png'),
        'X-Account-Id': createdAcc.id,
        'Content-Type': 'image/png',
      },
      body: 'PNG_BYTES',
    })
    assert.equal(attUpload.status, 200)
    const att = JSON.parse(attUpload.body).data
    assert.equal(att.mimeType, 'image/png')

    const attBadExt = await httpRequest({
      port,
      method: 'POST',
      reqPath: `/api/upload?kind=attachment&accountId=${createdAcc.id}&name=script.txt`,
      headers: {
        'X-Kind': 'attachment',
        'X-File-Name': 'script.txt',
        'X-Account-Id': createdAcc.id,
        'Content-Type': 'text/plain',
      },
      body: 'TXT',
    })
    assert.equal(attBadExt.status, 400)

    const attTooBig = await httpRequest({
      port,
      method: 'POST',
      reqPath: `/api/upload?kind=attachment&accountId=${createdAcc.id}&name=huge.png`,
      headers: {
        'X-Kind': 'attachment',
        'X-File-Name': 'huge.png',
        'X-Account-Id': createdAcc.id,
        'Content-Type': 'image/png',
      },
      body: Buffer.alloc(MAX_ATTACHMENT_BYTES + 1024, 1),
    })
    assert.equal(attTooBig.status, 400)

    const attList = await httpRequest({
      port,
      reqPath: `/api/launch-attachments?accountId=${createdAcc.id}`,
    })
    assert.equal(attList.status, 200)
    assert.equal(JSON.parse(attList.body).data.length, 1)

    const attMedia = await httpRequest({
      port,
      reqPath: `/media?path=${encodeURIComponent(att.filePath)}`,
    })
    assert.equal(attMedia.status, 200)
    assert.equal(attMedia.body, 'PNG_BYTES')

    const promptRes = await httpRequest({
      port,
      method: 'POST',
      reqPath: '/api/buildAccountPrompt',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        accountId: createdAcc.id,
        includeInstructions: true,
        attachmentIds: [att.id],
      }),
    })
    assert.equal(promptRes.status, 200)
    const builtPrompt = JSON.parse(promptRes.body).data.prompt
    assert.equal(builtPrompt.includes('Rule One'), true)
    assert.equal(builtPrompt.includes('Rule Two'), false)
    assert.equal(builtPrompt.includes(att.filePath), true)
    assert.equal(builtPrompt.includes('Output/'), true)

    const attDelMissing = await httpRequest({
      port,
      method: 'DELETE',
      reqPath: `/api/launch-attachments/missing?accountId=${createdAcc.id}`,
    })
    assert.equal(attDelMissing.status, 404)

    const attDel = await httpRequest({
      port,
      method: 'DELETE',
      reqPath: `/api/launch-attachments/${att.id}?accountId=${createdAcc.id}`,
    })
    assert.equal(attDel.status, 200)
    assert.equal(JSON.parse(attDel.body).data.deletedId, att.id)

    const insDel = await httpRequest({
      port,
      method: 'DELETE',
      reqPath: `/api/instructions/${ins1.id}?accountId=${createdAcc.id}`,
    })
    assert.equal(insDel.status, 200)
    assert.equal(JSON.parse(insDel.body).data.deletedId, ins1.id)

    const insDelMissing = await httpRequest({
      port,
      method: 'DELETE',
      reqPath: `/api/instructions/${ins1.id}?accountId=${createdAcc.id}`,
    })
    assert.equal(insDelMissing.status, 404)

    const urlRefRes = await httpRequest({
      port,
      method: 'POST',
      reqPath: '/api/addReferenceUrl',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        accountId: createdAcc.id,
        url: 'https://example.com/ref',
      }),
    })
    assert.equal(urlRefRes.status, 200)
    const createdRef = JSON.parse(urlRefRes.body).data
    assert.equal(createdRef.name, 'example.com')
    assert.equal('processMode' in createdRef, false)

    const refGuideText = fs.readFileSync(path.join(createdAcc.path, 'GUIDE.md'), 'utf8')
    assert.equal(refGuideText.includes('(url, pending)'), true)
    assert.equal(refGuideText.includes('entities.json'), false)

    const uploadRes = await httpRequest({
      port,
      method: 'POST',
      reqPath: `/api/upload?kind=script&accountId=${createdAcc.id}&name=intro.md`,
      headers: { 'X-Kind': 'script', 'X-File-Name': encodeURIComponent('intro.md'), 'X-Account-Id': createdAcc.id },
      body: '# Intro\nHello video',
    })
    assert.equal(uploadRes.status, 200)
    assert.equal(JSON.parse(uploadRes.body).data.title, 'intro')

    const refUpload = await httpRequest({
      port,
      method: 'POST',
      reqPath: `/api/upload?kind=reference&accountId=${createdAcc.id}&name=clip-ref.mp4`,
      headers: {
        'X-Kind': 'reference',
        'X-File-Name': encodeURIComponent('clip-ref.mp4'),
        'X-Account-Id': createdAcc.id,
      },
      body: 'REF_BYTES',
    })
    assert.equal(refUpload.status, 200)
    assert.equal('processMode' in JSON.parse(refUpload.body).data, false)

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

function createFakeChild(pid = 4242) {
  const child = new EventEmitter()
  child.pid = pid
  child.stdout = new EventEmitter()
  child.stderr = new EventEmitter()
  child.killed = false
  child.kill = () => {
    child.killed = true
    return true
  }
  return child
}

const EXACT_JOB_KEYS = [
  'id',
  'kind',
  'accountId',
  'status',
  'title',
  'stage',
  'progressLog',
  'targetId',
  'startedAt',
  'updatedAt',
  'finishedAt',
  'exitCode',
  'error',
  'summary',
  'outputNames',
  'resultCount',
].sort()

test('AgentJobService runs agy headless, parses stream-json, caps logs, and detects new outputs', () => {
  const fx = makeFixture()
  try {
    const acc = fx.accountStore.createAccount({ name: 'JobAcc' })
    fs.writeFileSync(path.join(acc.outputPath, 'existing.mp4'), 'OLD')
    const spawned = []
    const completed = []
    const service = createAgentJobService({
      paths: fx.paths,
      detectLaunchersFn: () => ({
        internal: {
          agy: 'C:\\Tools\\agy.exe',
          antigravity: 'C:\\Tools\\Antigravity.exe',
        },
      }),
      spawnFn: (exe, args, opts) => {
        const child = createFakeChild(1000 + spawned.length)
        spawned.push({ exe, args, opts, child })
        return child
      },
      onJobComplete: (job) => completed.push(job),
    })

    const videoJob = service.startCreateVideoJob({
      accountId: acc.id,
      title: 'JobAcc Queue',
      prompt: 'Render the queued videos cleanly.',
      outputDir: acc.outputPath,
    })

    assert.deepEqual(Object.keys(videoJob).sort(), EXACT_JOB_KEYS)
    assert.equal(videoJob.kind, 'create_video')
    assert.equal(videoJob.status, 'running')
    assert.equal(videoJob.targetId, null)
    assert.equal(service.hasActiveJobs(), true)
    assert.equal(spawned.length, 1)
    assert.equal(spawned[0].exe, 'C:\\Tools\\agy.exe')
    assert.equal(spawned[0].exe.toLowerCase().includes('antigravity.exe'), false)
    assert.equal(spawned[0].opts.windowsHide, true)
    assert.equal(spawned[0].opts.cwd, fx.paths.rootDir)
    assert.equal(spawned[0].opts.shell, false)
    assert.deepEqual(spawned[0].opts.stdio, ['ignore', 'pipe', 'pipe'])
    assert.equal(spawned[0].args.includes('--output-format'), true)
    assert.equal(spawned[0].args.includes('stream-json'), true)
    assert.equal(spawned[0].args.includes('--mode'), true)
    assert.equal(spawned[0].args.includes('auto'), true)
    assert.equal(spawned[0].args.includes('--print'), true)
    assert.equal(spawned[0].args.includes('--dangerously-skip-permissions'), false)

    const promptFile = path.join(fx.paths.launchersDir, `job-${videoJob.id}.md`)
    assert.equal(fs.existsSync(promptFile), true)
    assert.equal(fs.readFileSync(promptFile, 'utf8').includes('Render the queued videos cleanly.'), true)

    assert.throws(
      () =>
        service.startCreateVideoJob({
          accountId: acc.id,
          title: 'Dup Queue',
          prompt: 'Another prompt',
          outputDir: acc.outputPath,
        }),
      /already active/i,
    )

    const child = spawned[0].child
    const hugePayload = JSON.stringify({ event: 'unknown_blob', filler: 'x'.repeat(2500) })
    child.stdout.emit('data', '{"event":"init","init":{"cwd":"A:\\\\Radium"}}\n')
    child.stdout.emit('data', '{"event":"step_update","step_update":{"step_type":"user_in')
    child.stdout.emit('data', 'put","state":"DONE"}}\n')
    child.stdout.emit(
      'data',
      '{"event":"step_update","step_update":{"step_type":"tool_call","tool_name":"run_command","command":"node scripts/render_video.mjs"}}\n',
    )
    child.stdout.emit('data', `${hugePayload}\n`)
    child.stdout.emit(
      'data',
      '{"event":"step_update","step_update":{"step_type":"agent_response","state":"ACTIVE","text_delta":"Rendered "}}\n',
    )
    child.stdout.emit(
      'data',
      '{"event":"step_update","step_update":{"step_type":"agent_response","state":"DONE","text_delta":"clip successfully.\\n"}}\n',
    )
    for (let i = 0; i < 80; i += 1) {
      child.stdout.emit('data', `Step progress line ${i}\n`)
    }
    child.stdout.emit(
      'data',
      '{"event":"result","result":{"status":"SUCCESS","response":"Saved final MP4."}}\n',
    )

    const mid = service.getJob(videoJob.id)
    assert.equal(mid.progressLog.length, 60)
    assert.equal(mid.progressLog.some((line) => line.includes('unknown_blob')), false)
    assert.equal(mid.progressLog.some((line) => line.length > 200), false)

    fs.writeFileSync(path.join(acc.outputPath, 'fresh.mp4'), 'NEW_MP4')
    fs.mkdirSync(path.join(acc.outputPath, 'nested'), { recursive: true })
    fs.writeFileSync(path.join(acc.outputPath, 'nested', 'bonus.webm'), 'NEW_WEBM')

    child.emit('close', 0)

    const done = service.getJob(videoJob.id)
    assert.equal(done.status, 'completed')
    assert.equal(done.exitCode, 0)
    assert.equal(done.error, null)
    assert.equal(done.summary, 'Saved final MP4.')
    assert.deepEqual(done.outputNames, ['fresh.mp4', 'nested/bonus.webm'])
    assert.equal(done.resultCount, 2)
    assert.equal(Boolean(done.finishedAt), true)
    assert.equal(service.hasActiveJobs(), false)
    assert.equal(completed.length, 1)
    assert.deepEqual(completed[0].outputNames, ['fresh.mp4', 'nested/bonus.webm'])

    const argsSample = buildAgyArgs('Data/Launchers/job-test.md')
    assert.equal(argsSample.includes('--dangerously-skip-permissions'), false)
  } finally {
    fx.cleanup()
  }
})

test('AgentJobService fails fast without agy, handles failures, cancels cleanly, and shuts down active jobs', () => {
  const fx = makeFixture()
  try {
    const acc = fx.accountStore.createAccount({ name: 'EdgeAcc' })
    let guiOpened = false
    const missingService = createAgentJobService({
      paths: fx.paths,
      detectLaunchersFn: () => ({
        internal: {
          agy: null,
          antigravity: 'C:\\Tools\\Antigravity.exe',
        },
      }),
      spawnFn: () => {
        guiOpened = true
        return createFakeChild(1)
      },
    })
    assert.throws(
      () =>
        missingService.startAnalyzeJob({
          accountId: acc.id,
          refId: 'ref_1',
          title: 'Ref 1',
          prompt: 'Analyze',
        }),
      /agy\.exe/i,
    )
    assert.equal(guiOpened, false)
    assert.equal(missingService.hasActiveJobs(), false)

    const spawned = []
    const killedPids = []
    const service = createAgentJobService({
      paths: fx.paths,
      detectLaunchersFn: () => ({ internal: { agy: 'C:\\Tools\\agy.exe' } }),
      spawnFn: (exe, args, opts) => {
        const child = createFakeChild(2000 + spawned.length)
        spawned.push({ exe, args, opts, child })
        return child
      },
      killProcessTreeFn: (pid) => {
        killedPids.push(pid)
      },
    })

    const failJob = service.startAnalyzeJob({
      accountId: acc.id,
      refId: 'ref_fail',
      title: 'Fail Ref',
      prompt: 'Analyze fail ref',
    })
    spawned[0].child.stderr.emit('data', 'Network timeout while fetching reference\n')
    spawned[0].child.emit('close', 2)
    const afterFail = service.getJob(failJob.id)
    assert.equal(afterFail.status, 'failed')
    assert.equal(afterFail.exitCode, 2)
    assert.equal(afterFail.error.includes('Network timeout'), true)

    const resultErrJob = service.startAnalyzeJob({
      accountId: acc.id,
      refId: 'ref_err',
      title: 'Result Err Ref',
      prompt: 'Analyze error result ref',
    })
    spawned[1].child.stdout.emit(
      'data',
      '{"event":"result","result":{"status":"ERROR","error":"Model quota exhausted"}}\n',
    )
    spawned[1].child.emit('close', 0)
    const afterResultErr = service.getJob(resultErrJob.id)
    assert.equal(afterResultErr.status, 'failed')
    assert.equal(afterResultErr.error.includes('Model quota exhausted'), true)

    const cancelTarget = service.startAnalyzeJob({
      accountId: acc.id,
      refId: 'ref_cancel',
      title: 'Cancel Ref',
      prompt: 'Analyze cancel ref',
    })
    assert.equal(service.hasActiveJobs(), true)
    const cancelled = service.cancelJob(cancelTarget.id)
    assert.equal(cancelled.status, 'cancelled')
    assert.equal(cancelled.error, null)
    assert.equal(service.hasActiveJobs(), false)
    spawned[2].child.emit('close', 1)
    assert.equal(service.getJob(cancelTarget.id).status, 'cancelled')
    if (process.platform === 'win32') {
      assert.deepEqual(killedPids, [2002])
    } else {
      assert.equal(spawned[2].child.killed, true)
    }

    const shutdownTarget = service.startAnalyzeJob({
      accountId: acc.id,
      refId: 'ref_shutdown',
      title: 'Shutdown Ref',
      prompt: 'Analyze shutdown ref',
    })
    assert.equal(service.hasActiveJobs(), true)
    service.shutdownAll()
    assert.equal(service.getJob(shutdownTarget.id).status, 'cancelled')
    assert.equal(service.hasActiveJobs(), false)
  } finally {
    fx.cleanup()
  }
})

test('server exposes agent job RPC endpoints, rejects duplicates, syncs analyzed ref, and shuts down cleanly', async () => {
  const fx = makeFixture()
  const spawned = []
  const instance = createRadiumServer({
    rootDir: fx.rootDir,
    autoExit: false,
    agentJobOptions: {
      detectLaunchersFn: () => ({ internal: { agy: 'C:\\Tools\\agy.exe' } }),
      spawnFn: (exe, args, opts) => {
        const child = createFakeChild(5000 + spawned.length)
        spawned.push({ exe, args, opts, child })
        return child
      },
      killProcessTreeFn: () => {},
    },
  })
  try {
    const { port } = await instance.listen(0)

    const createAccRes = await httpRequest({
      port,
      method: 'POST',
      reqPath: '/api/createAccount',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'RpcJobs' }),
    })
    const acc = JSON.parse(createAccRes.body).data

    const otherAccRes = await httpRequest({
      port,
      method: 'POST',
      reqPath: '/api/createAccount',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'OtherJobs' }),
    })
    const otherAcc = JSON.parse(otherAccRes.body).data

    const refRes = await httpRequest({
      port,
      method: 'POST',
      reqPath: '/api/addReferenceUrl',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountId: acc.id, name: 'HookRef', url: 'https://example.com/hook' }),
    })
    const ref = JSON.parse(refRes.body).data

    const initialList = await httpRequest({
      port,
      method: 'POST',
      reqPath: '/api/listAgentJobs',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountId: acc.id }),
    })
    assert.equal(initialList.status, 200)
    assert.deepEqual(JSON.parse(initialList.body).data, [])

    const startAnalyzeRes = await httpRequest({
      port,
      method: 'POST',
      reqPath: '/api/startAnalyzeJob',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountId: acc.id, refId: ref.id }),
    })
    assert.equal(startAnalyzeRes.status, 200)
    const analyzeJob = JSON.parse(startAnalyzeRes.body).data
    assert.equal(analyzeJob.kind, 'analyze')
    assert.equal(analyzeJob.targetId, ref.id)
    assert.equal(analyzeJob.title, 'HookRef')
    assert.equal(analyzeJob.status, 'running')
    assert.equal(instance.agentJobService.hasActiveJobs(), true)

    const dupAnalyzeRes = await httpRequest({
      port,
      method: 'POST',
      reqPath: '/api/startAnalyzeJob',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountId: acc.id, refId: ref.id }),
    })
    assert.equal(dupAnalyzeRes.status, 400)
    assert.match(JSON.parse(dupAnalyzeRes.body).error, /already active/i)

    const analyzePromptText = fs.readFileSync(
      path.join(instance.paths.launchersDir, `job-${analyzeJob.id}.md`),
      'utf8',
    )
    assert.equal(analyzePromptText.includes('HookRef_Ref.md'), true)
    assert.equal(analyzePromptText.includes('Pending analysis'), true)
    assert.equal(analyzePromptText.includes('without opening any GUI windows'), true)

    fs.writeFileSync(ref.refMdPath, '# Reference Breakdown: HookRef\n\n| Status | Analyzed |\n\nFast hook cuts.')
    spawned[0].child.stdout.emit(
      'data',
      '{"event":"result","result":{"status":"SUCCESS","response":"Updated HookRef_Ref.md"}}\n',
    )
    spawned[0].child.emit('close', 0)

    const getAnalyzeRes = await httpRequest({
      port,
      method: 'POST',
      reqPath: '/api/getAgentJob',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jobId: analyzeJob.id }),
    })
    assert.equal(getAnalyzeRes.status, 200)
    assert.equal(JSON.parse(getAnalyzeRes.body).data.status, 'completed')

    const refsAfter = await httpRequest({
      port,
      method: 'POST',
      reqPath: '/api/listReferences',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountId: acc.id }),
    })
    assert.equal(JSON.parse(refsAfter.body).data[0].analysisStatus, 'analyzed')

    const startVideoRes = await httpRequest({
      port,
      method: 'POST',
      reqPath: '/api/startCreateVideoJob',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountId: acc.id, includeInstructions: true }),
    })
    assert.equal(startVideoRes.status, 200)
    const videoJob = JSON.parse(startVideoRes.body).data
    assert.equal(videoJob.kind, 'create_video')
    assert.equal(videoJob.status, 'running')

    const listAllRes = await httpRequest({
      port,
      method: 'POST',
      reqPath: '/api/listAgentJobs',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    })
    assert.deepEqual(
      JSON.parse(listAllRes.body).data.map((item) => item.id),
      [videoJob.id, analyzeJob.id],
    )

    const listOtherRes = await httpRequest({
      port,
      method: 'POST',
      reqPath: '/api/listAgentJobs',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountId: otherAcc.id }),
    })
    assert.deepEqual(JSON.parse(listOtherRes.body).data, [])

    const cancelRes = await httpRequest({
      port,
      method: 'POST',
      reqPath: '/api/cancelAgentJob',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jobId: videoJob.id }),
    })
    assert.equal(cancelRes.status, 200)
    assert.equal(JSON.parse(cancelRes.body).data.status, 'cancelled')

    const missingJobRes = await httpRequest({
      port,
      method: 'POST',
      reqPath: '/api/getAgentJob',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jobId: 'job_missing' }),
    })
    assert.equal(missingJobRes.status, 400)
    assert.match(JSON.parse(missingJobRes.body).error, /not found/i)

    const activeForShutdown = await httpRequest({
      port,
      method: 'POST',
      reqPath: '/api/startCreateVideoJob',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountId: otherAcc.id }),
    })
    assert.equal(activeForShutdown.status, 200)
    assert.equal(instance.agentJobService.hasActiveJobs(), true)
    instance.shutdown()
    assert.equal(instance.agentJobService.hasActiveJobs(), false)
  } finally {
    instance.shutdown()
    fx.cleanup()
  }
})
