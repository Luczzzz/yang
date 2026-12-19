# 基础数据维护与导入中心

用户已确认完整范围和测试边界。实现基准：c5caa26d6b8c8ca9d6c16e01e3efa43ac0de4e01。

- 数据管理包含基础数据管理和导入中心，仅沿用平台管理员权限，不新增审批、发布或角色。
- 按现有大屏固定栏目维护所有缺少明确来源的数据，包括数值、预警/处置对数、历史趋势和地图点位；不做指标/图表/布局设计工具。
- 管理员可直接修改保存，自动记修改人和时间。已有业务自动统计的项目不可覆盖，将来有明确业务来源时由代码切换来源，人工值不可覆盖自动值。
- 大屏读取共享维护数据；人工汇总没有明细时提示“当前为人工维护的汇总数据，暂无明细”，不生成合成明细凑数。地图人工点位也不可冒充预警业务事件。
- 导入中心三类：大屏基础数据、问卷模板、问卷结果。均先校验预览后确认。基础数据及模板任一错误整批拒绝；问卷结果沿用有效行导入/重复跳过/错误报告。
- 问卷模板为题目与选项；结果为平台外填写的逐题答案，仅限重点人员。没有在线填写、评分、风险判断。
- 问卷管理保留版本、轮次、名单和结果查看，上传迁至导入中心。历史版本不覆盖。
- 保留现有登录/CSRF/revision 并发控制和演示合成数据边界；不做生产部署。
- 测试已确认：服务端读写和权限、后台入口及导入、大屏取数与明细；定期类型检查、单文件测试，最终全套测试和双轴审查。

## 实现接口约定

共用 `shared/screen-data.ts`（无框架依赖）：
- `screenFields`: `{ key: string, group: string, label: string, value: number, kind: 'count'|'latitude'|'longitude' }[]`，只列可手工编辑字段；包含 `analytics.<all|sex|sui|crime|other>.<growth.current|growth.previous|warn.warn|warn.handled|warn.previous>.<0..5>` 与 `map.points.<0..18>.<lat|lng>`。
- `ScreenDataState`: `{ values: Record<string, number>, updatedAt: string, updatedBy: {id:string,name:string}|null, batches: ScreenImportBatch[] }`。
- `emptyScreenData()` 返回空 values，无修改时间；有效默认值从 catalog 读取。
- `ScreenImportBatch`: `{id,type:'基础数据'|'问卷模板',fileName,importedAt,importedBy:{id,name},totalRows,importedCount,skippedCount,errorCount,versionId?}`。
- `previewScreenRows(rows)` 校验 `{key,value}[]`，返回 `{rows:[{row,key,label,value,status:'可导入'|'错误',message}],summary:{total,importable,errors}}`，未知key(含自动指标)、重复key、非法数值拒绝。

bootstrap/命令投影新增 `screenData`（非管理员返回空状态）。具名命令 `saveScreenData {input:{rows:{key,value}[]}}`、`importScreenData {input:{rows,fileName}}`；统一写 snapshot/revision。现有 `registerQuestionnaireVersion` 支持可选 `fileName` 并新增模板批次到 screenData.batches。
大屏 overview 新增 `manualData: {values: Record<string,number>, updatedAt} | null`，只返回已保存的人工值，不含操作者和导入历史；尚未保存的项目继续明确标为演示数据，业务自动字段不接受人工覆盖。
前端问卷上传组件复用 VersionDrawer（新增导入文件名）/ImportDrawer。路由 `/data-maintenance` 和 `/imports` 只限管理员；问卷页面跳转 `/imports?type=questionnaire-template` 或 `/imports?type=questionnaire-results&roundId=...`。
基础数据 XLSX 使用工作表“基础数据”，表头“项目编号、项目名称、数值”，编号稳定，名称仅提示，值按固定类型校验。
