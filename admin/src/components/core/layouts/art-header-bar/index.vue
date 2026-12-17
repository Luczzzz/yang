<template>
  <header class="business-header">
    <ElButton
      text
      :icon="settings.menuOpen ? Fold : Expand"
      aria-label="切换菜单"
      :aria-expanded="settings.menuOpen"
      @click="settings.setMenuOpen(!settings.menuOpen)"
    />
    <span class="scope">松阳县 · 业务管理</span>
    <span class="demo">共享演示</span>
    <div class="tools">
      <a :href="screenUrl" target="_blank" rel="noopener"
        ><ElIcon><Monitor /></ElIcon>可视化大屏</a
      >
      <span v-if="store.syncing" class="sync">同步中…</span>
      <span v-else-if="store.syncError" class="sync error" :title="store.syncError"
        >同步失败</span
      >
      <span class="account" :title="`当前登录身份：${currentLabel}`">
        <ElIcon><UserFilled /></ElIcon>
        <span class="actor-label">{{ currentLabel }}</span>
      </span>
      <ElButton
        v-if="store.isPlatform"
        text
        :icon="RefreshLeft"
        :loading="resetting"
        @click="restore"
        >重置演示数据</ElButton
      >
      <ElButton text :icon="SwitchButton" @click="logout">退出登录</ElButton>
    </div>
  </header>
</template>
<script setup lang="ts">
  import { Expand, Fold, Monitor, RefreshLeft, SwitchButton, UserFilled } from '@element-plus/icons-vue'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import { useSettingStore } from '@/store/modules/setting'
  import { useBusiness } from '@/business/store'
  import { roleLabels } from '@/business/workflow'

  const settings = useSettingStore()
  const store = useBusiness()
  const screenUrl = import.meta.env.VITE_SCREEN_URL
  const resetting = ref(false)

  function displayName(member: typeof store.actor) {
    const role = roleLabels[member.role]
    const name = member.name === role ? role : `${role} · ${member.name}`
    return member.unit ? `${name} · ${member.unit}` : name
  }
  const currentLabel = computed(() => displayName(store.actor))

  async function restore() {
    const yes = await ElMessageBox.confirm(
      '将重置所有共享演示业务数据（人员档案、预警、任务、宣教活动与走访记录）。重置前会自动备份，测试账号不会被删除，但业务修改无法撤销。',
      '重置共享演示数据？',
      { confirmButtonText: '确认重置', cancelButtonText: '取消', type: 'warning' }
    ).catch(() => false)
    if (!yes) return
    resetting.value = true
    try {
      if (await store.runCommand('resetDemoData', { confirm: true })) {
        ElMessage.success('已重置共享演示数据')
      }
    } finally {
      resetting.value = false
    }
  }

  async function logout() {
    const yes = await ElMessageBox.confirm('确认退出当前账号？', '退出登录', {
      confirmButtonText: '退出登录',
      cancelButtonText: '取消',
      type: 'warning'
    }).catch(() => false)
    if (!yes) return
    await store.logout()
  }
</script>
<style scoped>
  .business-header,
  .tools,
  a,
  .account {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .business-header {
    background: var(--default-box-color);
    height: 62px;
    padding: 0 26px 0 12px;
    border-bottom: 1px solid var(--el-border-color-lighter);
    font-size: 14px;
    color: var(--el-text-color-primary);
  }
  .tools {
    margin-left: auto;
    gap: 16px;
  }
  a,
  .account {
    color: var(--el-text-color-primary);
    white-space: nowrap;
  }
  a:hover {
    color: var(--el-color-primary);
  }
  .account {
    font-size: 14px;
    max-width: min(360px, 40vw);
  }
  .actor-label {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .demo {
    font-size: 12px;
    padding: 3px 7px;
    background: var(--el-fill-color);
    color: var(--el-text-color-regular);
    border-radius: 4px;
  }
  .sync {
    font-size: 12px;
    color: var(--el-text-color-regular);
    white-space: nowrap;
  }
  .sync.error {
    color: var(--el-color-warning);
  }
  @media (max-width: 900px) {
    .tool-label {
      display: none;
    }
  }
  @media (max-width: 670px) {
    .scope,
    .sync {
      display: none;
    }
    .tools {
      gap: 8px;
    }
    .business-header {
      padding: 0 12px 0 2px;
      gap: 2px;
    }
    .account,
    a {
      gap: 4px;
    }
    .account {
      max-width: 38vw;
    }
    .account .actor-label {
      display: none;
    }
    .tools :deep(.el-button span) {
      display: none;
    }
  }
</style>
