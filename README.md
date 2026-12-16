# 阳光沐苗智能管控应用 · 可视化大屏与业务管理

两个独立的 Vue 3 前端。根目录是以 `阳光沐苗.html` 为基准的大屏，静态稿仅用于对照；`admin/` 是单一管理员视角的业务后台。两端使用独立的演示数据，**后台修改不会改变大屏指标或流水**。未接入真实登录、服务端权限、接口或数据库，请勿录入真实人员信息。

## 运行后台

推荐 Node.js 24 和 Corepack。在独立终端运行：

```sh
cd admin
corepack pnpm install --frozen-lockfile
corepack pnpm dev
```

打开 <http://localhost:3006/admin/>，无需登录。右上角「可视化大屏」默认前往 `http://localhost:5173/`，需另行启动大屏；端口不同时可在 `admin/.env.development.local` 设置 `VITE_SCREEN_URL` 并重启后台。

- 预警处置：按业务维度、等级、状态和关键词筛选。高风险时限为 2 小时，其他为 24 小时。选择责任单位并填写说明后，可仅记进展，或按「待处置 → 处置中 → 已办结」推进；详情保留处置记录。
- 人员档案：停用不删除历史记录，停用人员不能关联到新预警或走访。启用状态与管控状态分开维护。
- 宣教活动、走访记录：可新增、编辑、查看和删除。活动区分场次与覆盖人次；走访区分去重人数与走访次数。各页统计随筛选条件变化。
- 后台数据保存在当前浏览器当前来源的 localStorage。右上角「管理员 → 恢复初始演示数据」会重置四个工作区。列表「重置」只清除筛选。

在 `admin/` 运行 `corepack pnpm test` 执行业务测试，`corepack pnpm build` 构建并检查类型。部署时将根目录 `dist/` 发布到 `/`，再将 `admin/dist/` 的内容发布到 `/admin/`。后台使用哈希路由，生产环境的大屏链接默认为 `/`。

后台基于 [Art Design Pro 免费版 f3aaf58](https://github.com/Daymychen/art-design-pro/tree/f3aaf58eec1a0e988f162352c33862327a484f95) 的 `clean:dev` 脚手架，保留 [MIT 许可](admin/LICENSE)。业务逻辑在 `admin/src/business/`，页面位于 `admin/src/views/business/`，菜单和路由见 `admin/src/router/routes/staticRoutes.ts`。术语见 [GLOSSARY.md](GLOSSARY.md)。

## 运行大屏

使用 Node.js 22.12+ 或 24 和 npm。在项目根目录执行以下命令，打开终端打印的本地地址。

```sh
npm ci
npm run dev
```

- `npm test` 运行指标、预警和查询数据测试。
- `npm run build` 生成 `dist/`，可部署到静态文件服务器。
- `npm run preview` 在本地检查构建产物。

## 对照原稿

建议以 1920 × 1080、浏览器缩放 100% 查看。其他宽高比下按较短边等比缩放并居中。中文字体取决于操作系统。

默认展示全部 19 条初始预警，右侧为防性侵指标。点击业务页签可联动筛选地图和流水，再点一次或点击流水标题旁的分类标签可恢复全部。默认每 7 秒模拟推送一条预警。点击数字可查看明细，点击地图点位或流水可查看预警详情。

| 示例地址 | 效果 |
| --- | --- |
| `/?noanim` | 关闭动画和自动推送，时钟继续更新 |
| `/?noanim&mapf=crime` | 直接查看防犯罪。可选 `all`、`sex`、`crime`、`sui`、`other` |
| `/?noanim&mapdemo` | 打开首条预警详情 |
| `/?noanim&maptoast` | 展示新预警提示 |
| `/?noanim&dmdemo=basic.local&dmq=王%7C2%7C1` | 打开人员明细，查询条件按 `关键词\|性别序号\|状态序号` 传入 |
| `/?noanim&helptip=totalWcn` | 打开统计口径说明 |

明细延用静态稿的演示规则。未筛选时每页生成 10 行，末页也会填满。查询在独立的 60 条模拟样本内执行，因此筛选结果和指标总数不一定对应。

## 复用与维护

- `src/App.vue` 使用 [v-scale-screen](https://github.com/Alfred-Skyblue/v-scale-screen) 2.3.0 适配大屏，负责页面状态和弹窗切换。
- `src/components/` 包含概览、业务面板、地图流水、图表及弹窗。`src/dashboard.css` 延用原稿样式。
- `src/map.js` 使用 [Leaflet](https://leafletjs.com/) 1.9.4 展示县界、乡镇、预警点位及在线底图。
- `src/components/LineChart.vue` 按需加载 [Apache ECharts](https://echarts.apache.org/) 5.5.0。
- `src/data/` 集中维护指标数值、统计口径、县界坐标、预警和明细样本。

运行时不需要外部脚本 CDN。卫星影像和路网沿用原稿的高德在线瓦片地址，浏览器需能访问 `webst01` 至 `webst04.is.autonavi.com`。断网时仍可查看本地县界、点位、流水和统计面板。正式部署前请确认底图服务授权与可用性。
