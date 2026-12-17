<script setup lang="ts">
  import { Plus, Refresh, Search } from '@element-plus/icons-vue'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import {
    ApiError,
    createAccountApi,
    fetchAccountsApi,
    resetAccountPasswordApi,
    updateAccountActiveApi
  } from '@/api/business'
  import type { AdminAccount } from '@/api/business'
  import { useBusiness } from '@/business/store'
  import { useAuthStore } from '@/store/modules/auth'
  import { roleLabels } from '@/business/workflow'
  import type { Role } from '@/business/workflow'

  const store = useBusiness()
  const auth = useAuthStore()
  const accounts = ref<AdminAccount[]>([])
  const loading = ref(false)
  const errorMessage = ref('')
  const query = ref('')
  const activeFilter = ref<'' | 'active' | 'inactive'>('')
  const busyId = ref<number | null>(null)

  const createOpen = ref(false)
  const creating = ref(false)
  const createError = ref('')
  const createForm = ref({ staffId: '', username: '', password: '', confirm: '' })

  const resetOpen = ref(false)
  const resetting = ref(false)
  const resetError = ref('')
  const resetTarget = ref<AdminAccount | null>(null)
  const resetForm = ref({ password: '', confirm: '' })

  const passwordHint = '至少 12 位，需包含大小写字母、数字、符号中的至少三类，且不能与用户名相同'

  function messageOf(error: unknown, fallback: string) {
    return error instanceof Error && error.message ? error.message : fallback
  }

  function handleAuthError(error: unknown) {
    if (error instanceof ApiError && error.status === 401) {
      auth.expire()
      return true
    }
    return false
  }

  function formatTime(value: string | null | undefined) {
    if (!value) return '—'
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return value
    return date.toLocaleString('zh-CN', { hour12: false })
  }

  function roleLabel(role: Role) {
    return roleLabels[role] ?? role
  }

  function roleTagType(role: Role): 'danger' | 'warning' | 'primary' {
    if (role === 'platform_admin') return 'danger'
    if (role === 'unit_admin') return 'warning'
    return 'primary'
  }

  function usernameError(username: string) {
    if (!/^[a-z0-9][a-z0-9._-]{2,63}$/.test(username)) {
      return '用户名需为 3-64 位小写字母、数字、点、下划线或连字符'
    }
    return ''
  }

  function passwordError(password: string, username: string) {
    if (!password) return '请输入密码'
    if (password.length < 12) return '密码长度至少 12 位'
    if (password.length > 256) return '密码长度不能超过 256 位'
    if (username && password.toLowerCase() === username.toLowerCase()) {
      return '密码不能与用户名相同'
    }
    const classes = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((re) =>
      re.test(password)
    ).length
    if (classes < 3) return '密码需包含大小写字母、数字、符号中的至少三类'
    return ''
  }

  const filtered = computed(() => {
    const needle = query.value.trim().toLowerCase()
    return accounts.value.filter((account) => {
      if (activeFilter.value === 'active' && !account.active) return false
      if (activeFilter.value === 'inactive' && account.active) return false
      if (!needle) return true
      const fields = [
        account.username,
        account.displayName,
        account.staffId,
        roleLabel(account.role),
        account.unit ?? '平台'
      ]
      return fields.join(' ').toLowerCase().includes(needle)
    })
  })

  const counts = computed(() => ({
    total: accounts.value.length,
    active: accounts.value.filter((account) => account.active).length,
    inactive: accounts.value.filter((account) => !account.active).length
  }))

  const staffOptions = computed(() => {
    const used = new Set(accounts.value.map((account) => account.staffId))
    return store.staff
      .filter((member) => !used.has(member.id))
      .map((member) => ({
        id: member.id,
        label: `${roleLabel(member.role)} · ${member.name}${
          member.unit ? ` · ${member.unit}` : ''
        }（${member.id}）`
      }))
  })

  async function loadAccounts(silent = false) {
    if (!store.isPlatform) return
    if (!silent) loading.value = true
    errorMessage.value = ''
    try {
      accounts.value = await fetchAccountsApi()
    } catch (error) {
      if (handleAuthError(error)) return
      const message = messageOf(error, '无法加载测试账号')
      errorMessage.value = message
      if (!silent) ElMessage.error(message)
    } finally {
      loading.value = false
    }
  }

  async function toggleActive(account: AdminAccount) {
    if (account.staffId === store.actor.id) {
      ElMessage.warning('不能停用当前登录账号')
      return
    }
    const next = !account.active
    const yes = await ElMessageBox.confirm(
      next
        ? '启用后该账号可以重新登录共享演示环境。'
        : '停用后该账号将无法登录，现有会话会立即失效。',
      `${next ? '启用' : '停用'}账号「${account.username}」？`,
      {
        confirmButtonText: next ? '确认启用' : '确认停用',
        cancelButtonText: '取消',
        type: 'warning'
      }
    ).catch(() => false)
    if (!yes) return
    busyId.value = account.id
    try {
      const updated = await updateAccountActiveApi(account.id, next)
      const index = accounts.value.findIndex((item) => item.id === updated.id)
      if (index >= 0) accounts.value[index] = updated
      ElMessage.success(next ? '已启用账号' : '已停用账号')
    } catch (error) {
      if (handleAuthError(error)) return
      ElMessage.error(messageOf(error, '更新账号状态失败'))
    } finally {
      busyId.value = null
    }
  }

  function openReset(account: AdminAccount) {
    resetTarget.value = account
    resetForm.value = { password: '', confirm: '' }
    resetError.value = ''
    resetOpen.value = true
  }

  async function submitReset() {
    if (resetting.value) return
    const target = resetTarget.value
    if (!target) return
    const problem =
      passwordError(resetForm.value.password, target.username) ||
      (resetForm.value.password !== resetForm.value.confirm ? '两次输入的密码不一致' : '')
    if (problem) {
      resetError.value = problem
      return
    }
    resetting.value = true
    resetError.value = ''
    const resettingSelf = target.staffId === store.actor.id
    try {
      await resetAccountPasswordApi(target.id, resetForm.value.password)
      resetOpen.value = false
      if (resettingSelf) {
        await store.logout()
        ElMessage.success('密码已重置，请使用新密码重新登录')
      } else {
        ElMessage.success('密码已重置，该账号现有会话已失效，请通知用户重新登录')
      }
    } catch (error) {
      if (handleAuthError(error)) return
      resetError.value = messageOf(error, '重置密码失败')
    } finally {
      resetting.value = false
    }
  }

  function openCreate() {
    createForm.value = { staffId: '', username: '', password: '', confirm: '' }
    createError.value = ''
    createOpen.value = true
  }

  async function submitCreate() {
    if (creating.value) return
    const form = createForm.value
    const username = form.username.trim().toLowerCase()
    const problem =
      (!form.staffId ? '请选择人员目录中的账号归属人员' : '') ||
      usernameError(username) ||
      passwordError(form.password, username) ||
      (form.password !== form.confirm ? '两次输入的密码不一致' : '')
    if (problem) {
      createError.value = problem
      return
    }
    creating.value = true
    createError.value = ''
    try {
      const account = await createAccountApi({
        staffId: form.staffId,
        username,
        password: form.password
      })
      accounts.value = [...accounts.value, account].sort((a, b) => a.id - b.id)
      ElMessage.success(`已创建账号「${account.username}」`)
      createOpen.value = false
    } catch (error) {
      if (handleAuthError(error)) return
      createError.value = messageOf(error, '创建账号失败')
    } finally {
      creating.value = false
    }
  }

  watch(
    () => store.isPlatform,
    (isPlatform) => {
      if (isPlatform) void loadAccounts()
    },
    { immediate: true }
  )
