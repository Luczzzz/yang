# 基础数据管理与导入中心

入口：后台「基础数据管理」(`/data-maintenance`) 与「导入中心」(`/imports`)，仅平台管理员可访问。问卷管理保留版本、轮次、名单、答案查看及作废，文件上传统一进入导入中心。

## 使用

- 基础数据按大屏现有栏目分组，直接修改、保存，无审核或发布流程。只提交发生变化的项目；并发冲突时保留草稿并提示确认重试。
- 下载当前基础数据表，修改数值后上传，在预览检查通过后确认导入。工作表“基础数据”，列“项目编号、项目名称、数值”，编号固定；任一错误整批不写入。
- 问卷模板使用工作表“题本”，列“题号、类型、标题、选项1…”；确认登记新版本，历史版本不覆盖。结果表使用“结果表”（兼容旧“作答表”），列“身份证号、填写时间、Q1…”。问卷在外部填写，平台仅导入重点人员逐题答案。
- 导入历史集中展示三类批次，问卷结果保留错误行报告。
- 大屏约 30 秒刷新；已保存项目标为人工维护，无真实明细时只显示说明。未保存项目仍明确标为演示。人工地图展示点位不关联业务预警；只有明确保存经纬度的点位才作为人工点位展示。

## API 与数据

`bootstrap` 和命令响应新增 `screenData: {values,updatedAt,updatedBy,batches}`；非管理员返回空状态。

通过原有 `POST /api/business/commands`，沿用会话、CSRF 和 `expectedRevision`：

- `saveScreenData {input:{rows:[{key,value}]}}`：修改固定项目。
- `importScreenData {input:{fileName,rows:[{key,value}]}}`：整批校验并追加批次。
- `registerQuestionnaireVersion` 的 `input` 新增可选 `fileName`，成功后记录模板导入批次。

`overview` 新增 `manualData: {values,updatedAt} | null`，仅包含已保存的数值，不返回修改人或导入历史。自动统计的 key 不在可编辑目录内，写入会被拒绝。目录及校验共用于 `shared/screen-data.ts`。

## 升级

先备份，再运行 `cd server && npm run migrate`，新增 `003_screen_data.sql`；随后启动新版本 API。服务端运行时需要仓库根目录的 `shared/`，部署必须同时保留 `server/` 与同级 `shared/`，不能只复制 `server/`。重建并发布后台和大屏；本次开发不自动部署。

业务 JSON 备份、恢复与演示重置均包含维护值及导入批次；旧备份没有该字段时继续兼容。地图底图、行政边界和图表布局不是管理员可配置的数据项。

## 验证

后台与服务端类型检查、后台及大屏构建、后台 82 项测试、大屏 17 项测试、服务端测试（含独立 MySQL 持久化/冲突回滚）及浏览器保存刷新检查。可选 MySQL 测试仅允许 `YM_TEST_DB_NAME=yang_test_*` 的独立数据库。
