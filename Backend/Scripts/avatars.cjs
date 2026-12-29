const fs = require('node:fs');
const path = require('node:path');
const { Resvg } = require('@resvg/resvg-js');

const ROOT = path.resolve(__dirname, '..', '..');
const AVATARS_DIR = path.join(ROOT, 'Images', 'Avatars');
const PUBLIC_AVATARS_DIR = path.join(ROOT, 'public', 'avatars');
const SIZE = 256;

const AVATAR_SPECS = [
  {
    file: 'avatar-01.png',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256">
      <defs>
        <radialGradient id="bg" cx="32%" cy="24%" r="88%">
          <stop offset="0%" stop-color="#1E4738"/>
          <stop offset="52%" stop-color="#0B1614"/>
          <stop offset="100%" stop-color="#060A0C"/>
        </radialGradient>
        <radialGradient id="glow" cx="56%" cy="46%" r="44%">
          <stop offset="0%" stop-color="#4AF6A8" stop-opacity="0.34"/>
          <stop offset="100%" stop-color="#4AF6A8" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="ringFront" gradientUnits="userSpaceOnUse" x1="-80" y1="0" x2="80" y2="0">
          <stop offset="0%" stop-color="#14B89A"/>
          <stop offset="52%" stop-color="#4AF6A8"/>
          <stop offset="100%" stop-color="#C8FF3E"/>
        </linearGradient>
        <linearGradient id="ringBack" gradientUnits="userSpaceOnUse" x1="-80" y1="0" x2="80" y2="0">
          <stop offset="0%" stop-color="#14B89A" stop-opacity="1"/>
          <stop offset="22%" stop-color="#22DAA1" stop-opacity="0.38"/>
          <stop offset="50%" stop-color="#4AF6A8" stop-opacity="0.24"/>
          <stop offset="78%" stop-color="#8EFD7A" stop-opacity="0.45"/>
          <stop offset="100%" stop-color="#C8FF3E" stop-opacity="1"/>
        </linearGradient>
        <radialGradient id="core" cx="35%" cy="30%" r="72%">
          <stop offset="0%" stop-color="#FFFFFF"/>
          <stop offset="48%" stop-color="#A7FCD5"/>
          <stop offset="100%" stop-color="#34D399"/>
        </radialGradient>
        <radialGradient id="orb" cx="35%" cy="32%" r="70%">
          <stop offset="0%" stop-color="#FFFFFF"/>
          <stop offset="46%" stop-color="#C8FF3E"/>
          <stop offset="100%" stop-color="#4AF6A8"/>
        </radialGradient>
        <radialGradient id="orbGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#D6FF6E" stop-opacity="0.72"/>
          <stop offset="100%" stop-color="#4AF6A8" stop-opacity="0"/>
        </radialGradient>
        <mask id="coreMask">
          <rect width="256" height="256" fill="#FFFFFF"/>
          <g transform="translate(128 128) rotate(-28)">
            <path d="M -80 0 A 80 32 0 0 0 80 0" fill="none" stroke="#000000" stroke-width="24"/>
          </g>
        </mask>
      </defs>
      <rect width="256" height="256" fill="url(#bg)"/>
      <rect width="256" height="256" fill="url(#glow)"/>
      <g transform="translate(128 128) rotate(-28)">
        <ellipse cx="0" cy="0" rx="80" ry="32" fill="none" stroke="url(#ringBack)" stroke-width="10"/>
        <circle cx="56.6" cy="-22.6" r="28" fill="url(#orbGlow)"/>
      </g>
      <circle cx="128" cy="128" r="32" fill="url(#core)" mask="url(#coreMask)"/>
      <g transform="translate(128 128) rotate(-28)">
        <path d="M -80 -0.6 A 80 32.6 0 0 0 80 -0.6" fill="none" stroke="url(#ringFront)" stroke-width="11"/>
        <circle cx="56.6" cy="-22.6" r="11.5" fill="url(#orb)"/>
      </g>
    </svg>`,
  },
  {
    file: 'avatar-02.png',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256">
      <defs>
        <radialGradient id="bg" cx="28%" cy="22%" r="86%">
          <stop offset="0%" stop-color="#114059"/>
          <stop offset="52%" stop-color="#091722"/>
          <stop offset="100%" stop-color="#05090E"/>
        </radialGradient>
        <radialGradient id="glow" cx="50%" cy="50%" r="44%">
          <stop offset="0%" stop-color="#22D3EE" stop-opacity="0.34"/>
          <stop offset="100%" stop-color="#22D3EE" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="diam" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#ECFEFF"/>
          <stop offset="48%" stop-color="#67E8F9"/>
          <stop offset="100%" stop-color="#06B6D4"/>
        </linearGradient>
        <linearGradient id="outer" x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#0EA5E9" stop-opacity="0.28"/>
          <stop offset="100%" stop-color="#67E8F9" stop-opacity="0.82"/>
        </linearGradient>
      </defs>
      <rect width="256" height="256" fill="url(#bg)"/>
      <rect width="256" height="256" fill="url(#glow)"/>
      <circle cx="128" cy="128" r="76" fill="none" stroke="url(#outer)" stroke-width="10"/>
      <circle cx="128" cy="128" r="52" fill="#0B2231" fill-opacity="0.65"/>
      <rect x="94" y="94" width="68" height="68" rx="18" transform="rotate(45 128 128)" fill="url(#diam)"/>
      <circle cx="128" cy="128" r="14" fill="#082032"/>
    </svg>`,
  },
  {
    file: 'avatar-03.png',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256">
      <defs>
        <radialGradient id="bg" cx="34%" cy="24%" r="86%">
          <stop offset="0%" stop-color="#4F310C"/>
          <stop offset="52%" stop-color="#1A1109"/>
          <stop offset="100%" stop-color="#0B0705"/>
        </radialGradient>
        <radialGradient id="glow" cx="50%" cy="48%" r="46%">
          <stop offset="0%" stop-color="#F59E0B" stop-opacity="0.38"/>
          <stop offset="100%" stop-color="#F59E0B" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="sun" x1="15%" y1="0%" x2="85%" y2="100%">
          <stop offset="0%" stop-color="#FEF3C7"/>
          <stop offset="48%" stop-color="#FBBF24"/>
          <stop offset="100%" stop-color="#D97706"/>
        </linearGradient>
        <linearGradient id="arc" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#FDE68A"/>
          <stop offset="100%" stop-color="#EA580C" stop-opacity="0.4"/>
        </linearGradient>
      </defs>
      <rect width="256" height="256" fill="url(#bg)"/>
      <rect width="256" height="256" fill="url(#glow)"/>
      <path d="M 128 54 C 169 54 202 87 202 128 C 202 169 169 202 128 202" fill="none" stroke="url(#arc)" stroke-width="11" stroke-linecap="round"/>
      <circle cx="128" cy="128" r="44" fill="url(#sun)"/>
      <path d="M 128 97 L 136 120 L 159 128 L 136 136 L 128 159 L 120 136 L 97 128 L 120 120 Z" fill="#1F1308" fill-opacity="0.82"/>
    </svg>`,
  },
  {
    file: 'avatar-04.png',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256">
      <defs>
        <radialGradient id="bg" cx="30%" cy="22%" r="88%">
          <stop offset="0%" stop-color="#361A58"/>
          <stop offset="52%" stop-color="#140B21"/>
          <stop offset="100%" stop-color="#08050E"/>
        </radialGradient>
        <radialGradient id="glow" cx="50%" cy="50%" r="44%">
          <stop offset="0%" stop-color="#A78BFA" stop-opacity="0.34"/>
          <stop offset="100%" stop-color="#A78BFA" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="ringA" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#F3E8FF"/>
          <stop offset="50%" stop-color="#C084FC"/>
          <stop offset="100%" stop-color="#7C3AED"/>
        </linearGradient>
        <linearGradient id="ringB" x1="100%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#A78BFA" stop-opacity="0.85"/>
          <stop offset="100%" stop-color="#6366F1" stop-opacity="0.28"/>
        </linearGradient>
      </defs>
      <rect width="256" height="256" fill="url(#bg)"/>
      <rect width="256" height="256" fill="url(#glow)"/>
      <circle cx="104" cy="128" r="50" fill="none" stroke="url(#ringB)" stroke-width="14"/>
      <circle cx="152" cy="128" r="50" fill="none" stroke="url(#ringA)" stroke-width="14"/>
      <circle cx="128" cy="128" r="14" fill="#F5F3FF"/>
    </svg>`,
  },
  {
    file: 'avatar-05.png',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256">
      <defs>
        <radialGradient id="bg" cx="30%" cy="22%" r="88%">
          <stop offset="0%" stop-color="#4F1B22"/>
          <stop offset="52%" stop-color="#1C0B0E"/>
          <stop offset="100%" stop-color="#0C0507"/>
        </radialGradient>
        <radialGradient id="glow" cx="50%" cy="50%" r="44%">
          <stop offset="0%" stop-color="#FB7185" stop-opacity="0.34"/>
          <stop offset="100%" stop-color="#FB7185" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="lens" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#FFF1F2"/>
          <stop offset="46%" stop-color="#FDA4AF"/>
          <stop offset="100%" stop-color="#F97316"/>
        </linearGradient>
        <linearGradient id="frame" x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#E11D48" stop-opacity="0.45"/>
          <stop offset="100%" stop-color="#FDBA74" stop-opacity="0.9"/>
        </linearGradient>
      </defs>
      <rect width="256" height="256" fill="url(#bg)"/>
      <rect width="256" height="256" fill="url(#glow)"/>
      <rect x="56" y="64" width="144" height="128" rx="34" fill="none" stroke="url(#frame)" stroke-width="12"/>
      <circle cx="128" cy="128" r="36" fill="url(#lens)"/>
      <circle cx="128" cy="128" r="14" fill="#230B10"/>
    </svg>`,
  },
  {
    file: 'avatar-06.png',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256">
      <defs>
        <radialGradient id="bg" cx="28%" cy="22%" r="88%">
          <stop offset="0%" stop-color="#1E2863"/>
          <stop offset="52%" stop-color="#0C1028"/>
          <stop offset="100%" stop-color="#050712"/>
        </radialGradient>
        <radialGradient id="glow" cx="62%" cy="38%" r="44%">
          <stop offset="0%" stop-color="#60A5FA" stop-opacity="0.34"/>
          <stop offset="100%" stop-color="#60A5FA" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="hi" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#EFF6FF"/>
          <stop offset="50%" stop-color="#93C5FD"/>
          <stop offset="100%" stop-color="#6366F1"/>
        </linearGradient>
        <linearGradient id="tile" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#818CF8" stop-opacity="0.72"/>
          <stop offset="100%" stop-color="#4F46E5" stop-opacity="0.42"/>
        </linearGradient>
      </defs>
      <rect width="256" height="256" fill="url(#bg)"/>
      <rect width="256" height="256" fill="url(#glow)"/>
      <rect x="64" y="64" width="56" height="56" rx="16" fill="url(#tile)"/>
      <rect x="136" y="64" width="56" height="56" rx="28" fill="url(#hi)"/>
      <rect x="64" y="136" width="56" height="56" rx="16" fill="url(#tile)" fill-opacity="0.65"/>
      <rect x="136" y="136" width="56" height="56" rx="16" fill="url(#tile)"/>
    </svg>`,
  },
  {
    file: 'avatar-07.png',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256">
      <defs>
        <radialGradient id="bg" cx="30%" cy="22%" r="88%">
          <stop offset="0%" stop-color="#0E4733"/>
          <stop offset="52%" stop-color="#071B14"/>
          <stop offset="100%" stop-color="#040C09"/>
        </radialGradient>
        <radialGradient id="glow" cx="50%" cy="50%" r="44%">
          <stop offset="0%" stop-color="#34D399" stop-opacity="0.32"/>
          <stop offset="100%" stop-color="#34D399" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="bar" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#ECFDF5"/>
          <stop offset="52%" stop-color="#34D399"/>
          <stop offset="100%" stop-color="#059669"/>
        </linearGradient>
      </defs>
      <rect width="256" height="256" fill="url(#bg)"/>
      <rect width="256" height="256" fill="url(#glow)"/>
      <rect x="66" y="96" width="26" height="64" rx="13" fill="url(#bar)" fill-opacity="0.72"/>
      <rect x="115" y="58" width="26" height="140" rx="13" fill="url(#bar)"/>
      <rect x="164" y="84" width="26" height="88" rx="13" fill="url(#bar)" fill-opacity="0.86"/>
    </svg>`,
  },
  {
    file: 'avatar-08.png',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256">
      <defs>
        <radialGradient id="bg" cx="30%" cy="22%" r="88%">
          <stop offset="0%" stop-color="#4A173C"/>
          <stop offset="52%" stop-color="#1A0916"/>
          <stop offset="100%" stop-color="#0B040A"/>
        </radialGradient>
        <radialGradient id="glow" cx="50%" cy="50%" r="44%">
          <stop offset="0%" stop-color="#F472B6" stop-opacity="0.34"/>
          <stop offset="100%" stop-color="#F472B6" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="tri" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#FDF2F8"/>
          <stop offset="48%" stop-color="#F472B6"/>
          <stop offset="100%" stop-color="#DB2777"/>
        </linearGradient>
        <linearGradient id="back" x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#EC4899" stop-opacity="0.28"/>
          <stop offset="100%" stop-color="#FBCFE8" stop-opacity="0.64"/>
        </linearGradient>
      </defs>
      <rect width="256" height="256" fill="url(#bg)"/>
      <rect width="256" height="256" fill="url(#glow)"/>
      <path d="M128 54 L202 182 Q208 194 194 194 L62 194 Q48 194 54 182 Z" fill="none" stroke="url(#back)" stroke-width="11" stroke-linejoin="round"/>
      <path d="M128 90 L166 158 Q170 166 161 166 L95 166 Q86 166 90 158 Z" fill="url(#tri)"/>
    </svg>`,
  },
];

