import type { Category } from '@/business/model'

/** 与大屏 src/data/alerts.js 中四类业务维度颜色保持一致 */
export const categoryColors: Record<Category, string> = {
  防性侵: '#b47cff',
  防犯罪: '#ffc53d',
  防自杀: '#ff6b8a',
  其他: '#36cfc9'
}
