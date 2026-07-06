<template>
  <section class="app-card">
    <slot />
  </section>
</template>

<style scoped>
.app-card {
  display: grid;
  gap: 16px;
  min-width: 0;
  padding: 20px;
}
</style>
