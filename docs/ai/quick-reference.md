# antd-overlay AI Quick Reference

本文件面向代码助手与自动化 Agent，提供最短可执行调用路径。

## 1) 全局调用（推荐跨组件场景）

前置条件：应用根节点已包裹 `AntdOverlayProvider`。

每次全局 Hook 调用是独立实例；未执行 opener 时不注册 holder。holder 仅在打开及关闭动画期间存在，其变化不会通过内部 Context 强制重渲染其他调用方；默认配置变化仍会传递。Context 与注册方法是内部实现，不通过包入口导出。

```tsx
import { AntdOverlayProvider, useGlobalModal, CustomModalProps } from 'antd-overlay';
import { Modal } from 'antd';

interface ConfirmModalProps extends CustomModalProps<void> {
  titleText: string;
}

const ConfirmModal: React.FC<ConfirmModalProps> = ({ open, customClose, customOk, titleText, afterClose }) => (
  <Modal open={open} title={titleText} onCancel={customClose} onOk={() => customOk?.()} afterClose={afterClose}>
    Confirm?
  </Modal>
);

function AppRoot() {
  return (
    <AntdOverlayProvider>
      <Page />
    </AntdOverlayProvider>
  );
}

function Page() {
  const openConfirm = useGlobalModal(ConfirmModal);
  return <button onClick={() => openConfirm({ titleText: 'Delete item' })}>Open</button>;
}
```

### 按业务参数打开

```tsx
function useConfirmDelete(account: string) {
  return useGlobalModal(ConfirmModal, (id: string) => ({
    titleText: `删除 ${id}？`,
    customOk: () => deleteItem(account, id),
  }));
}

// 在 Provider 内的组件中调用，openDelete 可直接传给 React.memo 子组件。
function DeleteButton({ account }: { account: string }) {
  const openDelete = useConfirmDelete(account);
  return <button onClick={() => openDelete('u1')}>删除</button>;
}
```

- `useGlobalModal`、`useGlobalDrawer`、`useGlobalTour`、`useGlobalOverlay` 以及 `useGlobalPromiseModal`、`useGlobalPromiseDrawer`、`useGlobalPromiseOverlay` 均支持 `(Component, createProps)`。工厂绑定组件后的全局入口传 `(createProps)`。局部 Hook 仍传对象选项。
- 返回函数引用稳定，参数列表继承自 `createProps`。每次打开同步生成一次 `InternalOverlayProps<T>`，必须包含组件必填属性。`customOk` 可以捕获打开时的账号和参数。普通版返回控制器，Promise 版返回 `Promise<CustomOkValue<T> | undefined>`。
- Modal 透传 `afterClose`，Drawer 透传 `afterOpenChange`。`createProps` 只生成组件属性。需要配置 `animation` 或 `defaultProps` 时仍使用对象选项。
- 通用 Overlay 通过 `generateUseOverlayHook` 或 `generateUsePromiseOverlayHook` 预设 `propsAdapter` 和 `animation`，在关闭动画结束时调用 `state.onAnimationEnd()`。无自定义适配器的通用 Overlay 和 Tour 都没有动画结束通知，函数写法总是关闭即卸载。

## 2) 局部调用（需要 holder）

适用场景：覆盖层只在当前组件内管理，不依赖全局 Provider。

```tsx
import { useModal } from 'antd-overlay';

function LocalPage() {
  const [openConfirm, holder] = useModal(ConfirmModal);

  return (
    <>
      <button onClick={() => openConfirm({ titleText: 'Local confirm' })}>Open</button>
      {holder}
    </>
  );
}
```

## 3) 控制器模式（update / close）

```tsx
const controller = openConfirm({ titleText: 'Step 1' });
controller.update({ titleText: 'Step 2' });
controller.close();
```

## 4) customOk 语义（必须遵守）

- 同步返回（不抛错）：自动关闭覆盖层
- Promise resolve：Promise 完成后自动关闭
- throw 或 Promise reject：保持打开，错误继续抛给调用方

## 5) 最小规则清单

- 任何全局 Hook 都必须在 `AntdOverlayProvider` 中使用
- 自定义组件需要消费 `open` 与 `customClose`
- 覆盖层确认动作优先通过 `customOk` 触发，避免自行关闭与业务状态不同步

## 6) Tour 模式（不含 Promise）

```tsx
import { Tour } from 'antd';
import { useTour, CustomTourProps } from 'antd-overlay';

const GuideTour: React.FC<CustomTourProps> = ({ customClose, customOk, ...props }) => {
  void customClose;
  void customOk;
  return <Tour {...props} />;
};

function Page() {
  const targetRef = React.useRef<HTMLButtonElement>(null);
  const [openTour, holder] = useTour(GuideTour);

  return (
    <>
      <button
        ref={targetRef}
        onClick={() =>
          openTour({
            steps: [{ title: 'Guide', description: 'Step content', target: () => targetRef.current }],
          })
        }
      >
        open
      </button>
      {holder}
    </>
  );
}
```

Tour 没有关闭动画完成回调，`useTour/useGlobalTour` 默认关闭即卸载。不要生成 `usePromiseTour`；当前公共 API 不提供 Promise Tour。

## 7) Promise 模式（await customOk 入参）

适用场景：业务方希望在调用处直接 `await` 拿到用户的确认结果。

```tsx
import { usePromiseModal, CustomModalProps } from 'antd-overlay';
import { Modal } from 'antd';

interface ConfirmModalProps extends CustomModalProps<{ value: string }> {
  initialValue?: string;
}

const ConfirmModal: React.FC<ConfirmModalProps> = ({ open, customClose, customOk, initialValue, afterClose }) => (
  <Modal open={open} afterClose={afterClose} onCancel={customClose} onOk={() => customOk?.({ value: initialValue ?? '' })}>
    confirm
  </Modal>
);

function Page() {
  const [openConfirm, holder] = usePromiseModal(ConfirmModal);

  const handle = async () => {
    const result = await openConfirm({ initialValue: 'hello' });
    if (result === undefined) return; // 用户取消 / 关闭
    console.log(result.value);         // customOk 入参
  };

  return <>{holder}<button onClick={handle}>open</button></>;
}
```

行为契约（同样适用于 `usePromiseDrawer` / `usePromiseOverlay` 与对应的 `useGlobalPromise*` / `generateUsePromise*Hook`）：

- `customOk(value)` 同步成功 → Promise resolve **value（入参）**；异步 resolve 同理
- 任意非 OK 关闭路径（`customClose` / 蒙层 / 取消按钮 / 组件卸载 / 同实例再次 open 抢占）→ Promise resolve `undefined`
- `customOk` 抛错或 Promise reject → Promise 以同一错误 reject，覆盖层保持打开
- Promise 仅结算一次（幂等）；解析时机为决策时刻，不等待关闭动画
- 全局函数重载的 `createProps` 抛错时，仅本次 Promise 以原错误拒绝，之前的弹窗与 Promise 保持原状。普通重载同步抛出原错误。
