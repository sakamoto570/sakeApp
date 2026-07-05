const __VLS_props = withDefaults(defineProps(), {
    retryable: false,
    retryLabel: "再読み込み",
});
const __VLS_emit = defineEmits();
const __VLS_defaults = {
    retryable: false,
    retryLabel: "再読み込み",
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
__VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
    ...{ class: "error-message" },
    role: "alert",
});
/** @type {__VLS_StyleScopedClasses['error-message']} */ ;
__VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({});
(__VLS_ctx.message);
if (__VLS_ctx.retryable) {
    __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
        ...{ onClick: (...[$event]) => {
                if (!(__VLS_ctx.retryable))
                    return;
                __VLS_ctx.$emit('retry');
                // @ts-ignore
                [message, retryable, $emit,];
            } },
        type: "button",
    });
    (__VLS_ctx.retryLabel);
}
// @ts-ignore
[retryLabel,];
const __VLS_export = (await import('vue')).defineComponent({
    __typeEmits: {},
    __typeProps: {},
    props: {},
});
export default {};
