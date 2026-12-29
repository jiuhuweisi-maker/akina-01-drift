/**
 * 统一解析 public/ 静态资源相对路径，兼容根域名（/）与任意子路径托管（如 /akina-01-drift/）
 */
export function assetUrl(relPath) {
  const base = import.meta.env.BASE_URL || './';
  const cleanBase = base.endsWith('/') ? base : `${base}/`;
  const cleanPath = String(relPath || '').replace(/^\/+/, '');
  return `${cleanBase}${cleanPath}`;
}
