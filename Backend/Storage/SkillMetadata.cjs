const BUILTIN_SKILL_METADATA = {
  hyperframes: {
    summary: 'Builds and renders deterministic HTML/CSS/GSAP videos frame by frame with editable Studio compositions.',
    whatItDoes: 'Declares scenes, clips, variables, and paused GSAP timelines that render identically at any frame. Enforces the HyperFrames contract with check, snapshot, preview, and delivery render loops.',
    metaCapabilities: [
      'Deterministic timeline render',
      'Scene sub-compositions',
      'CSS/GSAP animation contract',
      'Data-variable theming',
      'Safe-zone & layout checks',
      'Studio preview editing',
    ],
  },
  'hyperframes-cli': {
    summary: 'Runs the HyperFrames CLI for scaffolding, auditing, timeline editing, previewing, rendering, and project history.',
    whatItDoes: 'Drives end-to-end project commands including lint, check, snapshot, diff, measure, and local or cloud renders. Applies reversible timeline edits and tracks undoable project history receipts.',
    metaCapabilities: [
      'Lint & check gate',
      'Frame snapshots & measure',
      'Timeline clip edits',
      'Local & cloud rendering',
      'Undoable project history',
      'Doctor & browser setup',
    ],
  },
  'hyperframes-registry': {
    summary: 'Searches and installs ~450 ready-made HyperFrames blocks and components as editable project source.',
    whatItDoes: 'Provides reusable transitions, overlays, titles, captions, charts, 3D scenes, and motion primitives via catalog and add. Installs source files locally so colors, fonts, and timing stay fully editable.',
    metaCapabilities: [
      '~450 reusable blocks',
      'Offline catalog search',
      'Transitions & overlays',
      'Kinetic type & captions',
      'Charts, data & maps',
      'Editable local source',
    ],
  },
  'media-use': {
    summary: 'Sources, generates, grades, and mixes video media including music, SFX, voiceover, images, and transcripts.',
    whatItDoes: 'Resolves or creates project assets locally or via HeyGen and tracks them in the project media ledger. Handles audio mixing, ducking, cutouts, LUT color grades, and visual treatments without CSS hacks.',
    metaCapabilities: [
      'Music & SFX sourcing',
      'Voiceover & TTS',
      'Images, icons & logos',
      'Audio mixing & ducking',
      'Transcripts & cutouts',
      'Color grades & LUTs',
    ],
  },
  'reverse-any-video': {
    summary: 'Rebuilds any existing video file frame by frame as an editable HyperFrames project (Pro feature).',
    whatItDoes: 'Detects exact cuts, resolution, FPS, and consecutive frame changes to reconstruct motion graphics, captions, and sub-assets in HTML. Verifies parity with diff checks against the original video and preserves its source audio.',
    metaCapabilities: [
      'Frame-by-frame rebuild',
      'Exact cut & FPS detection',
      'Editable HTML layers',
      'Sub-asset extraction',
      'Visual diff verification',
      'Source audio preservation',
    ],
  },
  'style-sampling': {
    summary: 'Creates a new original episode modeled on one of five proven explainer and documentary video styles (Pro feature).',
    whatItDoes: 'Pulls verified HeyGen Pro templates (Collage, Finance, Animated Science, 3D Brand, 3D True Crime) and adapts their pacing, structure, and look to your topic. Stops for storyboard and draft approval while keeping your own voice and original assets.',
    metaCapabilities: [
      '5 proven series styles',
      'Verified template pulling',
      'Storyboard & draft stops',
      'Topic & pacing remix',
      'Original voice & assets',
      'Pro template workflow',
    ],
  },
}

function getBuiltinSkillMeta(folderName, fallbackDescription = '') {
  const key = String(folderName || '').toLowerCase()
  const meta = BUILTIN_SKILL_METADATA[key]
  if (meta) return meta
  return {
    summary: fallbackDescription || 'Video production skill.',
    whatItDoes: fallbackDescription || 'Provides reusable instructions for planning and rendering videos.',
    metaCapabilities: ['Reusable instructions', 'Agent workflow'],
  }
}

module.exports = {
  BUILTIN_SKILL_METADATA,
  getBuiltinSkillMeta,
}