</script>

<template>
  <section class="workspace">
    <div class="heading">
      <div>
        <h1>测试账号</h1>
        <p class="sub">
          预置平台管理员、分管单位管理员和责任人账号，不开放注册。平台管理员可启停账号、重置密码，或在人员目录基础上预建账号；账号与人员目录绑定，权限仍由服务端角色和单位范围校验。
        </p>
      </div>
      <div class="heading-actions">
        <ElButton :icon="Refresh" :loading="loading" @click="loadAccounts()">刷新</ElButton>
        <ElButton type="primary" :icon="Plus" :disabled="!store.isPlatform" @click="openCreate"
          >新增账号</ElButton
        >
      </div>
    </div>

    <ElAlert
      v-if="!store.isPlatform"
      title="仅平台管理员可以管理测试账号。"
      type="warning"
      :closable="false"
    />

    <template v-else>
      <ElAlert
        v-if="errorMessage"
        :title="`${errorMessage}，请稍后重试。`"
        type="error"
        :closable="false"
        show-icon
      >
        <template #default>
          <ElButton link type="primary" :loading="loading" @click="loadAccounts()">重新加载</ElButton>
        </template>
      </ElAlert>

      <div class="page-content ledger">
        <div class="filters">
          <ElInput
            v-model="query"
            placeholder="搜索用户名、姓名、人员编号、角色或单位"
            aria-label="搜索账号"
            clearable
            :prefix-icon="Search"
          />
          <ElSelect v-model="activeFilter" aria-label="账号状态" clearable placeholder="全部状态">
            <ElOption value="active" label="已启用" />
            <ElOption value="inactive" label="已停用" />
          </ElSelect>
          <span class="summary" aria-live="polite">
            共 {{ counts.total }} 个账号，启用 {{ counts.active }}，停用 {{ counts.inactive }}
          </span>
        </div>

        <ElTable
          :data="filtered"
          row-key="id"
          :border="false"
          :stripe="false"
          :empty-text="loading ? '正在加载账号…' : '暂无符合条件的测试账号'"
        >
          <ElTableColumn label="用户名 / 人员编号" min-width="176">
            <template #default="{ row }">
              <strong>{{ row.username }}</strong>
              <small>{{ row.staffId }}</small>
            </template>
          </ElTableColumn>
          <ElTableColumn label="姓名 / 角色" min-width="186">
            <template #default="{ row }">
              {{ row.displayName }}
              <small>
                <ElTag :type="roleTagType(row.role)" effect="light" size="small">{{
                  roleLabel(row.role)
                }}</ElTag>
              </small>
            </template>
          </ElTableColumn>
          <ElTableColumn label="所属单位" min-width="130">
            <template #default="{ row }">{{ row.role === 'platform_admin' ? '平台' : row.unit }}</template>
          </ElTableColumn>
          <ElTableColumn label="状态" width="92">
            <template #default="{ row }">
              <ElTag :type="row.active ? 'success' : 'info'" effect="light" size="small">{{
                row.active ? '已启用' : '已停用'
              }}</ElTag>
            </template>
          </ElTableColumn>
          <ElTableColumn label="最近登录" min-width="168">
            <template #default="{ row }">{{ formatTime(row.lastLoginAt) }}</template>
          </ElTableColumn>
          <ElTableColumn label="创建时间" min-width="168">
            <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
          </ElTableColumn>
          <ElTableColumn label="操作" min-width="150" fixed="right" align="right">
            <template #default="{ row }">
              <ElButton
                link
                :type="row.active ? 'danger' : 'primary'"
                :loading="busyId === row.id"
                :disabled="row.staffId === store.actor.id"
                :title="row.staffId === store.actor.id ? '不能停用当前登录账号' : undefined"
                @click="toggleActive(row)"
                >{{ row.active ? '停用' : '启用' }}</ElButton
              >
              <ElButton link type="primary" @click="openReset(row)">重置密码</ElButton>
            </template>
          </ElTableColumn>
        </ElTable>
      </div>
    </template>

    <ElDialog v-model="resetOpen" title="重置密码" width="min(92vw, 440px)">
      <ElForm v-if="resetTarget" label-position="top" @submit.prevent="submitReset">
        <p class="target">
          账号：<strong>{{ resetTarget.username }}</strong> · {{ resetTarget.displayName }}（{{
            roleLabel(resetTarget.role)
          }}）
        </p>
        <ElAlert
          title="重置后该账号的全部会话会立即失效（包括当前账号本次登录），需使用新密码重新登录。"
          type="info"
          :closable="false"
          class="dialog-alert"
        />
        <ElAlert
          v-if="resetError"
          :title="resetError"
          type="error"
          :closable="false"
          class="dialog-alert"
        />
        <ElFormItem label="新密码" required>
          <ElInput
            v-model="resetForm.password"
            type="password"
            show-password
            autocomplete="new-password"
            maxlength="256"
            placeholder="请输入新密码"
          />
        </ElFormItem>
        <ElFormItem label="确认新密码" required>
          <ElInput
            v-model="resetForm.confirm"
            type="password"
            show-password
            autocomplete="new-password"
            maxlength="256"
            placeholder="请再次输入新密码"
            @keyup.enter="submitReset"
          />
        </ElFormItem>
        <p class="hint">{{ passwordHint }}</p>
      </ElForm>
      <template #footer>
        <ElButton @click="resetOpen = false">取消</ElButton>
        <ElButton type="primary" :loading="resetting" @click="submitReset">确认重置</ElButton>
      </template>
    </ElDialog>

    <ElDialog v-model="createOpen" title="新增测试账号" width="min(92vw, 480px)">
      <ElForm label-position="top" @submit.prevent="submitCreate">
        <ElAlert
          v-if="createError"
          :title="createError"
          type="error"
          :closable="false"
          class="dialog-alert"
        />
        <ElFormItem label="绑定人员（人员目录）" required>
          <ElSelect
            v-model="createForm.staffId"
            filterable
            placeholder="选择尚未创建账号的人员"
            no-data-text="人员目录中的人员均已创建账号"
            style="width: 100%"
          >
            <ElOption
              v-for="member in staffOptions"
              :key="member.id"
              :value="member.id"
              :label="member.label"
            />
          </ElSelect>
        </ElFormItem>
        <ElFormItem label="用户名" required>
          <ElInput
            v-model.trim="createForm.username"
            maxlength="64"
            autocomplete="off"
            placeholder="3-64 位小写字母、数字、点、下划线或连字符"
          />
        </ElFormItem>
        <ElFormItem label="初始密码" required>
          <ElInput
            v-model="createForm.password"
            type="password"
            show-password
            autocomplete="new-password"
            maxlength="256"
            placeholder="请输入初始密码"
          />
        </ElFormItem>
        <ElFormItem label="确认初始密码" required>
          <ElInput
            v-model="createForm.confirm"
            type="password"
            show-password
            autocomplete="new-password"
            maxlength="256"
            placeholder="请再次输入初始密码"
            @keyup.enter="submitCreate"
          />
        </ElFormItem>
        <p class="hint">{{ passwordHint }}</p>
      </ElForm>
      <template #footer>
        <ElButton @click="createOpen = false">取消</ElButton>
        <ElButton type="primary" :loading="creating" @click="submitCreate">创建账号</ElButton>
      </template>
    </ElDialog>
  </section>
