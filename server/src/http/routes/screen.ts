import { getScreenAlerts, getScreenOverview } from '../../screen/service.ts'
import type { HttpContext } from '../auth.ts'
import { requireSession } from '../auth.ts'
import { sendJson } from '../io.ts'

// 大屏接口同样要求已登录的测试账号会话；未登录返回 401，由前端回退到演示数据或引导登录。
export async function handleScreenOverview(ctx: HttpContext) {
  const { actor } = await requireSession(ctx)
  sendJson(ctx.res, 200, await getScreenOverview(ctx.pool, Date.now(), actor))
}

export async function handleScreenAlerts(ctx: HttpContext) {
  await requireSession(ctx)
  sendJson(ctx.res, 200, await getScreenAlerts(ctx.pool))
}
