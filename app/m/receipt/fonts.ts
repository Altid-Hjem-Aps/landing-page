import { readFile } from 'node:fs/promises'
import path from 'node:path'
import spec from './fonts.json'

// The receipt picture's fonts (scripts/build-receipt-fonts.py): static DM Sans instances, one per
// weight and optical size, since Figma sets DM Sans's optical size to the text's size and Satori
// draws only static fonts, and Onest Regular and Medium.

export type Weight = 400 | 700
type OnestWeight = 400 | 500

const DIR = path.join(process.cwd(), 'app/m/receipt/fonts')

/** The optical size Figma draws DM Sans with at `size` px: the size itself, within the font's 9
 * to 40, to one decimal. */
const opsz = (size: number) => Math.min(40, Math.max(9, Math.round(size * 10) / 10))

const familyOf = (weight: Weight, o: number) => `dm-${weight}-${o}`

/** The family that draws DM Sans at `weight` and `size` CSS px. Throws when no instance was built
 * for it: a picture in another optical size would not be Figma's. */
export function dmSans(weight: Weight, size: number): string {
  const o = opsz(size)
  if (!spec.dmSans.some((f) => f.weight === weight && f.opsz === o))
    throw new Error(`receipt: no DM Sans ${weight} at optical size ${o}; add it to fonts.json and run scripts/build-receipt-fonts.py`)
  return familyOf(weight, o)
}

export const ONEST = 'onest-400'
export const ONEST_MEDIUM = 'onest-500'

type Font = { name: string; data: Buffer; weight: Weight | OnestWeight; style: 'normal' }

function weightOf(n: number): Weight {
  if (n !== 400 && n !== 700) throw new Error(`receipt: fonts.json has DM Sans weight ${n}, only 400 and 700 are drawn`)
  return n
}

function onestWeightOf(n: number, want: OnestWeight): OnestWeight {
  if (n !== want) throw new Error(`receipt: fonts.json has Onest weight ${n} where ${want} is drawn`)
  return want
}

let loaded: Promise<Font[]> | undefined

/** Every instance, read once per server. A failed read is not kept: the next picture reads again. */
export function receiptFonts(): Promise<Font[]> {
  loaded ??= Promise.all([
    ...spec.dmSans.map(async (f) => ({
      name: familyOf(weightOf(f.weight), f.opsz),
      data: await readFile(path.join(DIR, f.file)),
      weight: weightOf(f.weight),
      style: 'normal' as const,
    })),
    readFile(path.join(DIR, spec.onest.file)).then((data) => ({ name: ONEST, data, weight: onestWeightOf(spec.onest.weight, 400), style: 'normal' as const })),
    readFile(path.join(DIR, spec.onestMedium.file)).then((data) => ({
      name: ONEST_MEDIUM,
      data,
      weight: onestWeightOf(spec.onestMedium.weight, 500),
      style: 'normal' as const,
    })),
  ]).catch((error: unknown) => {
    loaded = undefined
    throw error
  })
  return loaded
}
