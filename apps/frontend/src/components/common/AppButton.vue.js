import { computed } from "vue";
const props = withDefaults(defineProps(), {
    variant: "primary",
    type: "button",
    disabled: false,
});
const classes = computed(() => [
    "app-button",
    `app-button--${props.variant}`,
]);
const __VLS_defaults = {
    variant: "primary",
    type: "button",
    disabled: false,
};
const __VLS_ctx = {
    ...{},
    ...{},
    ...{},
    ...{},
};
let __VLS_components;
let __VLS_intrinsics;
let __VLS_directives;
__VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
    ...{ class: (__VLS_ctx.classes) },
    type: (__VLS_ctx.type),
    disabled: (__VLS_ctx.disabled),
});
var __VLS_0 = {};
// @ts-ignore
var __VLS_1 = __VLS_0;
// @ts-ignore
[classes, type, disabled,];
const __VLS_base = (await import('vue')).defineComponent({
    __typeProps: {},
    props: {},
});
const __VLS_export = {};
export default {};