</template>

<style scoped>
  .workspace {
    font-variant-numeric: tabular-nums;
    padding: 22px 0 28px;
    color: var(--el-text-color-primary);
  }
  .heading,
  .heading-actions,
  .filters {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
  }
  .heading {
    justify-content: space-between;
    align-items: flex-start;
    margin-bottom: 18px;
  }
  .heading-actions {
    gap: 10px;
  }
  h1 {
    font-weight: 600;
    font-size: 23px;
  }
  .sub {
    margin-top: 4px;
    max-width: 780px;
    color: var(--el-text-color-regular);
    font-size: 13px;
    line-height: 1.7;
  }
  .ledger {
    margin-top: 14px;
    border: 1px solid var(--default-border);
  }
  .filters {
    margin-bottom: 12px;
  }
  .filters .el-input {
    width: min(360px, 100%);
  }
  .filters .el-select {
    width: 150px;
  }
  .summary {
    color: var(--el-text-color-regular);
    font-size: 13px;
  }
  small {
    display: block;
    margin-top: 3px;
    color: var(--el-text-color-regular);
    font-size: 12px;
    line-height: 19px;
  }
  .target {
    margin: 0 0 12px;
    font-size: 14px;
  }
  .dialog-alert {
    margin-bottom: 14px;
  }
  .hint {
    margin: 0;
    padding: 10px 12px;
    color: var(--el-text-color-regular);
    font-size: 12px;
    line-height: 1.7;
    background: var(--el-fill-color-light);
    border-radius: 6px;
  }
  :deep(.el-table td.el-table__cell) {
    padding-block: 11px;
  }
  :deep(.el-table th.el-table__cell) {
    color: var(--el-text-color-regular);
    font-weight: 500;
  }
  @media (max-width: 720px) {
    .workspace {
      padding-top: 15px;
    }
    h1 {
      font-size: 20px;
    }
    .heading {
      flex-direction: column;
    }
    .filters .el-input {
      width: 100%;
    }
    .filters .el-select {
      width: calc(50% - 4px);
    }
    .ledger.page-content {
      padding: 12px !important;
    }
  }
</style>
