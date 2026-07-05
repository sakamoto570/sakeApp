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
  border-radius: 16px;
  background: #f8fbf7;
  color: #1f3526;
}

.empty-mark {
  display: grid;
  flex: 0 0 auto;
  width: 46px;
  height: 46px;
  place-items: center;
  border-radius: 50%;
  background: #e7f4e3;
  color: #35663f;
  font-weight: 700;
}

strong {
  display: block;
  font-size: 1rem;
}

p {
  margin: 4px 0 0;
  color: #607467;
  line-height: 1.6;
}

.empty-action {
  display: inline-flex;
  margin-top: 12px;
  color: #2f6b3d;
  font-weight: 700;
  text-decoration: none;
}
</style>
