import sharp from 'sharp';

export async function validateHero(value: string) {
  const prefix = 'data:image/jpeg;base64,';
  if (!value.startsWith(prefix) || value.length > 6_000_000) throw Error('Invalid upload');
  const bytes = Buffer.from(value.slice(prefix.length), 'base64');
  const image = sharp(bytes, { limitInputPixels: 1400 * 900, failOn:'warning' });
  const info = await image.metadata();
  if (info.format !== 'jpeg' || info.width !== 1400 || info.height !== 900)
    throw Error('Invalid image size or format');
  return image.webp({ quality:90 }).toBuffer();
}
