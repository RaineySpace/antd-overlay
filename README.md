# antd-overlay

Ant Design Modal/Drawer/Tour 命令式调用方案。

[![npm version](https://img.shields.io/npm/v/antd-overlay.svg)](https://www.npmjs.com/package/antd-overlay)
[![license](https://img.shields.io/npm/l/antd-overlay.svg)](https://github.com/RaineySpace/antd-overlay/blob/main/LICENSE)

## 特性

- 🚀 **命令式调用** - 通过函数调用打开/关闭覆盖层，无需在业务里维护 `open` 状态
- 🎨 **动画支持** - 正确处理打开/关闭动画（Modal 使用 `afterClose`，Drawer 使用 `afterOpenChange`；Tour 默认直接卸载）
- 🌍 **全局挂载** - 支持跨组件调用，覆盖层挂载到 `AntdOverlayProvider` 统一容器
- **按业务参数打开** - 全局 Hook 支持 `createProps`，直接返回参数类型可推断、引用稳定的打开函数
- 📦 **类型安全** - 完整的 TypeScript 类型支持
- 🔧 **灵活扩展** - `useOverlay` + `propsAdapter` 可对接自定义覆盖层组件

## 安装

```bash
npm install antd-overlay
# 或
pnpm add antd-overlay
# 或
yarn add antd-overlay
```

### 前置依赖

```json
{
  "peerDependencies": {
    "antd": ">=5.0.0",
    "react": ">=18.0.0"
  }
}
```

## 本地开发与示例

```bash
pnpm install
pnpm dev:demo    # 启动 Vite 演示（demo/：Modal / Drawer / Tour / useOverlay）
pnpm build       # 使用 tsup 构建 dist
pnpm typecheck   # TypeScript 检查
pnpm exec playwright install chromium # 首次运行浏览器回归前安装
pnpm test:browser # 自动启动 Vite 并运行真实 Chromium 回归
```

演示入口将 `ConfigProvider` 与 `AntdOverlayProvider` 组合使用，与线上应用推荐结构一致。

## 版本发布

使用 Node.js 24 和 `package.json#packageManager` 固定的 pnpm。发布流程为 **Changesets → 版本 PR → GitHub Actions → npm Trusted Publishing**。

1. 修改功能或修复问题后运行 `pnpm changeset`，选择版本类型并填写中文变更说明，将生成的 `.changeset/*.md` 与代码一起提交。
2. 变更合入 `main` 后，`Release` workflow 检查类型、lint、AI 文档、浏览器回归和构建，再创建或更新 `chore(release): 更新版本与变更日志` PR。
3. 检查版本 PR 中的版本号和 `CHANGELOG.md`，通过 CI 后合并。若 GitHub 对机器人 PR 显示 **Approve workflows to run**，维护者需先批准该次 CI。
4. 合并触发发布：验证和打包在无 npm 发布权限的 job 中完成，`publish` job 使用 OIDC 发布这份 tarball，并生成 Git Tag 与 GitHub Release。不要手动改版本号或本地重复发布。

首次接入使用已通过 `pnpm version-packages` 生成的 `0.5.0` 版本提交，因此直接进入发布步骤。没有 changeset 且当前版本已经存在于 npm 时，workflow 不再发布。

### 仓库接入配置

- GitHub `Settings → Actions → General`：允许 GitHub Actions 创建 PR；默认 workflow 权限仍为只读。
- GitHub Environment `npm`：仅允许 `main` 分支部署；发布 job 使用此环境。
- npm 包 `Settings → Trusted Publisher → GitHub Actions`：Owner 为 `RaineySpace`，Repository 为 `antd-overlay`，Workflow filename 为 `release.yml`，Environment 为 `npm`，Allowed actions 勾选 **npm publish**。
- 仅发布 job 获得 `id-token: write`。无需 `NPM_TOKEN` 或 `NODE_AUTH_TOKEN`，公共仓库发布会自动附带 provenance。不要给 PR job 添加发布凭据。
- 复用到其他仓库时，修改 `release.yml` 的仓库限制、包的 `repository.url`，并为对应 npm 包单独绑定 Trusted Publisher；工作流文件名和环境名称必须与 npm 配置一致。

发布失败后先查看 `Release` 日志。未发布成功可在同一次运行中选择 **Re-run failed jobs**；不要为重试修改版本号。若 npm 已发布但 Git Tag 或 GitHub Release 创建失败，先核对 npm 上的版本和来源，再补齐缺失的 GitHub 记录。排除故障后也可在 `main` 上手动运行 `Release`，它会重新计算待发布版本。

参考：[Changesets 自动发布](https://changesets.dev/guide/automating)、[npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers/)。

## 快速开始

### 1. 包裹 Provider（可选，仅全局 Hook 需要）

```tsx
import { AntdOverlayProvider } from 'antd-overlay';
import { ConfigProvider } from 'antd';

function App() {
  return (
    <ConfigProvider>
      <AntdOverlayProvider>
        <YourApp />
      </AntdOverlayProvider>
    </ConfigProvider>
  );
}
```

### 2. 创建覆盖层组件

自定义 Modal 需实现 `CustomModalProps`（继承 antd `ModalProps` 与 `CustomOverlayProps`）。将 Hook 注入的 `open`、`customClose` 和 `afterClose` 分别传给 Modal 的 `open`、`onCancel` 和 `afterClose`。

```tsx
import { Modal, Input } from 'antd';
import { CustomModalProps } from 'antd-overlay';
import { useState } from 'react';

interface MyModalProps extends CustomModalProps<{ result: string }> {
  initialValue?: string;
}

const MyModal: React.FC<MyModalProps> = ({
  open,
  customClose,
  customOk,
  afterClose,
  initialValue,
  ...props
}) => {
  const [value, setValue] = useState(initialValue || '');

  return (
    <Modal
      open={open}
      title="输入内容"
      onCancel={customClose}
      afterClose={afterClose}
      onOk={() => customOk?.({ result: value })}
      {...props}
    >
      <Input value={value} onChange={(e) => setValue(e.target.value)} />
    </Modal>
  );
};
```

### 3. 使用 Hook 调用

```tsx
import { useModal, useGlobalModal } from 'antd-overlay';

// 局部使用（需要渲染 holder）
function LocalUsage() {
  const [openModal, holder] = useModal(MyModal);

  const handleOpen = () => {
    const controller = openModal({ initialValue: 'hello' });
    // controller.update({ initialValue: 'updated' });
    // controller.close();
  };

  return (
    <>
      <button onClick={handleOpen}>打开 Modal</button>
      {holder}
    </>
  );
}

// 全局使用（无需渲染 holder，但需要 AntdOverlayProvider）
function GlobalUsage() {
  const openModal = useGlobalModal(MyModal);

  return (
    <button onClick={() => openModal({ initialValue: 'world' })}>
      打开全局 Modal
    </button>
  );
}
```

`openModal(...)` 返回 `OverlayController`：可调用 `update` 传入要更新的字段（与当前已保存的 props 及 Hook 的 `defaultProps` **浅合并**，同名键以本次 `update` 入参为准）、`close` 关闭（会尊重动画配置）。

`customOk` 关闭语义（适用于 `useOverlay` / `useModal` / `useDrawer` / `useTour`）：

- 同步回调正常返回：自动关闭覆盖层
- 异步回调 `Promise resolve`：在 Promise 完成后自动关闭覆盖层
- 异步回调 `Promise reject` 或同步抛错：保持覆盖层打开，并将错误透传给调用方

## 用业务参数打开全局覆盖层

在 `AntdOverlayProvider` 下调用 `useGlobalModal(Component, createProps)`。把原来写在 Hook 外层的 `id => open({ ... })` 移进第二个参数，就可以把返回的函数直接传给 `React.memo` 子组件。保留外层内联包装的代码仍会在每次渲染时创建新函数。

```tsx
// SelectRoomModal 和 SelectContactModal 的 customOk 参数均为 string[]。
function useRoomActions(hostWxid: string) {
  const openInvite = useGlobalModal(SelectRoomModal, (wxid: string) => ({
    hostWxid,
    title: '邀请入群',
    customOk: async ([roomId]) => {
      await inviteMember(hostWxid, roomId, wxid);
    },
  }));
  const openCreate = useGlobalModal(SelectContactModal, (initialValue: string[] = []) => ({
    hostWxid,
    initialValue,
    customOk: async (ids) => {
      await createRoom(hostWxid, ids);
    },
  }));
  return { openInvite, openCreate };
}

function RoomPanel({ hostWxid }: { hostWxid: string }) {
  const { openCreate, openInvite } = useRoomActions(hostWxid);
  return (
    <>
      <button onClick={() => openCreate()}>建群</button>
      <button onClick={() => openCreate(['u1'])}>预选联系人建群</button>
      <button onClick={() => openInvite('u1')}>邀请入群</button>
    </>
  );
}
```

同一 Hook 实例即使每次渲染都传入新的 `createProps`，返回的打开函数也保持引用稳定。每次打开只同步执行一次最近已提交渲染的 `createProps(...args)`。渲染、更新和关闭均不重新生成属性。

对象选项可以省略，函数写法必须传入 `createProps`。两种写法的打开参数不同，TypeScript 会拒绝 `enabled ? createProps : { animation: false }` 和 `enabled ? createProps : undefined`。如果只想控制是否打开，可固定传入 `createProps`，在事件处理函数中判断 `enabled` 后再调用 `openInvite('u1')`。

`createProps` 直接返回 `InternalOverlayProps<T>`，必须包含组件的必填属性。库把结果传给原有的 `open(props)`，不会把其中的字段解析为 Hook 选项。需要配置 `animation` 或 `defaultProps` 时，仍使用对象写法，例如 `useGlobalModal(SelectRoomModal, { animation: false })`。

例如，账号由 A 切到 B 后，用首次取得的 `openInvite('u1')` 打开。随后切到 C，本次确认仍使用 B 和 `u1`，下次打开才使用 C。虚拟列表中需要跨行卸载保留的弹窗，应由面板持有 Hook。面板卸载时弹窗也会清理。

| 支持函数重载的入口 | 打开函数返回值 |
| --- | --- |
| `useGlobalModal`、`useGlobalDrawer`、`useGlobalTour`、`useGlobalOverlay` | `OverlayController<T>` |
| `useGlobalPromiseModal`、`useGlobalPromiseDrawer`、`useGlobalPromiseOverlay` | `Promise<CustomOkValue<T> \| undefined>` |

对应的 `generateUse*Hook(Component)` 绑定组件后，直接给全局 Hook 传 `createProps` 即可。原有对象选项和局部 Hook 的用法保持兼容。若生成属性时抛错，普通版本同步抛出，Promise 版本以同一错误拒绝本次调用。生成失败不会替换当前覆盖层或抢占上一次的 Promise。

## AI 使用指引

为提高代码助手（Cursor/Copilot/Claude Code 等）对本库的调用正确率，建议优先读取以下文档：

- `docs/ai/quick-reference.md`：最短调用路径与最小示例
- `docs/ai/constraints.md`：前置条件、行为约束与错误语义
- `docs/ai/api-manifest.json`：机器可读 API 清单
- `docs/ai/contracts.json`：能力、约束、错误语义和推荐模板

若 AI 生成全局 Hook 的用法（含 Promise 版本），务必同时生成 `AntdOverlayProvider` 包裹代码。

## API

### Provider

#### `AntdOverlayProvider`

全局覆盖层容器；使用 `useGlobalModal`、`useGlobalDrawer`、`useGlobalOverlay` 时需要在应用内包裹。

**属性：**

- `children: React.ReactNode`
- `defaultModalProps?: Partial<ModalProps>` — 默认 Modal 属性，与每次 `open` / `update` 传入的 props 合并（传入方优先）
- `defaultDrawerProps?: Partial<DrawerProps>` — 同上，作用于 Drawer
- `defaultTourProps?: Partial<TourProps>` — 同上，作用于 Tour

```tsx
<AntdOverlayProvider
  defaultModalProps={{ centered: true, maskClosable: false }}
  defaultDrawerProps={{ width: 600 }}
  defaultTourProps={{ mask: true }}
>
  <App />
</AntdOverlayProvider>
```

#### 长列表与按需挂载

每个 Item 可以独立调用 `useGlobalModal`、`useGlobalDrawer`、`useGlobalTour`、`useGlobalOverlay` 或对应的 Promise Hook。未打开时，Hook 只保留稳定的打开函数、最新配置和生命周期信息。执行 opener 后才创建覆盖层实例并向 Provider 注册 holder。不同 Item 可以同时打开同一个组件，互不影响。

打开、更新和关闭由 Provider 渲染，覆盖层自身的状态变化不会触发调用行或其他行重渲染。Provider 默认配置变化仍会正常传递。父组件重渲染、业务 props 变化和调用方自身状态更新仍遵循 React 的正常渲染规则。

Modal 和 Drawer 默认在 `open=false` 时保留 holder，收到 Modal `afterClose` 或 Drawer `afterOpenChange(false)` 后再移除。封装组件必须透传相应回调，否则隐藏后可能残留组件状态和 holder。`animation: false` 时直接卸载。Tour 默认关闭即卸载。调用方卸载时清理对应 holder。Promise 在确认、取消等决策时结算，无需等待动画。

关闭完成后，Hook 释放本次打开的属性和实例。再次打开时使用最新配置。实际挂载的 Item 仍有各自的 Hook 与 DOM 成本，超长列表可结合虚拟列表使用。

Context 与注册方法是内部实现，不通过包入口导出。业务通过 `AntdOverlayProvider` 配置默认属性，通过各系列 Hook 管理覆盖层。

运行 `pnpm test:browser` 可验证 7 种全局 Hook 各 10,000 个 Item 的注册数量、调用行和其他行的渲染次数，以及 StrictMode、公共导出边界、默认配置、关闭动画回调和 Promise 语义。也可以运行 `pnpm dev:demo` 后访问 `/tests/browser.html`。全部通过时，`#results` 的 `data-status` 为 `passed`。回归测试统计行为，不把本机耗时作为性能保证。

### Modal Hooks

#### `useModal<T>(Component, options?)`

局部 Modal Hook。

**`options`（`UseModalOptions<T>`，`T` 由传入的 Modal 组件推断）** 与底层 `useOverlay` 一致（不含 `propsAdapter` / `keyPrefix`，由内部固定）：

- `animation?: boolean` 用于控制是否等待关闭动画，默认 `true`。传入 `false` 时直接卸载。
- `defaultProps?: Partial<Omit<T, 'customClose'>>` — 每次打开/更新时与入参合并的默认属性
- 另可将 Modal 相关字段及**组件自定义扩展属性**写在 `options` 顶层，与 `defaultProps` 合并时**顶层字段优先**

**返回值：** `[openModal, holder]` — `openModal` 为 `OverlayOpener<T>`，返回 `OverlayController<T>`。

#### `useGlobalModal(Component, options?)` / `useGlobalModal(Component, createProps)`

全局 Modal Hook；无需渲染 `holder`。

#### `generateUseModalHook<T>(Component)`

为指定 Modal 组件生成 `{ useModal, useGlobalModal }`，二者均可传入 `options?: UseModalOptions<T>`（`T` 与组件 props 一致）。

```tsx
export const {
  useModal: useMyModal,
  useGlobalModal: useGlobalMyModal,
} = generateUseModalHook(MyModal);
```

### Drawer Hooks

#### `useDrawer<T>(Component, options?)` / `useGlobalDrawer<T>(Component, options?)`

选项类型为 `UseDrawerOptions<T>`，支持 `animation`、`defaultProps`、顶层 Drawer 属性及组件自定义扩展字段。全局版本支持 `useGlobalDrawer(Component, createProps)`。

#### `generateUseDrawerHook<T>(Component)`

生成 `{ useDrawer, useGlobalDrawer }`。

### Tour Hooks

#### `useTour<T>(Component, options?)` / `useGlobalTour<T>(Component, options?)`

语义与 Modal / Drawer 侧相同，选项类型为 `UseTourOptions<T>`（`T` 由 Tour 组件推断；同样支持 `animation`、`defaultProps`、顶层 Tour 属性及组件自定义扩展字段）。

Tour 没有关闭动画完成回调。全局函数写法 `useGlobalTour(GuideTour, (title: string) => ({ steps: [{ title }] }))` 关闭即卸载。原有对象选项默认 `false`，仍尊重显式传入的 `animation`。

```tsx
import { Tour } from 'antd';
import { CustomTourProps, useTour } from 'antd-overlay';

const GuideTour: React.FC<CustomTourProps> = ({ customClose, customOk, ...props }) => {
  void customClose;
  void customOk;
  return <Tour {...props} />;
};

function Page() {
  const targetRef = React.useRef<HTMLButtonElement>(null);
  const [openTour, holder] = useTour(GuideTour, {
    mask: true,
  });

  return (
    <>
      <button
        ref={targetRef}
        onClick={() =>
          openTour({
            steps: [
              {
                title: '第一步',
                description: '这里是引导内容',
                target: () => targetRef.current,
              },
            ],
          })
        }
      >
        打开 Tour
      </button>
      {holder}
    </>
  );
}
```

#### `generateUseTourHook<T>(Component)`

生成 `{ useTour, useGlobalTour }`。

### 通用 Overlay Hooks

#### `useOverlay<T>(Component, options?)`

通用覆盖层可通过 `propsAdapter` 把内部状态映射到组件 API。局部 Hook 和原有对象写法仍默认等待动画结束。若组件没有结束回调，请配置 `animation: false`。

```tsx
const [openOverlay, holder] = useOverlay(MyOverlay, {
  propsAdapter: (props, state) => ({
    ...props,
    visible: state.open,
    customClose: state.onClose,
    onClose: state.onClose,
    afterVisibleChange: (visible: boolean) => {
      if (!visible) state.onAnimationEnd();
    },
  }),
});
```

#### `useGlobalOverlay(Component, options?)` / `useGlobalOverlay(Component, createProps)`

通用 Overlay 的默认适配器无法通知动画结束。对于 `useGlobalOverlay` 和 `useGlobalPromiseOverlay` 的函数写法，未预设自定义适配器时关闭即卸载。绑定组件后的全局入口遵循相同规则。

#### `generateUseOverlayHook<T>(Component, defaultOptions?)`

需要动画或自定义事件映射时，使用 `generateUseOverlayHook` 或 `generateUsePromiseOverlayHook` 预设 `propsAdapter` 和 `animation`。工厂的默认属性与 `createProps` 生成的属性浅合并，生成的属性优先。

```tsx
// AnimatedPanel 在关闭动画完成后调用 afterClose。
const { useGlobalOverlay: useAnimatedPanel } = generateUseOverlayHook(AnimatedPanel, {
  animation: true,
  propsAdapter: (props, state) => ({
    ...props,
    open: state.open,
    customClose: state.onClose,
    afterClose: state.onAnimationEnd,
  }),
});

function usePanels() {
  const open = useGlobalOverlay(Panel, (id: string) => ({ id })); // 关闭即卸载
  const openAnimated = useAnimatedPanel((id: string) => ({ id })); // 等待 afterClose
  return { open, openAnimated };
}
```

### Promise Hooks

如果业务流程希望在调用处直接 `await` 用户的确认结果，使用 Promise 版本：

- `usePromiseOverlay<T>(Component, options?) => [openPromise, holder]`
- `useGlobalPromiseOverlay<T>(Component, options?) => openPromise`
- `generateUsePromiseOverlayHook<T>(Component, defaultOptions?) => { usePromiseOverlay, useGlobalPromiseOverlay }`
- `usePromiseModal<T>(Component, options?) => [openPromise, holder]`
- `useGlobalPromiseModal<T>(Component, options?) => openPromise`
- `generateUsePromiseModalHook<T>(Component) => { usePromiseModal, useGlobalPromiseModal }`
- `usePromiseDrawer<T>(Component, options?) => [openPromise, holder]`
- `useGlobalPromiseDrawer<T>(Component, options?) => openPromise`
- `generateUsePromiseDrawerHook<T>(Component) => { usePromiseDrawer, useGlobalPromiseDrawer }`

`openPromise(initialize?)` 返回 `Promise<V | undefined>`，`V` 由组件 `CustomOverlayProps<V>` 的 `customOk` 入参类型推断。

**行为契约：**

| 场景 | 外层 Promise | 覆盖层 |
| --- | --- | --- |
| `customOk(value)` 同步成功 | `resolve(value)` —— 入参，非 customOk 返回值 | 自动关闭 |
| `customOk(value)` 异步 resolve | resolve 后 `resolve(value)` | 自动关闭 |
| `customOk` 同步抛错 / 异步 reject | `reject(error)`，错误透传给 `await` 调用方 | **保持打开** |
| `customClose` / antd 取消按钮 / 蒙层 / esc | `resolve(undefined)` | 自动关闭 |
| 同一 Hook 实例再次成功发起打开 | 前一个 Promise 立即 `resolve(undefined)` | 旧覆盖层被新一次打开覆盖 |
| `createProps` 抛错 | 本次 `reject(error)`，前一个 Promise 不受影响 | 保留此前状态 |
| 调用 `usePromise*` 的组件卸载 | `resolve(undefined)` | — |

Promise 仅结算一次（幂等）；解析时机为决策时刻，**不等待关闭动画**。

```tsx
import { usePromiseModal, CustomModalProps } from 'antd-overlay';
import { Modal } from 'antd';

interface ConfirmModalProps extends CustomModalProps<{ value: string }> {
  initialValue?: string;
}

const ConfirmModal: React.FC<ConfirmModalProps> = ({
  open,
  customClose,
  customOk,
  afterClose,
  initialValue = '',
}) => {
  const [value, setValue] = React.useState(initialValue);
  return (
    <Modal open={open} afterClose={afterClose} onCancel={customClose} onOk={() => customOk?.({ value })}>
      <input value={value} onChange={(e) => setValue(e.target.value)} />
    </Modal>
  );
};

function Page() {
  const [openConfirm, holder] = usePromiseModal(ConfirmModal);

  const handleClick = async () => {
    const result = await openConfirm({ initialValue: 'hello' });
    if (result === undefined) return; // 用户取消 / 关闭
    console.log(result.value);
  };

  return (
    <>
      <button onClick={handleClick}>Open</button>
      {holder}
    </>
  );
}
```

如需在 `customOk` 中做异步校验：抛错 / reject 即可让 `await` 进入 `catch`，覆盖层会保持打开供用户修改后重新提交。

### 类型定义

#### `CustomOverlayProps<T, R>`

```typescript
interface CustomOverlayProps<T = any, R = void> {
  open?: boolean;
  customClose: () => void;
  customOk?: (value: T) => R | Promise<R>;
}
```

如需本地验证异步行为，可运行 demo 中的 `AsyncCustomOkDemo`（包含 Overlay / Modal / Drawer 的异步成功与失败场景）。

#### `CustomModalProps<T, R>` / `CustomDrawerProps<T, R>` / `CustomTourProps<T, R>`

分别为 `ModalProps` / `DrawerProps` / `TourProps` 与 `CustomOverlayProps` 的交叉类型。

#### `InternalOverlayProps<T>`

`Omit<T, 'customClose'>`，表示打开/更新时可传入的属性（由 Hook 注入 `customClose`）。

#### `OverlayController<T>`

```typescript
interface OverlayController<T extends CustomOverlayProps> {
  /** 与 defaultProps、当前 props 浅合并后更新 */
  readonly update: (props: InternalOverlayProps<T>) => void;
  readonly close: () => void;
}
```

#### `OverlayOpener<T>`

`(initialize?: InternalOverlayProps<T>) => OverlayController<T>`。

## 完整示例

### 确认删除 Modal

```tsx
import React, { useState } from 'react';
import { Modal, message, List, Button } from 'antd';
import { CustomModalProps, useGlobalModal } from 'antd-overlay';

interface ConfirmDeleteModalProps extends CustomModalProps<void> {
  itemName: string;
}

const ConfirmDeleteModal: React.FC<ConfirmDeleteModalProps> = ({
  open,
  customClose,
  customOk,
  itemName,
  ...props
}) => {
  const [loading, setLoading] = useState(false);

  const handleOk = async () => {
    setLoading(true);
    try {
      message.success('删除成功');
      customOk?.();
    } catch {
      message.error('删除失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      open={open}
      title="确认删除"
      onCancel={customClose}
      onOk={handleOk}
      confirmLoading={loading}
      okText="删除"
      okType="danger"
      {...props}
    >
      确定要删除 &quot;{itemName}&quot; 吗？此操作不可恢复。
    </Modal>
  );
};

// 使用（示例数据与类型请按项目替换）
function ItemList() {
  const openConfirm = useGlobalModal(ConfirmDeleteModal);

  const handleDelete = (item: { id: number; name: string }) => {
    openConfirm({
      itemName: item.name,
      customOk: () => {
        /* deleteItem(item.id) */
      },
    });
  };

  return (
    <List
      dataSource={[]}
      renderItem={(item) => (
        <List.Item
          actions={[
            <Button key="del" danger onClick={() => handleDelete(item)}>
              删除
            </Button>,
          ]}
        >
          {item.name}
        </List.Item>
      )}
    />
  );
}
```

### 用户详情 Drawer

```tsx
import React, { useEffect, useState } from 'react';
import { Drawer, Descriptions, Spin } from 'antd';
import { CustomDrawerProps, generateUseDrawerHook } from 'antd-overlay';

interface UserDetailDrawerProps extends CustomDrawerProps {
  userId: number;
}

const UserDetailDrawer: React.FC<UserDetailDrawerProps> = ({
  open,
  customClose,
  afterOpenChange,
  userId,
  ...props
}) => {
  const [user, setUser] = useState<{ name: string; email: string; phone: string } | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (open && userId) {
      setLoading(true);
      Promise.resolve(/* fetchUser(userId) */)
        .then(setUser)
        .finally(() => setLoading(false));
    }
  }, [open, userId]);

  return (
    <Drawer open={open} title="用户详情" onClose={customClose} afterOpenChange={afterOpenChange} width={500} {...props}>
      {loading ? (
        <Spin />
      ) : user ? (
        <Descriptions column={1}>
          <Descriptions.Item label="姓名">{user.name}</Descriptions.Item>
          <Descriptions.Item label="邮箱">{user.email}</Descriptions.Item>
          <Descriptions.Item label="手机">{user.phone}</Descriptions.Item>
        </Descriptions>
      ) : null}
    </Drawer>
  );
};

export const {
  useDrawer: useUserDetailDrawer,
  useGlobalDrawer: useGlobalUserDetailDrawer,
} = generateUseDrawerHook(UserDetailDrawer);

function UserCard({ userId }: { userId: number }) {
  const openDetail = useGlobalUserDetailDrawer((id: number) => ({ userId: id }));

  return <div onClick={() => openDetail(userId)}>查看详情</div>;
}
```

### 动态更新 Modal

```tsx
import { Button } from 'antd';
// UploadModal、delay 由业务自行实现

function ProgressModal() {
  const [openModal, holder] = useModal(UploadModal);

  const handleUpload = async () => {
    const controller = openModal({ progress: 0, status: 'uploading' });

    for (let i = 0; i <= 100; i += 10) {
      await delay(500);
      controller.update({ progress: i, status: 'uploading' });
    }

    controller.update({ progress: 100, status: 'done' });
    await delay(1000);
    controller.close();
  };

  return (
    <>
      <Button onClick={handleUpload}>开始上传</Button>
      {holder}
    </>
  );
}
```

## 架构说明

```
┌─────────────────────────────────────────────────────────┐
│               useModal / useDrawer / useTour            │  业务层封装
├─────────────────────────────────────────────────────────┤
│              useOverlay / useGlobalOverlay              │  核心逻辑层
├─────────────────────────────────────────────────────────┤
│                  AntdOverlayProvider                    │  全局容器层
└─────────────────────────────────────────────────────────┘
```

## License

MIT © [RaineySpace](https://github.com/RaineySpace)
