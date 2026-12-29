const fs = require('node:fs');
const path = require('node:path');
const { Resvg } = require('@resvg/resvg-js');

const ROOT = path.resolve(__dirname, '..', '..');
const LOGO_DIR = path.join(ROOT, 'Images', 'Logo');
const PUBLIC_DIR = path.join(ROOT, 'public');
const SVG_PATH = path.join(LOGO_DIR, 'radium-mark.svg');
const ICO_SIZES = [256, 128, 64, 48, 32, 24, 16];

function renderPng(svgContent, size) {
  const resvg = new Resvg(svgContent, {
    fitTo: { mode: 'width', value: size },
    background: 'rgba(0, 0, 0, 0)',
  });
  return resvg.render().asPng();
}

async function buildIcons() {
  const svgContent = fs.readFileSync(SVG_PATH, 'utf8');
  fs.mkdirSync(LOGO_DIR, { recursive: true });
  fs.mkdirSync(PUBLIC_DIR, { recursive: true });

  const png512 = renderPng(svgContent, 512);
  fs.writeFileSync(path.join(LOGO_DIR, 'radium.png'), png512);

  const icoBuffers = [];
  let png256 = null;

  for (const size of ICO_SIZES) {
    const buf = renderPng(svgContent, size);
    icoBuffers.push(buf);
    if (size === 256) {
      png256 = buf;
    }
  }

  fs.writeFileSync(path.join(LOGO_DIR, 'radium-256.png'), png256);
  fs.writeFileSync(path.join(PUBLIC_DIR, 'radium.png'), png256);

  const { default: pngToIco } = await import('png-to-ico');
  const icoBuffer = await pngToIco(icoBuffers);
  fs.writeFileSync(path.join(LOGO_DIR, 'radium.ico'), icoBuffer);

  console.log(
    JSON.stringify({
      svg: path.relative(ROOT, SVG_PATH),
      png512Bytes: png512.length,
      png256Bytes: png256.length,
      icoBytes: icoBuffer.length,
      icoSizes: ICO_SIZES,
    })
  );
}

buildIcons().catch((error) => {
  console.error(error);
  process.exit(1);
});
