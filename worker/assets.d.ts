declare module "*.bin" {
  const bytes: ArrayBuffer;
  export default bytes;
}
declare module "*glyphs.json" {
  const glyphs: Record<string, number[]>;
  export default glyphs;
}
