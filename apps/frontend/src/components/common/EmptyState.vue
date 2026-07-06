<script setup lang="ts">
import { RouterLink } from "vue-router";

defineProps<{
  title: string;
  message?: string;
  actionLabel?: string;
  actionTo?: string;
}>();
</script>

<template>
  <div class="empty-state">
    <div class="empty-mark" aria-hidden="true">酒</div>
    <div>
      <strong>{{ title }}</strong>
      <p v-if="message">{{ message }}</p>
      <RouterLink v-if="actionLabel && actionTo" class="empty-action" :to="actionTo">
        {{ actionLabel }}
      </RouterLink>
    </div>
  </div>
</template>

<style scoped>
.empty-state {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 20px;
  border: 1px solid #d7e6d6;
  border-radius: var(--radius-lg);
  background: var(--color-primary-soft);
  color: var(--color-primary-dark);
}

.empty-mark {
  display: grid;
  flex: 0 0 auto;
  width: 46px;
  height: 46px;
  place-items: center;
  border-radius: 50%;
  background: #fff;
  color: var(--color-primary);
  font-weight: 700;
}

strong {
  display: block;
  font-size: 1rem;
}

p {
  margin: 4px 0 0;
  color: var(--color-text-muted);
  line-height: 1.6;
}

.empty-action {
  display: inline-flex;
  margin-top: 12px;
  color: var(--color-primary);
  font-weight: 700;
  text-decoration: none;
}
</style>
