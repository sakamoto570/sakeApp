<script setup lang="ts">
import { useRouter } from "vue-router";

import { useAuthStore } from "../../stores/auth";

const authStore = useAuthStore();
const router = useRouter();

async function logout() {
  authStore.logout();
  await router.push("/login");
}
</script>

<template>
  <header class="app-header">
    <RouterLink class="brand" to="/">日本酒レコメンド</RouterLink>

    <div v-if="authStore.isAuthenticated" class="auth-actions">
      <span v-if="authStore.userEmail" class="user-email">
        {{ authStore.userEmail }}
      </span>
      <button type="button" class="logout-button" @click="logout">
        ログアウト
      </button>
    </div>
  </header>
</template>

<style scoped>
.app-header {
  align-items: center;
  background: rgb(248 247 242 / 92%);
  border-bottom: 1px solid var(--color-border);
  display: flex;
  flex-wrap: wrap;
  gap: 16px 20px;
  justify-content: space-between;
  padding: 14px var(--page-padding-x);
  position: sticky;
  top: 0;
  z-index: 5;
  backdrop-filter: blur(10px);
}

.brand {
  color: var(--color-primary-dark);
  font-weight: 700;
  text-decoration: none;
}

.auth-actions {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.user-email {
  color: var(--color-text-muted);
  font-size: 0.86rem;
}

.logout-button {
  cursor: pointer;
  min-height: 34px;
  padding: 0 14px;
}

@media (max-width: 720px) {
  .app-header {
    align-items: center;
    flex-wrap: nowrap;
    gap: 10px;
    padding-block: 10px;
  }

  .auth-actions {
    flex: 0 0 auto;
    gap: 8px;
    margin-left: auto;
    width: auto;
  }

  .user-email {
    display: none;
  }

  .logout-button {
    min-height: 32px;
    padding-inline: 12px;
  }
}
</style>
