<script setup lang="ts">
import { computed } from "vue";

const props = withDefaults(
  defineProps<{
    variant?: "primary" | "secondary" | "accent" | "ghost" | "danger";
    type?: "button" | "submit" | "reset";
    disabled?: boolean;
  }>(),
  {
    variant: "primary",
    type: "button",
    disabled: false,
  },
);

const classes = computed(() => [
  "app-button",
  `app-button--${props.variant}`,
]);
</script>

<template>
  <button :class="classes" :type="type" :disabled="disabled">
    <slot />
  </button>
</template>

<style scoped>
.app-button {
  min-height: 44px;
  padding: 0 18px;
  cursor: pointer;
}

.app-button--ghost {
  border: 1px solid transparent;
  background: transparent;
  color: var(--color-primary-dark);
}

.app-button--danger {
  border: 1px solid #d8b8b2;
  background: #fff;
  color: var(--color-danger);
}
</style>
