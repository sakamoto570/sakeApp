<script setup lang="ts">
import { ref } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";

import ErrorMessage from "../components/common/ErrorMessage.vue";
import LoadingState from "../components/common/LoadingState.vue";
import { useAuthStore } from "../stores/auth";

const authStore = useAuthStore();
const route = useRoute();
const router = useRouter();

const email = ref("");
const password = ref("");

async function submitLogin() {
  try {
    await authStore.login(email.value.trim(), password.value);

    const redirectPath =
      typeof route.query.redirect === "string" ? route.query.redirect : "/";

    await router.push(redirectPath);
  } catch {
    // Error text is held in the auth store for the template.
  }
}
</script>

<template>
  <section class="auth-page">
    <form class="auth-card" @submit.prevent="submitLogin">
      <div class="heading">
        <h1>ログイン</h1>
        <p>飲んだお酒やお気に入りを保存します。</p>
      </div>

      <label class="field">
        <span>メールアドレス</span>
        <input
          v-model="email"
          type="email"
          autocomplete="email"
          required
          placeholder="you@example.com"
        />
      </label>

      <label class="field">
        <span>パスワード</span>
        <input
          v-model="password"
          type="password"
          autocomplete="current-password"
          required
        />
      </label>

      <LoadingState v-if="authStore.loading" message="ログイン中..." />
      <ErrorMessage v-if="authStore.error" :message="authStore.error" />

      <button class="primary-button" type="submit" :disabled="authStore.loading">
        {{ authStore.loading ? "ログイン中..." : "ログイン" }}
      </button>

      <p class="switch-text">
        アカウントを持っていない方は
        <RouterLink to="/signup">新規登録</RouterLink>
      </p>
    </form>
  </section>
</template>

<style scoped>
.auth-page {
  display: grid;
  min-height: calc(100vh - 140px);
  place-items: center;
}

.auth-card {
  background: #fff;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  display: grid;
  gap: 18px;
  max-width: 420px;
  padding: 28px;
  width: min(100%, 420px);
}

.heading {
  display: grid;
  gap: 6px;
}

h1,
p {
  margin: 0;
}

h1 {
  color: var(--color-primary-dark);
  font-size: 1.35rem;
}

.heading p,
.switch-text {
  color: var(--color-text-muted);
}

.field {
  display: grid;
  gap: 8px;
}

.field span {
  color: var(--color-primary);
  font-size: 0.9rem;
  font-weight: 700;
}

.field input {
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-sm);
  font: inherit;
  min-height: 46px;
  padding: 0 14px;
}

.error-message {
  color: var(--color-danger);
  line-height: 1.6;
}

.primary-button {
  background: var(--color-primary-dark);
  border: 1px solid var(--color-primary-dark);
  border-radius: var(--radius-pill);
  color: #fff;
  cursor: pointer;
  font: inherit;
  font-weight: 700;
  min-height: 48px;
  padding: 0 22px;
}

.primary-button:disabled {
  cursor: wait;
  opacity: 0.65;
}

.switch-text {
  font-size: 0.9rem;
  text-align: center;
}

.switch-text a {
  color: var(--color-primary-dark);
  font-weight: 700;
}
</style>
