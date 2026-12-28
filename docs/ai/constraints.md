# antd-overlay Constraints and Error Semantics

本文件定义 AI 调用时应优先遵守的约束，避免生成“看起来正确但运行失败”的代码。

## Provider 约束

### 约束

- `useGlobalOverlay`
- `useGlobalModal`
- `useGlobalDrawer`
- `useGlobalTour`
- `useGlobalPromiseOverlay`
- `useGlobalPromiseModal`
- `useGlobalPromiseDrawer`

以上 Hook 必须在 `AntdOverlayProvider` 作用域内调用。

### 失败语义

- 错误语义码：`PROVIDER_REQUIRED`
- 触发条件：在 Provider 外调用任一全局 Hook
- 建议修复：将应用入口包裹 `AntdOverlayProvider`

## 组件契约约束

### 最小必需字段

自定义覆盖层组件必须实现 `CustomOverlayProps` 的关键字段：

- `open?: boolean`
- `customClose: () => void`
- `customOk?: (value) => any | Promise<any>`

### 失败语义

- 错误语义码：`INVALID_OVERLAY_CONTRACT`
- 触发条件：组件不消费 `open/customClose`，导致显示或关闭行为异常
- 建议修复：将 UI 组件的显隐/关闭事件绑定到 `open/customClose`

## 行为语义约束

### 全局 Hook 的 createProps 重载

对应契约为 `GLOBAL_CREATE_PROPS` 和 `GLOBAL_CREATE_PROPS_CLOSE`，生成失败的语义码为 `CREATE_PROPS_FAILED`。

- 以上 7 个全局 Hook 都支持 `(Component, createProps)`，绑定组件后的工厂全局入口支持 `(createProps)`。保留原有对象选项，局部 Hook 只接收对象选项。
- 只有对象选项可省略。函数写法必须传入确定的 `createProps`，不能传入生成函数与对象选项或 `undefined` 的联合类型。
- `createProps(...args)` 的参数列表决定打开函数的必填、默认、可选和多参数类型。返回值必须满足 `InternalOverlayProps<T>`，包含组件必填属性。结果直接传给 `open(props)`，库不会从中提取 Hook 选项。生成的属性优先于工厂预设的默认属性。
- 同一实例的打开函数引用稳定，调用时读取最近一次已提交渲染的生成函数。仅在每次打开时执行一次。重渲染、控制器更新和关闭都不重复执行。已生成的回调保留打开时捕获的值。
- 普通版返回 `OverlayController<T>`，Promise 版返回 `Promise<CustomOkValue<T> | undefined>`。生成抛错时，普通版同步抛出，Promise 版以同一错误拒绝本次调用。两种情况均保留当前覆盖层和此前待结算的 Promise。

### 全局 holder 生命周期与 Context

- 全局 Hook（包括 Promise 版本）在执行 opener 后才创建独立的覆盖层实例并向 Provider 注册 holder，未打开时不注册空节点
- `open=false` 的关闭动画期间保留实例及 holder，动画结束后再移除 holder 并释放实例
- `animation: false` 或调用方卸载时移除对应 holder
- Modal 透传 `afterClose`，Drawer 透传 `afterOpenChange`，只有 `afterOpenChange(false)` 完成关闭。漏传可能导致隐藏后仍保留组件和 holder。两者的函数重载均等待关闭动画。需要立即卸载时可使用对象选项 `{ animation: false }`。
- 通用 Overlay 和 Promise Overlay 的函数重载通过工厂预设 `propsAdapter` 和 `keyPrefix`。有自定义适配器时遵循工厂的 `animation` 配置，开启动画需接通 `state.onAnimationEnd`。
- Tour 与没有自定义适配器的通用 Overlay 缺少动画结束通知，函数重载关闭即卸载。原对象选项和局部 Hook 的规则不变，通用 Overlay 仍默认等待动画。
- 覆盖层的打开、更新和关闭由 Provider 渲染，覆盖层自身的状态变化不会触发调用方重渲染。默认配置变化仍会通知调用方
- `holders` 仅由 Provider 内部维护，不包含尚未打开或已完成关闭的全局 Hook 的空占位节点
- `useAntdOverlayContext` 仅供内部使用；Context、注册方法及内部辅助 Hook 均不通过包入口导出，不要在业务代码中直接访问
- 优化不消除每个 Item 的 Hook、DOM 或业务重渲染成本

### customOk

- 同步成功返回：自动关闭
- Promise resolve：异步完成后自动关闭
- throw / Promise reject：保持打开并透传错误

错误语义码：`CUSTOM_OK_REJECTED`

### Tour

- `useTour` / `useGlobalTour` 默认 `animation: false`，关闭时直接卸载
- Tour 的 `onClose(current)` 会先执行用户传入的 `onClose`，再执行内部关闭
- 当前不提供 `usePromiseTour` / `useGlobalPromiseTour` / `generateUsePromiseTourHook`

### update

- `controller.update(next)` 是浅合并更新，不是深合并
- 合并优先级：`defaultProps` < 之前 props < 本次 `update`

错误语义码：`UPDATE_SHALLOW_MERGE`

## Promise 行为语义（usePromiseOverlay / usePromiseModal / usePromiseDrawer）

### 解析规则

- `customOk(value)` 同步返回 → 外层 Promise resolve **value（入参，非 customOk 返回值）**
- `customOk(value)` 异步 resolve → 在 customOk 的 Promise 完成后 resolve(value)
- 任何其他关闭路径（`customClose` / 蒙层 / antd 取消按钮 / 组件卸载 / 同实例再次 `openPromise` 抢占）→ resolve `undefined`
- `customOk` 抛错或 Promise reject → Promise 以同一错误 **reject**，覆盖层 **保持打开**
- 单次 `openPromise` 的 Promise 仅结算一次（幂等）
- 解析时机为决策时刻，不等待关闭动画

### 错误语义码

- `PROMISE_RESOLVES_WITH_INPUT` — 解析值为 customOk 入参，不是返回值
- `PROMISE_RESOLVED_ON_CLOSE` — 任意非 OK 关闭 → resolve(undefined)，不 reject
- `PROMISE_PREEMPTED_BY_REOPEN` — 再次 open 抢占式 resolve 前一个 Promise，函数重载在属性生成成功后才抢占
- `CUSTOM_OK_REJECTED` — customOk 抛错 / reject 透传，覆盖层不关闭

### AI 易错点

- 不要假设关闭等同于 reject —— 取消应该用 `if (result === undefined) return;` 判断
- 不要把 `customOk` 的返回值当成 Promise 的解析值 —— 解析值始终是入参 `value`
- 不要为了 “等动画完成再继续” 把 `await` 之后的代码放进 `setTimeout` —— Promise 已经在决策时刻 resolve

## AI 生成代码建议

- 优先生成 `useModal`、`useDrawer` 或 `useTour`，仅在通用组件时使用 `useOverlay`
- 业务流程中需要 `await` 用户结果时优先生成 `usePromiseModal` / `usePromiseDrawer`
- 使用全局 Hook 时必须同时输出 Provider 包裹代码
- 避免在 `customOk` 内重复手动 `close`，除非明确要覆盖默认关闭时机
