import {
  executeCommand,
  getBootstrap,
  previewQuestionnaireImport
} from '../../business/service.ts'
import type { HttpContext } from '../auth.ts'
import { requireSession, verifyCsrf } from '../auth.ts'
import { readJsonBody, sendJson } from '../io.ts'

export async function handleBootstrap(ctx: HttpContext) {
  const session = await requireSession(ctx)
  const projection = await getBootstrap(ctx.pool, ctx.config, session.actor)
  sendJson(ctx.res, 200, projection)
}

export async function handleCommands(ctx: HttpContext) {
  const session = await requireSession(ctx)
  verifyCsrf(ctx, session)
  const body = await readJsonBody(ctx.req, ctx.config.bodyLimitBytes)
  const result = await executeCommand(ctx.pool, ctx.config, session.actor, body)
  sendJson(ctx.res, 200, result)
}

export async function handleQuestionnaireImportPreview(ctx: HttpContext) {
  const session = await requireSession(ctx)
  verifyCsrf(ctx, session)
  const body = await readJsonBody(ctx.req, ctx.config.bodyLimitBytes)
  const result = await previewQuestionnaireImport(ctx.pool, session.actor, body)
  sendJson(ctx.res, 200, result)
}