let sharp = null;
try {
  sharp = require('sharp');
} catch {
  sharp = null;
}

async function renderAvatar(svg) {
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: SIZE },
    background: 'rgba(0, 0, 0, 1)',
  });
  const raw = resvg.render().asPng();
  if (!sharp) {
    return raw;
  }
  return sharp(raw)
    .png({ compressionLevel: 9, adaptiveFiltering: true })
    .toBuffer();
}

async function buildAvatars() {
  fs.mkdirSync(AVATARS_DIR, { recursive: true });
  fs.mkdirSync(PUBLIC_AVATARS_DIR, { recursive: true });

  let totalBytes = 0;
  const outputs = [];

  for (const spec of AVATAR_SPECS) {
    const png = await renderAvatar(spec.svg);
    const imgPath = path.join(AVATARS_DIR, spec.file);
    const pubPath = path.join(PUBLIC_AVATARS_DIR, spec.file);
    fs.writeFileSync(imgPath, png);
    fs.writeFileSync(pubPath, png);
    totalBytes += png.length;
    outputs.push({ file: spec.file, bytes: png.length });
  }

  console.log(
    JSON.stringify({
      count: outputs.length,
      totalBytes,
      totalKB: Number((totalBytes / 1024).toFixed(1)),
      outputs,
    })
  );
}

buildAvatars().catch((error) => {
  console.error(error);
  process.exit(1);
});
