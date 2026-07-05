const __VLS_props = withDefaults(defineProps(), {
    message: "読み込み中...",
});
const __VLS_defaults = {
    message: "読み込み中...",
};
const __VLS_ctx = {
    ...{},
    ...{},
    ...{},
};
let __VLS_components;
let __VLS_intrinsics;
let __VLS_directives;
__VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
    ...{ class: "loading-state" },
    role: "status",
    'aria-live': "polite",
});
/** @type {__VLS_StyleScopedClasses['loading-state']} */ ;
__VLS_asFunctionalElement1(__VLS_intrinsics.span)({
    ...{ class: "spinner" },
    'aria-hidden': "true",
});
/** @type {__VLS_StyleScopedClasses['spinner']} */ ;
__VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({});
(__VLS_ctx.message);
// @ts-ignore
[message,];
const __VLS_export = (await import('vue')).defineComponent({
    __typeProps: {},
    props: {},
});
export default {};
