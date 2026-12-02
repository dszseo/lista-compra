// Genera los iconos PNG de la PWA a partir de un SVG (cesta de la compra).
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const outDir = resolve(root, 'public/icons')
await mkdir(outDir, { recursive: true })

const BG = '#1f3321'
const FG = '#8fd49b'

// Cesta: asa, cuerpo trapezoidal y dos marcas de lista.
const cesta = (s) => `
  <g transform="translate(${256 - 170 * s} ${256 - 160 * s}) scale(${s})">
    <path d="M90 120 C90 40 250 40 250 120" fill="none" stroke="${FG}" stroke-width="26" stroke-linecap="round"/>
    <path d="M20 120h300l-36 190a20 20 0 0 1-20 16H76a20 20 0 0 1-20-16z" fill="${FG}"/>
    <path d="M110 200l28 28 60-60" fill="none" stroke="${BG}" stroke-width="26" stroke-linecap="round" stroke-linejoin="round"/>
  </g>`

const svgNormal = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="96" fill="${BG}"/>${cesta(1)}</svg>`
const svgMaskable = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="${BG}"/>${cesta(0.74)}</svg>`

async function png(svg, size, name) {
  const buf = await sharp(Buffer.from(svg)).resize(size, size).png().toBuffer()
  await writeFile(resolve(outDir, name), buf)
  console.log('  ✓', name)
}

console.log('Generando iconos en public/icons/ …')
await png(svgNormal, 192, 'icon-192.png')
await png(svgNormal, 512, 'icon-512.png')
await png(svgNormal, 180, 'apple-touch-icon.png')
await png(svgMaskable, 192, 'icon-maskable-192.png')
await png(svgMaskable, 512, 'icon-maskable-512.png')
await writeFile(resolve(root, 'public/favicon.svg'), svgNormal)
console.log('Hecho.')
