<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef } from 'vue'
import { canUseForm, createMobileClient, parseTime } from './client'
import type { Draft, FormKind } from './client'
import type { TaskView } from '../../server/src/domain/workflow'

// 用快照通知 Vue；客户端状态同时可在无 DOM 环境中验证。
const client = createMobileClient({
  fetch: window.fetch.bind(window),
  storage: {
    get length() { return window.localStorage.length },
    key: i => window.localStorage.key(i), getItem: key => window.localStorage.getItem(key),
    setItem: (key, value) => window.localStorage.setItem(key, value), removeItem: key => window.localStorage.removeItem(key)
  },
  changed: () => { view.value = { ...client.state }; savedDraftEntries.value = client.savedDrafts(); void nextTick(syncDraft) }
})
const view = shallowRef({ ...client.state })
const savedDraftEntries = ref(client.savedDrafts())
const route = ref(window.location.hash)
const activeState = ref('办理中')
const search = ref('')
const username = ref('')
const password = ref('')
const draft = ref<Draft>({})
const logoutPrompt = ref(false)
const connectionOffline = ref(!navigator.onLine)
const now = ref(Date.now())
const heading = ref<HTMLElement | null>(null)
const kinds: Record<FormKind, string> = { submitResponse: '提交反馈', requestExtension: '申请延期', addFollowUp: '追加跟进' }
const states = ['办理中', '待审核', '已办结', '已撤销']
const currentId = computed(() => {
  try { return decodeURIComponent(route.value.match(/^#\/tasks\/([^/]+)/)?.[1] || '') } catch { return '' }
})
const currentTask = computed(() => view.value.tasks.find(task => task.id === currentId.value))
const routeKind = computed(() => route.value.split('/')[3] as FormKind | undefined)
const formVisible = computed(() => Boolean(view.value.form && currentTask.value && routeKind.value))
const tasks = computed(() => view.value.tasks
  .filter(task => task.state === activeState.value && task.title.toLocaleLowerCase().includes(search.value.trim().toLocaleLowerCase()))
  .sort((a, b) => activeState.value === '办理中' ? parseTime(a.dueDate) - parseTime(b.dueDate) : parseTime(b.updatedAt) - parseTime(a.updatedAt)))
const returnedReview = computed(() => latestReturn(currentTask.value))
function latestReturn(task: TaskView | undefined) {
  if (task?.state !== '办理中') return null
  const response = task.responses.at(-1)
  return response?.review?.decision === '退回' ? response.review : null
}
function urgency(task: TaskView) {
  if (!['办理中', '待审核'].includes(task.state)) return ''
  const hours = (parseTime(task.dueDate) - now.value) / 3600000
  return hours < 0 ? '已逾期' : hours <= 24 ? '即将到期' : ''
}
function formatTime(time: string) { return time.replace('T', ' ').slice(0, 16) }
function syncDraft() { draft.value = { ...client.state.form?.draft } }
function saveDraft() { client.saveDraft({ ...draft.value }) }
function navigate(path: string) { window.location.hash = path }
function detailPath(id: string) { return `/tasks/${encodeURIComponent(id)}` }
function canOpenDraft(taskId: string, kind: FormKind) {
  const task = view.value.tasks.find(item => item.id === taskId)
  return Boolean(task && canUseForm(task, kind))
}
function openTask(task: TaskView) { client.state.message = ''; navigate(detailPath(task.id)) }
function openForm(kind: FormKind) { if (currentTask.value) navigate(`${detailPath(currentTask.value.id)}/${kind}`) }
function syncRoute() {
  route.value = window.location.hash
  if (client.state.busy) return
  const kind = routeKind.value
  const task = currentTask.value
  if (task && kind && kinds[kind]) {
    if (!client.state.form || client.state.form.taskId !== task.id || client.state.form.kind !== kind) client.openForm(task.id, kind)
  } else if (client.state.form) client.closeForm()
  syncDraft()
  void nextTick(() => { heading.value?.focus(); window.scrollTo(0, 0) })
}
async function login() {
  if (await client.login(username.value.trim(), password.value)) { password.value = ''; syncRoute() }
}
async function submit() {
  const id = currentTask.value?.id
  if (await client.submit()) navigate(id ? detailPath(id) : '/')
}
async function refresh() { await client.refresh(); syncRoute() }
async function logout() {
  await client.logout(); logoutPrompt.value = false
  if (!client.state.actor) { password.value = ''; navigate('/') }
}
function leaveForm() { if (!view.value.busy) navigate(detailPath(currentId.value)) }
function discard() { client.discardDraft(); navigate(detailPath(currentId.value)) }
function visibilityChanged() { connectionOffline.value = !navigator.onLine; if (!document.hidden && navigator.onLine) { now.value = Date.now(); void refresh() } }
function connectionChanged() { connectionOffline.value = !navigator.onLine; if (navigator.onLine && !document.hidden) void refresh() }
let timer: ReturnType<typeof setInterval>
onMounted(async () => {
  window.addEventListener('hashchange', syncRoute)
  document.addEventListener('visibilitychange', visibilityChanged)
  window.addEventListener('online', connectionChanged)
  window.addEventListener('offline', connectionChanged)
  timer = setInterval(() => { if (!document.hidden) { now.value = Date.now(); void client.refresh() } }, 10000)
  await client.restore(); syncRoute()
})
onUnmounted(() => {
  clearInterval(timer); window.removeEventListener('hashchange', syncRoute)
  document.removeEventListener('visibilitychange', visibilityChanged); window.removeEventListener('online', connectionChanged); window.removeEventListener('offline', connectionChanged)
})
</script>

<template>
  <div class="app-shell">
    <header class="brand-bar">
      <a class="brand" href="#/" aria-label="阳光沐苗，我的任务">
        <svg class="brand-mark" viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M16 28V16M16 21C7 22 5 17 5 11c7-1 11 3 11 10Zm0-5C16 8 21 5 28 6c0 7-5 11-12 10Z" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M8 4V1M2 8H0M4 3 2 1" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
        <span>阳光沐苗</span>
      </a>
      <span class="brand-context">责任人工作台</span>
    </header>
    <div class="demo-notice">共享演示 · 仅使用合成数据</div>

    <main v-if="!view.ready" class="center-state" aria-busy="true"><span class="spinner" aria-hidden="true"></span><h1>正在恢复登录状态</h1><p>请稍候</p></main>

    <main v-else-if="!view.actor" class="login-page">
      <div class="login-heading"><h1 ref="heading" tabindex="-1">登录，开始办理</h1><p>使用已分配的责任人账号查看和办理任务</p></div>
      <div v-if="view.error" class="notice error" role="alert">{{ view.error }}</div>
      <form class="login-form" @submit.prevent="login">
        <label for="username">账号</label><input id="username" v-model="username" name="username" autocomplete="username" autocapitalize="none" :spellcheck="false" required placeholder="请输入账号" :disabled="view.busy" />
        <label for="password">密码</label><input id="password" v-model="password" name="password" type="password" autocomplete="current-password" required placeholder="请输入密码" :disabled="view.busy" />
        <button class="primary" type="submit" :disabled="view.busy">{{ view.busy ? '正在登录…' : '登录' }}</button>
      </form>
      <p class="login-help">账号或密码有问题，请联系平台管理员。</p>
      <p class="privacy-note">请勿录入真实未成年人信息。</p>
    </main>

    <main v-else-if="view.actor.role !== 'responsible'" class="center-state">
      <h1 ref="heading" tabindex="-1">请使用业务后台</h1><p>{{ view.actor.name }}，手机端目前仅提供责任人任务办理。</p>
      <a class="primary button-link" href="/admin/">进入业务后台</a><button class="text-button" :disabled="view.busy" @click="logout">退出当前账号</button>
      <p v-if="view.error" role="alert" class="notice error">{{ view.error }}</p>
    </main>

    <template v-else>
      <div v-if="connectionOffline" class="notice warning" role="status">当前网络不可用。已填写内容保存在本机，重新联网后请手动刷新任务或重试提交。</div>
      <div v-if="view.error" class="notice error" role="alert">{{ view.error }}</div>
      <div v-if="view.message" class="notice success" role="status">{{ view.message }}</div>
      <div v-if="view.storageWarning" class="notice warning" role="status">{{ view.storageWarning }}</div>
      <main v-if="!view.loaded" class="center-state" :aria-busy="view.syncing"><h1>暂时无法读取任务</h1><p>请检查网络后重新加载。</p><button class="primary" :disabled="view.syncing" @click="refresh">{{ view.syncing ? '正在加载…' : '重新加载' }}</button><button class="text-button" :disabled="view.busy" @click="logout">退出登录</button></main>

      <main v-else-if="!currentId" class="task-page">
        <div class="page-heading"><div><h1 ref="heading" tabindex="-1">我的任务</h1><p>{{ view.actor.name }}<span class="dot">·</span>{{ view.actor.unit || '责任人' }}</p></div><button class="icon-button" aria-label="刷新任务" :disabled="view.syncing || view.busy" @click="refresh"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5M6 7a7 7 0 0 1 12-1l2 3M4 15l2 3a7 7 0 0 0 12-1" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button></div>
        <nav class="state-tabs" aria-label="任务状态"><button v-for="state in states" :key="state" :class="{ active: activeState === state }" :aria-pressed="activeState === state" @click="activeState = state">{{ state }}<span>{{ view.tasks.filter(task => task.state === state).length }}</span></button></nav>
        <label class="search-field"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" stroke="currentColor" stroke-width="1.8"/><path d="m16 16 5 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg><input v-model="search" type="search" aria-label="搜索任务标题" placeholder="搜索任务标题" /></label>
        <div class="list-caption"><span>{{ search ? `找到 ${tasks.length} 项任务` : `共 ${tasks.length} 项任务` }}</span><span>{{ activeState === '办理中' ? '按截止时间排序' : '按更新时间排序' }}</span></div>
        <section v-if="savedDraftEntries.length" class="saved-drafts"><h2>未提交内容</h2><div v-for="saved in savedDraftEntries" :key="`${saved.taskId}:${saved.kind}`" class="saved-draft-row"><button v-if="canOpenDraft(saved.taskId, saved.kind)" class="saved-draft-link" @click="navigate(`${detailPath(saved.taskId)}/${saved.kind}`)">{{ kinds[saved.kind] }} · {{ view.tasks.find(task => task.id === saved.taskId)?.title || saved.taskId }}</button><span v-else class="saved-draft-unavailable">{{ kinds[saved.kind] }} · {{ view.tasks.find(task => task.id === saved.taskId)?.title || saved.taskId }} · {{ view.tasks.some(task => task.id === saved.taskId) ? '任务状态已变化，无法继续此操作' : '任务已不可查看' }}，草稿仍保存在此浏览器</span><button class="text-button" :disabled="view.busy" @click="client.discardSavedDraft(saved.taskId, saved.kind)">清除</button></div></section>
        <div v-if="tasks.length" class="task-list"><button v-for="task in tasks" :key="task.id" class="task-row" @click="openTask(task)">
          <div class="task-row-top"><span class="task-number">{{ task.id }}</span><span class="status" :class="{ completed: task.state === '已办结' }">{{ task.state }}</span><span v-if="latestReturn(task)" class="status returned">审核退回</span><span v-if="urgency(task)" class="status" :class="urgency(task) === '已逾期' ? 'overdue' : 'upcoming'">{{ urgency(task) }}</span><span v-if="client.savedDraftKinds(task.id).length" class="status draft-status">有未提交内容</span></div>
          <h2>{{ task.title }}</h2><p class="task-summary">{{ latestReturn(task)?.comment || task.requirements }}</p>
          <div class="task-row-bottom"><span :class="{ 'due-warning': urgency(task) === '已逾期' }">截止 {{ formatTime(task.dueDate) }}</span><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m9 5 7 7-7 7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
        </button></div>
        <div v-else class="empty-state"><h2>{{ search ? '没有找到相关任务' : `暂无${activeState}任务` }}</h2><p>{{ search ? '试试其他标题关键词，或清空搜索。' : '任务状态更新后会显示在这里。' }}</p><button v-if="search" class="text-button" @click="search = ''">清空搜索</button></div>
        <footer class="account-footer"><span>任务状态每 10 秒同步</span><button class="text-button" @click="logoutPrompt = !logoutPrompt">退出登录</button></footer>
        <div v-if="logoutPrompt" class="logout-confirm"><p>退出登录将清除本账号在此浏览器的未提交内容。</p><div class="inline-actions"><button class="secondary" @click="logoutPrompt = false">继续使用</button><button class="primary" :disabled="view.busy" @click="logout">{{ view.busy ? '正在退出…' : '确认退出' }}</button></div></div>
      </main>

      <main v-else-if="!currentTask" class="center-state"><h1 ref="heading" tabindex="-1">任务已不可查看</h1><p>任务可能已改派，或当前账号无权查看。未提交内容仍安全保留在此浏览器；如任务之后重新指派给你，可从原入口打开草稿继续办理。</p><button class="primary" :disabled="view.syncing" @click="refresh">{{ view.syncing ? '正在刷新…' : '刷新任务状态' }}</button><a class="button-link inline-link" href="#/">返回我的任务</a></main>

      <main v-else-if="formVisible && view.form" class="form-page">
        <button class="back-button" :disabled="view.busy" @click="leaveForm">‹ 返回任务详情</button>
        <h1 ref="heading" tabindex="-1">{{ kinds[view.form.kind] }}</h1><p class="form-task-title">{{ currentTask.title }}</p>
        <p class="form-help">{{ view.form.kind === 'submitResponse' ? '提交后由分管单位管理员审核，审核通过后任务办结。' : view.form.kind === 'requestExtension' ? `当前截止时间：${formatTime(currentTask.dueDate)}。审批通过后生效。` : '补充后续进展，任务仍保持已办结。' }}</p>
        <div v-if="returnedReview" class="notice warning"><strong>审核退回意见</strong><p>{{ returnedReview.comment }}</p></div>
        <form class="business-form" @submit.prevent="submit">
          <template v-if="view.form.kind === 'submitResponse'">
            <label for="explanation">办理说明 <span class="required">必填</span></label><textarea id="explanation" v-model="draft.explanation" rows="6" maxlength="500" required placeholder="请说明已开展的工作和办理情况" :disabled="view.busy" @input="saveDraft"></textarea><span class="field-hint">{{ draft.explanation?.length || 0 }}/500</span>
            <fieldset :disabled="view.busy"><legend>办理结果 <span class="required">必填</span></legend><label v-for="result in ['已完成', '无法完成', '不适用']" :key="result" class="radio-option"><input v-model="draft.result" type="radio" name="result" :value="result" required @change="saveDraft" />{{ result }}</label></fieldset>
            <template v-if="draft.result && draft.result !== '已完成'"><label for="reason">原因 <span class="required">必填</span></label><textarea id="reason" v-model="draft.reason" rows="4" maxlength="300" required :disabled="view.busy" placeholder="请说明无法完成或不适用的原因" @input="saveDraft"></textarea></template>
          </template>
          <template v-else-if="view.form.kind === 'requestExtension'"><label for="dueDate">申请截止时间 <span class="required">必填</span></label><input id="dueDate" v-model="draft.proposedDueDate" type="datetime-local" required :disabled="view.busy" @input="saveDraft" /><label for="extensionReason">延期原因 <span class="required">必填</span></label><textarea id="extensionReason" v-model="draft.reason" rows="6" maxlength="500" required :disabled="view.busy" placeholder="请说明延期原因及后续安排" @input="saveDraft"></textarea></template>
          <template v-else><label for="note">后续进展 <span class="required">必填</span></label><textarea id="note" v-model="draft.note" rows="8" maxlength="1000" required :disabled="view.busy" placeholder="请填写本次跟进情况" @input="saveDraft"></textarea></template>
          <p class="draft-hint">未提交内容仅在此浏览器临时保存，退出登录后清除。</p>
          <div v-if="view.form.uncertain" class="notice warning"><strong>请先核对提交结果</strong><p>上次请求的结果未确认。请返回任务详情刷新并检查办理记录，避免重复提交。</p><button class="text-button" :disabled="view.syncing" @click="refresh">{{ view.syncing ? '正在核对…' : '刷新最新任务与办理记录' }}</button><button class="text-button" :disabled="view.syncing || view.form.verifiedRevision !== view.revision" @click="client.confirmUncertainReviewed">{{ view.form.verifiedRevision === view.revision ? '已核对记录，允许重试' : '刷新成功后可确认重试' }}</button></div>
          <p v-if="!canUseForm(currentTask, view.form.kind)" class="notice warning">任务状态或权限已变化，当前无法提交。输入仍已保留。</p>
          <div class="form-actions"><button class="primary" type="submit" :disabled="view.busy || view.form.uncertain || !canUseForm(currentTask, view.form.kind)">{{ view.busy ? '正在提交…' : kinds[view.form.kind] }}</button><button class="secondary" type="button" :disabled="view.busy" @click="leaveForm">保存并返回</button></div>
          <details v-if="!view.busy" class="discard-section"><summary>清除未提交内容</summary><p>清除后无法恢复。若上次提交结果未确认，请先核对办理记录。</p><button type="button" class="danger-button" @click="discard">确认清除并返回</button></details>
        </form>
      </main>

      <main v-else class="detail-page">
        <a class="back-button" href="#/">‹ 我的任务</a>
        <div class="detail-meta"><span>{{ currentTask.id }}</span><span class="status" :class="{ completed: currentTask.state === '已办结' }">{{ currentTask.state }}</span></div>
        <h1 ref="heading" tabindex="-1">{{ currentTask.title }}</h1>
        <dl class="task-facts"><div><dt>责任单位</dt><dd>{{ currentTask.unit }}</dd></div><div><dt>责任人</dt><dd>{{ currentTask.assigneeName || view.actor.name }}</dd></div><div><dt>截止时间</dt><dd :class="{ 'due-warning': urgency(currentTask) === '已逾期' }">{{ formatTime(currentTask.dueDate) }} <span v-if="urgency(currentTask)">{{ urgency(currentTask) }}</span></dd></div></dl>
        <section class="detail-section"><h2>办理要求</h2><p class="preserve-lines">{{ currentTask.requirements }}</p></section>
        <div v-if="returnedReview" class="notice warning"><strong>审核退回，请补充后重新反馈</strong><p>{{ returnedReview.comment }}</p></div>
        <div v-if="currentTask.state === '待审核'" class="notice info">反馈已提交，等待分管单位管理员审核。</div>
        <div class="detail-actions"><button v-if="currentTask.permissions.canSubmitResponse" class="primary" @click="openForm('submitResponse')">{{ returnedReview ? '重新提交反馈' : '提交反馈' }}</button><button v-if="currentTask.permissions.canAddFollowUp" class="primary" @click="openForm('addFollowUp')">追加跟进</button><button v-if="currentTask.permissions.canRequestExtension" class="secondary" @click="openForm('requestExtension')">申请延期</button></div>
        <section v-if="currentTask.responses.length" class="detail-section"><h2>任务反馈</h2><article v-for="response in [...currentTask.responses].reverse()" :key="response.id" class="record"><div class="record-heading"><strong>{{ response.result }}</strong><time>{{ formatTime(response.at) }}</time></div><p class="preserve-lines">{{ response.explanation }}</p><p v-if="response.reason" class="preserve-lines">原因：{{ response.reason }}</p><p class="record-author">{{ response.operator.name }}</p><div v-if="response.review" class="review-result"><strong>审核{{ response.review.decision }}</strong><p v-if="response.review.comment" class="preserve-lines">{{ response.review.comment }}</p><p class="record-author">{{ response.review.operator.name }} · {{ formatTime(response.review.at) }}</p></div><p v-else class="record-author">等待审核</p></article></section>
        <section v-if="currentTask.requests.length" class="detail-section"><h2>任务变更申请</h2><article v-for="request in [...currentTask.requests].reverse()" :key="request.id" class="record"><div class="record-heading"><strong>{{ request.type }} · {{ request.status }}</strong><time>{{ formatTime(request.at) }}</time></div><p v-if="request.proposedDueDate">申请截止：{{ formatTime(request.proposedDueDate) }}</p><p class="preserve-lines">{{ request.reason }}</p><p class="record-author">{{ request.operator.name }}</p><div v-if="request.decision" class="review-result"><strong>{{ request.decision.decision }}</strong><p class="preserve-lines">{{ request.decision.reason }}</p><p class="record-author">{{ request.decision.operator.name }} · {{ formatTime(request.decision.at) }}</p></div></article></section>
        <section v-if="currentTask.followUps.length" class="detail-section"><h2>追加跟进</h2><article v-for="follow in [...currentTask.followUps].reverse()" :key="follow.id" class="record"><p class="preserve-lines">{{ follow.note }}</p><p class="record-author">{{ follow.operator.name }} · {{ formatTime(follow.at) }}</p></article></section>
        <section class="detail-section"><h2>任务办理记录</h2><ol class="history-list"><li v-for="item in [...currentTask.history].reverse()" :key="item.id"><div class="record-heading"><strong>{{ item.action }}</strong><time>{{ formatTime(item.at) }}</time></div><p>{{ item.operator.name }}<span v-if="item.onBehalf">（代办）</span></p><p v-if="item.note" class="preserve-lines">{{ item.note }}</p><p v-if="item.reason" class="preserve-lines">{{ item.reason }}</p><p v-if="item.comment" class="preserve-lines">{{ item.comment }}</p><p v-if="item.fromAssigneeName || item.toAssigneeName">责任人：{{ item.fromAssigneeName || '未指派' }} → {{ item.toAssigneeName || '未指派' }}</p><p v-if="item.fromUnit || item.toUnit">责任单位：{{ item.fromUnit }} → {{ item.toUnit }}</p><p v-if="item.afterDueDate">截止时间：{{ item.beforeDueDate ? formatTime(item.beforeDueDate) : '' }} → {{ formatTime(item.afterDueDate) }}</p></li></ol><p v-if="!currentTask.history.length" class="muted">暂无办理记录</p></section>
        <button class="secondary full-width" :disabled="view.syncing" @click="refresh">{{ view.syncing ? '正在刷新…' : '刷新任务状态' }}</button>
      </main>
    </template>
    <footer class="site-footer">松阳县未成年人保护工作平台</footer>
  </div>
</template>
