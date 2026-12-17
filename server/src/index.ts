import { applyTimezone, loadConfig, loadLocalEnv } from './config.ts'
import { createApiServer } from './http/server.ts'

async function main() {
  loadLocalEnv()
  const config = loadConfig()
  applyTimezone(config)
  const api = createApiServer(config)
  api.server.listen(config.port, config.host, () => {
    process.stdout.write(
      `阳光沐苗 API 已启动：http://${config.host}:${config.port} (${config.env})\n`
    )
  })

  let closing = false
  const shutdown = async (signal: string) => {
    if (closing) return
    closing = true
    process.stdout.write(`收到 ${signal}，正在关闭服务…\n`)
    try {
      await api.close()
    } catch (error) {
      process.stderr.write(`关闭服务失败：${error instanceof Error ? error.message : String(error)}\n`)
    } finally {
      process.exit(0)
    }
  }
  process.on('SIGTERM', () => void shutdown('SIGTERM'))
  process.on('SIGINT', () => void shutdown('SIGINT'))
}

main().catch((error) => {
  process.stderr.write(`启动失败：${error instanceof Error ? error.message : String(error)}\n`)
  process.exit(1)
})
