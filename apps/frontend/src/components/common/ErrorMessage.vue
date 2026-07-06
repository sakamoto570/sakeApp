<script setup lang="ts">
withDefaults(
  defineProps<{
    message: string;
    retryable?: boolean;
    retryLabel?: string;
  }>(),
  {
    retryable: false,
    retryLabel: "再読み込み",
  },
);

defineEmits<{
  retry: [];
}>();
</script>

<template>
  <div class="error-message" role="alert">
    <span>{{ message }}</span>
    <button v-if="retryable" type="button" @click="$emit('retry')">
      {{ retryLabel }}
    </button>
  </div>
</template>

<style scoped>
.error-message {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 12px 14px;
  border: 1px solid #efc4bc;
  border-radius: var(--radius-md);
  background: var(--color-danger-soft);
  color: var(--color-danger);
  line-height: 1.6;
}

button {
  flex: 0 0 auto;
  border: 1px solid #d8998f;
  border-radius: 999px;
  background: #fff;
  color: var(--color-danger);
  padding: 6px 12px;
  font: inherit;
  cursor: pointer;
}

button:hover {
  background: #fff0ed;
}
</style>
