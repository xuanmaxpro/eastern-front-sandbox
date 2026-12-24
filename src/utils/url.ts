/** 生成兼容 `base: './'` 的本地静态资源地址（仅用于 GeoJSON 底图）。 */
export function assetUrl(path: string): string {
  return new URL(`${import.meta.env.BASE_URL}${path.replace(/^\/+/, '')}`, document.baseURI).href;
}
