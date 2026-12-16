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
      <ElDropdown trigger="click" @command="restore">
        <button class="account">
          <ElIcon><UserFilled /></ElIcon>管理员<ElIcon><ArrowDown /></ElIcon>
        </button>
        <template #dropdown>
          <ElDropdownMenu>
            <ElDropdownItem :icon="RefreshLeft" command="reset">恢复初始演示数据</ElDropdownItem>
          </ElDropdownMenu>
        </template>
      </ElDropdown>
    </div>
  </header>
</template>
<script setup lang="ts">
  import { ArrowDown, Expand, Fold, Monitor, RefreshLeft, UserFilled } from '@element-plus/icons-vue'
  import { useSettingStore } from '@/store/modules/setting'
  import { useBusiness } from '@/business/store'
  const settings = useSettingStore()
  const store = useBusiness()
  const screenUrl = import.meta.env.VITE_SCREEN_URL
  async function restore() {
    const yes = await ElMessageBox.confirm(
      '四个工作区的本地修改将被清除，无法撤销。',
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
  .demo {
    font-size: 12px;
    padding: 3px 7px;
    background: var(--el-fill-color);
    color: var(--el-text-color-regular);
    border-radius: 4px;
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
  }
</style>
