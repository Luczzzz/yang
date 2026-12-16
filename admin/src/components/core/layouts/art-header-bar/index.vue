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
    <span class="demo">本地演示</span>
    <div class="tools">
      <a :href="screenUrl" target="_blank" rel="noopener"
        ><ElIcon><Monitor /></ElIcon>可视化大屏</a
      >
      <ElDropdown trigger="click" popper-class="actor-menu-popper" @command="changeActor">
        <button class="account" :title="`当前演示身份：${currentLabel}`">
          <ElIcon><UserFilled /></ElIcon>
          <span class="actor-label">{{ currentLabel }}</span>
          <ElIcon><ArrowDown /></ElIcon>
        </button>
        <template #dropdown>
          <ElDropdownMenu>
            <ElDropdownItem
              v-for="member in store.staff"
              :key="member.id"
              :command="member.id"
              :disabled="member.id === store.actor.id"
              >{{ staffLabel(member) }}</ElDropdownItem
            >
            <ElDropdownItem divided :icon="RefreshLeft" command="__reset__"
              >恢复初始演示数据</ElDropdownItem
            >
          </ElDropdownMenu>
        </template>
      </ElDropdown>
    </div>
  </header>
</template>
<script setup lang="ts">
  import {
    ArrowDown,
    Expand,
    Fold,
    Monitor,
    RefreshLeft,
    UserFilled
  } from '@element-plus/icons-vue'
  import { useRoute, useRouter } from 'vue-router'
  import { useSettingStore } from '@/store/modules/setting'
  import { useBusiness } from '@/business/store'
  import { roleLabels } from '@/business/workflow'
  import type { StaffMember } from '@/business/workflow'
  import { canAccessPath, roleHomePath } from '@/router/routes/staticRoutes'
  const settings = useSettingStore()
  const store = useBusiness()
  const route = useRoute()
  const router = useRouter()
  const screenUrl = import.meta.env.VITE_SCREEN_URL

  function displayName(member: StaffMember) {
    const role = roleLabels[member.role]
    const name = member.name === role ? role : `${role} · ${member.name}`
    return member.unit ? `${name} · ${member.unit}` : name
  }
  function staffLabel(member: StaffMember) {
    return member.id === store.actor.id ? `当前：${displayName(member)}` : displayName(member)
  }
  const currentLabel = computed(() => displayName(store.actor))

  async function changeActor(command: string) {
    if (command === '__reset__') {
      await restore()
      return
    }
    if (!store.selectActor(command)) return
    if (!canAccessPath(route.path, store.actor.role)) {
      await router.replace(roleHomePath(store.actor.role))
    }
  }

  async function restore() {
    const yes = await ElMessageBox.confirm(
      '预警评估、任务办理、重点人员、宣教活动与走访记录的本地修改将被清除，无法撤销。',
      '恢复初始演示数据？',
      { confirmButtonText: '确认恢复', cancelButtonText: '取消', type: 'warning' }
    ).catch(() => false)
    if (yes) store.reset()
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
    gap: 24px;
  }
  a,
  .account {
    cursor: pointer;
    color: var(--el-text-color-primary);
    white-space: nowrap;
  }
  a:hover,
  .account:hover {
    color: var(--el-color-primary);
  }
  .account {
    border: 0;
    background: transparent;
    font-size: 14px;
    max-width: min(420px, 46vw);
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
  :global(.actor-menu-popper),
  :global(.actor-menu-popper .el-dropdown-menu) {
    max-height: min(70vh, calc(100dvh - 76px));
    overflow-y: auto;
  }
  @media (max-width: 670px) {
    .scope {
      display: none;
    }
    .tools {
      gap: 12px;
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
      max-width: 44vw;
    }
  }
</style>
