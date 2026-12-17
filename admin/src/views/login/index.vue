<script setup lang="ts">
  import { ElMessage } from 'element-plus'
  import { useRoute, useRouter } from 'vue-router'
  import { useAuthStore } from '@/store/modules/auth'
  import { useBusiness } from '@/business/store'
  import { roleHomePath } from '@/router/routes/staticRoutes'

  const auth = useAuthStore()
  const business = useBusiness()
  const route = useRoute()
  const router = useRouter()

  const form = ref({ username: '', password: '' })
  const submitting = ref(false)
  const errorMessage = ref('')

  function targetPath() {
    const redirect = route.query.redirect
    if (
      typeof redirect === 'string' &&
      redirect.startsWith('/') &&
      !redirect.startsWith('//') &&
      redirect !== '/login' &&
      !redirect.startsWith('/login?')
    ) {
      return redirect
    }
    return roleHomePath(business.actor.role)
  }

  function isMainScreenTarget(path: string) {
    return path === '/' || path.startsWith('/?') || path.startsWith('/#')
  }

  const returnToScreen = computed(() => {
    const redirect = route.query.redirect
    return typeof redirect === 'string' && isMainScreenTarget(redirect)
  })

  async function navigateAfterLogin() {
    const target = targetPath()
    if (isMainScreenTarget(target)) {
      // 从大屏登录入口（redirect=%2F）登录成功后返回同源主大屏
      window.location.assign(target)
      return
    }
    await router.replace(target)
  }

  async function submit() {
    if (submitting.value) return
    const username = form.value.username.trim()
    const password = form.value.password
    if (!username || !password) {
      errorMessage.value = '请输入账号和密码'
      return
    }
    submitting.value = true
    errorMessage.value = ''
    try {
      await auth.login(username, password)
      await business.load()
      if (!auth.isAuthenticated) {
        errorMessage.value = '登录状态已失效，请重新登录'
        return
      }
      ElMessage.success('登录成功')
      await navigateAfterLogin()
    } catch (error) {
      errorMessage.value = error instanceof Error ? error.message : '登录失败，请稍后重试'
    } finally {
      submitting.value = false
    }
  }
</script>

<template>
  <main class="login-page">
    <section class="login-card">
      <header class="login-head">
        <div class="brand-mark" aria-hidden="true">沐</div>
        <div>
          <h1>阳光沐苗 · 业务管理</h1>
          <p>共享演示环境</p>
        </div>
      </header>

      <ElAlert
        v-if="auth.expired"
        title="登录状态已失效，请重新登录。"
        type="warning"
        :closable="false"
        show-icon
        class="login-alert"
      />
      <ElAlert
        v-else-if="errorMessage"
        :title="errorMessage"
        type="error"
        :closable="false"
        show-icon
        class="login-alert"
      />
      <ElAlert
        v-else-if="returnToScreen"
        title="登录成功后将自动返回大屏并刷新共享数据。"
        type="info"
        :closable="false"
        show-icon
        class="login-alert"
      />

      <ElForm label-position="top" class="login-form" @submit.prevent="submit">
        <ElFormItem label="账号" required>
          <ElInput
            v-model.trim="form.username"
            placeholder="请输入分配的测试账号"
            maxlength="64"
            autocomplete="username"
            clearable
            size="large"
          />
        </ElFormItem>
        <ElFormItem label="密码" required>
          <ElInput
            v-model="form.password"
            type="password"
            placeholder="请输入密码"
            maxlength="128"
            autocomplete="current-password"
            show-password
            size="large"
            @keyup.enter="submit"
          />
        </ElFormItem>
        <ElButton
          type="primary"
          native-type="submit"
          size="large"
          class="login-submit"
          :loading="submitting"
          @click="submit"
          >登录</ElButton
        >
      </ElForm>

      <p class="login-notice">
        仅面向受邀测试者，账号由平台管理员分配，不开放注册。本环境仅使用合成数据，请勿录入真实未成年人信息。
      </p>
      <p class="login-foot">松阳县 · 阳光沐苗</p>
    </section>
  </main>
</template>

<style scoped>
  .login-page {
    display: grid;
    place-items: center;
    min-height: 100vh;
    padding: 28px 16px;
    background:
      radial-gradient(circle at 15% 15%, rgba(64, 158, 255, 0.14), transparent 42%),
      radial-gradient(circle at 85% 80%, rgba(103, 194, 58, 0.1), transparent 38%),
      var(--el-bg-color-page, #f5f7fa);
    color: var(--el-text-color-primary);
  }
  .login-card {
    width: min(100%, 420px);
    padding: 30px 32px 24px;
    background: var(--el-bg-color, #fff);
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 12px;
    box-shadow: 0 12px 36px rgba(23, 43, 77, 0.1);
  }
  .login-head {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 22px;
  }
  .brand-mark {
    display: grid;
    place-items: center;
    width: 42px;
    height: 42px;
    flex-shrink: 0;
    font-size: 20px;
    font-weight: 700;
    color: #fff;
    background: var(--el-color-primary);
    border-radius: 10px;
  }
  h1 {
    margin: 0;
    font-size: 19px;
    font-weight: 600;
    line-height: 1.35;
  }
  .login-head p {
    margin: 2px 0 0;
    font-size: 12px;
    color: var(--el-text-color-regular);
  }
  .login-alert {
    margin-bottom: 16px;
  }
  .login-form :deep(.el-form-item) {
    margin-bottom: 16px;
  }
  .login-form :deep(.el-form-item__label) {
    padding-bottom: 4px;
    font-weight: 500;
  }
  .login-submit {
    width: 100%;
    margin-top: 4px;
  }
  .login-notice {
    margin: 18px 0 0;
    padding: 10px 12px;
    font-size: 12px;
    line-height: 1.7;
    color: var(--el-text-color-regular);
    background: var(--el-fill-color-light);
    border-radius: 6px;
  }
  .login-foot {
    margin: 14px 0 0;
    font-size: 12px;
    color: var(--el-text-color-placeholder);
    text-align: center;
  }
  @media (max-width: 480px) {
    .login-card {
      padding: 24px 20px 20px;
    }
  }
</style>
