import React, { act, useLayoutEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Drawer, Modal } from 'antd';

import {
  AntdOverlayProvider,
  useGlobalOverlay,
  useGlobalModal,
  useGlobalDrawer,
  useGlobalTour,
  useGlobalPromiseOverlay,
  useGlobalPromiseModal,
  useGlobalPromiseDrawer,
  useModal,
  useDrawer,
  useTour,
  usePromiseModal,
  usePromiseDrawer,
} from '../src';
import * as publicApi from '../src';
import { AntdOverlayContext, useAntdOverlayContext } from '../src/AntdOverlayContext';
import type {
  AntdOverlayProviderProps,
  CustomOverlayProps,
  InternalOverlayProps,
  OverlayController,
} from '../src';

// 使用真实浏览器 DOM 和 React act，无需另外引入测试运行器。
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface ProbeProps extends CustomOverlayProps<string> {
  owner?: number;
  title?: string;
  zIndex?: number;
  payload?: { first?: number; second?: number };
  afterClose?: () => void;
  afterOpenChange?: (open: boolean) => void;
}

type Result = OverlayController<ProbeProps> | Promise<string | undefined>;
type Opener = (props?: InternalOverlayProps<ProbeProps>) => Result;
interface Subject {
  name: string;
  useSubject: () => readonly [Opener, React.ReactNode];
  animated?: boolean;
  promise?: boolean;
}

let nextInstance = 0;
const probes = new Map<number, { props: ProbeProps; instance: number }>();

function Probe(props: ProbeProps) {
  const [instance] = useState(() => ++nextInstance);
  useLayoutEffect(() => {
    const owner = props.owner ?? 0;
    probes.set(owner, { props, instance });
    return () => {
      probes.delete(owner);
    };
  }, [props, instance]);
  return <span data-overlay={props.owner ?? 0}>{props.title}</span>;
}

type ContactOpener = (id: string, zIndex?: number) => Result;
type ContactHook = (
  createProps: (id: string, zIndex?: number) => InternalOverlayProps<ProbeProps>,
) => ContactOpener;

interface GlobalSubject extends Subject {
  direct: ContactHook;
  bound: ContactHook;
}

const subjects: GlobalSubject[] = [
  {
    name: 'useGlobalOverlay',
    direct: (create) => useGlobalOverlay(Probe, create),
    bound: publicApi.generateUseOverlayHook(Probe).useGlobalOverlay,
    useSubject: () => [useGlobalOverlay(Probe, { animation: false }), null],
  },
  {
    name: 'useGlobalModal',
    direct: (create) => useGlobalModal(Probe, create),
    bound: publicApi.generateUseModalHook(Probe).useGlobalModal,
    useSubject: () => [useGlobalModal(Probe), null],
    animated: true,
  },
  {
    name: 'useGlobalDrawer',
    direct: (create) => useGlobalDrawer(Probe, create),
    bound: publicApi.generateUseDrawerHook(Probe).useGlobalDrawer,
    useSubject: () => [useGlobalDrawer(Probe), null],
    animated: true,
  },
  {
    name: 'useGlobalTour',
    direct: (create) => useGlobalTour(Probe, create),
    bound: publicApi.generateUseTourHook(Probe).useGlobalTour,
    useSubject: () => [useGlobalTour(Probe), null],
  },
  {
    name: 'useGlobalPromiseOverlay',
    direct: (create) => useGlobalPromiseOverlay(Probe, create),
    bound: publicApi.generateUsePromiseOverlayHook(Probe).useGlobalPromiseOverlay,
    useSubject: () => [useGlobalPromiseOverlay(Probe, { animation: false }), null],
    promise: true,
  },
  {
    name: 'useGlobalPromiseModal',
    direct: (create) => useGlobalPromiseModal(Probe, create),
    bound: publicApi.generateUsePromiseModalHook(Probe).useGlobalPromiseModal,
    useSubject: () => [useGlobalPromiseModal(Probe), null],
    animated: true,
    promise: true,
  },
  {
    name: 'useGlobalPromiseDrawer',
    direct: (create) => useGlobalPromiseDrawer(Probe, create),
    bound: publicApi.generateUsePromiseDrawerHook(Probe).useGlobalPromiseDrawer,
    useSubject: () => [useGlobalPromiseDrawer(Probe), null],
    animated: true,
    promise: true,
  },
];

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function equal(actual: unknown, expected: unknown, message: string) {
  assert(
    Object.is(actual, expected),
    `${message}：预期 ${String(expected)}，实际 ${String(actual)}`,
  );
}

function probe(owner = 0) {
  const result = probes.get(owner);
  assert(result, `覆盖层 ${owner} 应已挂载`);
  return result;
}

async function finishAnimation(owner = 0) {
  const props = probe(owner).props;
  await act(() => {
    if (props.afterClose) props.afterClose();
    else props.afterOpenChange?.(false);
  });
}

async function fixture(subject: Subject, count = 1, strict = false) {
  const host = document.createElement('div');
  document.getElementById('fixtures')!.append(host);
  const root = createRoot(host);
  const renders = Array<number>(count).fill(0);
  const openers: Opener[] = [];
  const holderCounts: number[] = [];
  const holders = new Set<React.ReactNode>();
  let contextValue: ReturnType<typeof useAntdOverlayContext>;
  const { useSubject } = subject;

  function Row({ index }: { index: number }) {
    renders[index]++;
    const [open, holder] = useSubject();
    openers[index] = open;
    return (
      <div data-row={index}>
        {index}
        {holder}
      </div>
    );
  }

  // 仅在测试内包装内部注册方法，所有调用仍委托真实 Provider。
  // 不给生产 API 添加统计字段，也不依赖 React Fiber 等私有实现。
  function RegistrationObserver({ children }: { children: React.ReactNode }) {
    const context = useAntdOverlayContext();
    assert(context, '内部 Context 应可用');
    const { addHolder, removeHolder } = context;
    // 保持和 Provider 相同的注册方法引用规则，更新默认属性不应更换注册方法。
    const methods = useMemo(
      () => ({
        addHolder(holder: React.ReactNode) {
          assert(!holders.has(holder), '同一 holder 不应重复注册');
          holders.add(holder);
          holderCounts.push(holders.size);
          addHolder(holder);
        },
        removeHolder(holder: React.ReactNode) {
          assert(holders.delete(holder), '只能注销已注册的 holder');
          holderCounts.push(holders.size);
          removeHolder(holder);
        },
      }),
      [addHolder, removeHolder],
    );
    const observed = useMemo(() => ({ ...context, ...methods }), [context, methods]);
    contextValue = observed;
    return <AntdOverlayContext.Provider value={observed}>{children}</AntdOverlayContext.Provider>;
  }

  // 保持 children 元素引用稳定，以区分 Provider 自身更新与父组件传入新 children。
  const rows = Array.from({ length: count }, (_, index) => <Row key={index} index={index} />);
  async function render(omit = -1, defaults: Omit<AntdOverlayProviderProps, 'children'> = {}) {
    const content = (
      <AntdOverlayProvider {...defaults}>
        <RegistrationObserver>{rows.filter((_, index) => index !== omit)}</RegistrationObserver>
      </AntdOverlayProvider>
    );
    await act(() => {
      root.render(strict ? <React.StrictMode>{content}</React.StrictMode> : content);
    });
  }

  await render();
  return {
    renders,
    openers,
    holderCounts,
    holders,
    render,
    context() {
      assert(contextValue, '内部 Context 应可用');
      return contextValue;
    },
    async open(props: InternalOverlayProps<ProbeProps> = {}, index = 0) {
      let result: Result | undefined;
      await act(() => {
        result = openers[index]({ owner: index, ...props });
      });
      assert(result, 'opener 应返回控制器或 Promise');
      // 包一层对象，避免 async 函数提前等待未结算的 Promise。
      return { result };
    },
    async close(index = 0) {
      await act(() => {
        probe(index).props.customClose();
      });
      if (subject.animated) await finishAnimation(index);
    },
    async dispose() {
      await act(() => {
        root.unmount();
      });
      host.remove();
    },
  };
}

async function checkList(subject: Subject, count: number, strict: boolean) {
  const f = await fixture(subject, count, strict);
  try {
    const idleHolders = f.holders.size;
    equal(idleHolders, 0, '未打开时 holder 数量');
    equal(f.holderCounts.length, 0, '未打开时不应调用注册或注销方法');
    equal(probes.size, 0, '未打开时覆盖层组件数量');
    const baseline = [...f.renders];
    const opener = f.openers[0];
    const { result } = await f.open({ title: '初始', payload: { first: 1, second: 2 } });
    const openHolders = f.holders.size;
    equal(openHolders, 1, '打开后 holder 数量');
    const instance = probe().instance;
    if (!(result instanceof Promise)) {
      await act(() => {
        result.update({ title: '更新', payload: { second: 3 } });
      });
      equal(probe().props.title, '更新', 'controller.update 生效');
      equal(probe().props.payload?.first, undefined, 'update 继续使用浅合并');
      equal(probe().instance, instance, 'update 不应重新挂载覆盖层');
    }
    await act(() => {
      probe().props.customClose();
    });
    if (result instanceof Promise) equal(await result, undefined, '取消时 Promise 结算');
    if (subject.animated) {
      equal(f.holders.size, 1, '关闭动画期间保留 holder');
      equal(probe().props.open, false, '关闭动画期间 open=false');
      equal(probe().instance, instance, '关闭动画期间不重新挂载');
      if (probe().props.afterOpenChange) {
        await act(() => {
          probe().props.afterOpenChange?.(true);
        });
        equal(f.holders.size, 1, 'Drawer 打开动画回调不能移除 holder');
      }
      await finishAnimation();
    }
    const closedHolders = f.holders.size;
    equal(closedHolders, 0, '关闭结束后移除 holder');
    equal(probes.size, 0, '关闭结束后卸载组件');
    equal(f.openers[0], opener, 'opener 引用稳定');
    equal(f.renders[0], baseline[0], '打开、更新和关闭均不应重新渲染调用行');
    const otherRenders = f.renders
      .slice(1)
      .reduce((sum, value, index) => sum + value - baseline[index + 1], 0);
    equal(otherRenders, 0, '其他 Item 的额外渲染次数');

    await f.open();
    assert(probe().instance !== instance, '完全关闭后再次打开应创建新组件');
    equal(probe().props.title, undefined, '再次打开不沿用已释放的属性');
    await f.open({}, 1);
    equal(f.holders.size, 2, '不同 Item 的实例互相独立');
    await f.render(0);
    equal(f.holders.size, 1, 'Item 卸载只清理自己的 holder');
    await f.close(1);
    equal(f.holders.size, 0, '剩余实例正常关闭');
    return { rows: count, strict, idleHolders, openHolders, closedHolders, otherRenders };
  } finally {
    await f.dispose();
  }
}

async function checkCreateProps(subject: GlobalSubject, useContact: ContactHook) {
  const error = new Error('属性生成失败');
  const submitError = new Error('确认失败');
  let calls = 0;
  let rowRenders = 0;
  let submitted = '';
  let refresh!: () => void;
  let current!: ContactOpener;
  const ContactRow = React.memo(function ContactRow(_props: { open: ContactOpener }) {
    rowRenders++;
    return null;
  });

  const f = await fixture({
    name: subject.name,
    animated: subject.animated,
    useSubject() {
      const [tick, setTick] = useState(0);
      refresh = () => setTick((n) => n + 1);
      const account = tick < 20 ? 'A' : tick === 20 ? 'B' : 'C';
      current = useContact((id, zIndex = 7) => {
        calls++;
        if (id === 'invalid') throw error;
        return {
          zIndex,
          title: account + '/' + id,
          payload: { first: 1, second: 2 },
          customOk: (value) => {
            if (value === 'throw') throw submitError;
            if (value === 'reject') return Promise.reject(submitError);
            submitted = [account, id, value].join('/');
            return Promise.resolve();
          },
        };
      });
      // 每次父组件更新都新建行元素，确保由 memo 判断是否复用。
      return [() => current('u1'), <ContactRow open={current} />];
    },
  });
  try {
    const first = current;
    for (let i = 0; i < 20; i++) {
      await act(refresh);
      equal(current, first, '内联生成函数变化时 opener 保持稳定');
    }
    equal(f.renders[0], 21, '父组件实际完成 20 次更新');
    equal(rowRenders, 1, '只接收 opener 的 memo 行无额外渲染');
    equal(calls, 0, '渲染期间不生成属性');
    equal(f.holderCounts.length, 0, '未打开时不注册 holder');

    let result!: Result;
    await act(() => {
      result = first('u1');
    });
    equal(result instanceof Promise, !!subject.promise, '保留打开函数的返回类型');
    equal(calls, 1, '首次打开只生成一次');
    equal(probe().props.title, 'B/u1', '首次获得的 opener 读取最新账号');
    equal(probe().props.zIndex, 7, '生成函数的默认参数生效');
    const instance = probe().instance;
    await act(refresh);
    if (!(result instanceof Promise)) {
      const controller = result;
      await act(() => controller.update({ payload: { second: 3 } }));
      equal(probe().props.payload?.first, undefined, '控制器仍浅合并');
    }
    equal(calls, 1, '账号变化和 update 不重新生成属性');
    equal(probe().props.title, 'B/u1', '已打开的属性不随账号变化');

    if (subject.promise) {
      const failed = first('invalid');
      assert(failed instanceof Promise, '生成失败仍返回 Promise');
      equal(await failed.catch((reason) => reason), error, '生成失败以原错误拒绝');
    } else {
      let caught: unknown;
      try {
        first('invalid');
      } catch (reason) {
        caught = reason;
      }
      equal(caught, error, '普通 opener 同步抛出原错误');
    }
    equal(calls, 2, '生成失败不重试');
    equal(probe().instance, instance, '生成失败保留原实例');
    await act(async () => {
      await probe().props.customOk?.('room');
    });
    equal(submitted, 'B/u1/room', '提交使用打开时的账号和联系人');
    if (result instanceof Promise) equal(await result, 'room', '生成失败不抢占旧 Promise');
    if (subject.animated) {
      equal(probe().props.open, false, '关闭时先隐藏');
      equal(probe().instance, instance, '动画期间保留实例');
      equal(f.holders.size, 1, '动画期间仍注册 holder');
      await act(() => probe().props.afterOpenChange?.(true));
      equal(f.holders.size, 1, '打开动画回调不卸载');
      await finishAnimation();
    }
    equal(f.holders.size, 0, '关闭后清理 holder');
    equal(calls, 2, '关闭不重新生成属性');
    await act(() => {
      result = first('u2', 9);
    });
    equal(probe().props.title, 'C/u2', '下次打开使用新账号与联系人');
    equal(probe().props.zIndex, 9, '打开函数转发全部参数');
    equal(calls, 3, '再次打开只生成一次');
    if (!(result instanceof Promise)) {
      for (const value of ['throw', 'reject']) {
        let failure: unknown;
        await act(async () => {
          try {
            await probe().props.customOk?.(value);
          } catch (reason) {
            failure = reason;
          }
        });
        equal(failure, submitError, '确认失败透传原错误');
        equal(probe().props.open, true, '确认失败后保持打开');
      }
      await act(result.close);
    } else {
      await act(() => probe().props.customClose());
      equal(await result, undefined, '取消不等待动画');
    }
    equal(f.holders.size, subject.animated ? 1 : 0, '再次打开仍遵循组件关闭策略');
    if (subject.animated) await finishAnimation();
    equal(f.holders.size, 0, '关闭完成后清理 holder');
    const pending = await f.open();
    equal(f.renders[0], 22, '生成属性、提交和关闭不应额外渲染调用方');
    await f.render(0);
    if (pending.result instanceof Promise)
      equal(await pending.result, undefined, '卸载结算未完成的 Promise');
    equal(f.holders.size, 0, '卸载后清理 holder');
    equal(rowRenders, 1, '生命周期内 opener 保持稳定');
  } finally {
    await f.dispose();
  }
}

async function checkLayoutOpen(subject: GlobalSubject) {
  let switchAccount!: () => void;
  let submitted = '';

  function OpenOnMount({ open }: { open: ContactOpener }) {
    useLayoutEffect(() => {
      open('u1');
    }, [open]);
    return null;
  }

  const f = await fixture({
    name: subject.name,
    useSubject() {
      const [account, setAccount] = useState('A');
      switchAccount = () => setAccount('B');
      const open = subject.direct((id) => ({
        title: account + '/' + id,
        customOk: (value) => {
          submitted = [account, id, value].join('/');
        },
      }));
      return [() => open('u1'), account === 'B' ? <OpenOnMount open={open} /> : null];
    },
  });
  try {
    await act(switchAccount);
    equal(probe().props.title, 'B/u1', '子组件在布局阶段打开时使用本次提交的账号');
    await act(() => probe().props.customOk?.('room'));
    equal(submitted, 'B/u1/room', '确认回调也使用本次提交的账号');
  } finally {
    await f.dispose();
  }
}

async function checkFactoryOptions(promise: boolean, animation: boolean, customAdapter = true) {
  const options: publicApi.UseOverlayOptions<ProbeProps> = {
    animation,
    defaultProps: { title: '默认', zIndex: 7 },
  };
  if (customAdapter) {
    options.propsAdapter = (props, state) => ({
      ...props,
      open: state.open,
      customClose: state.onClose,
      afterClose: state.onAnimationEnd,
    });
  }
  const usePanel: ContactHook = promise
    ? publicApi.generateUsePromiseOverlayHook(Probe, options).useGlobalPromiseOverlay
    : publicApi.generateUseOverlayHook(Probe, options).useGlobalOverlay;
  const f = await fixture({
    name: '工厂配置',
    useSubject() {
      const open = usePanel((title) => ({ title }));
      return [() => open('本次'), null];
    },
  });
  try {
    const { result } = await f.open();
    equal(probe().props.title, '本次', '生成属性覆盖工厂默认属性');
    equal(probe().props.zIndex, 7, '保留未覆盖的工厂默认属性');
    equal(!!probe().props.afterClose, customAdapter, '仅自定义适配器提供动画结束回调');
    await f.close();
    if (result instanceof Promise) equal(await result, undefined, '取消不等待卸载');
    const waitForAnimation = customAdapter && animation;
    equal(f.holders.size, waitForAnimation ? 1 : 0, '仅启用动画的自定义适配器等待回调');
    if (waitForAnimation) await finishAnimation();
    equal(f.holders.size, 0, '关闭完成后清理 holder');
  } finally {
    await f.dispose();
  }
}

function deferred() {
  let resolve!: () => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<void>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

async function checkPromise(subject: Subject) {
  const f = await fixture(subject);
  async function open(customOk?: ProbeProps['customOk']) {
    const { result } = await f.open({ customOk });
    assert(result instanceof Promise, 'Promise opener 返回 Promise');
    return { promise: result };
  }
  async function finishClose() {
    if (subject.animated) {
      equal(f.holders.size, 1, 'Promise 已结算时关闭动画仍保留 holder');
      await finishAnimation();
    }
    equal(f.holders.size, 0, '完成关闭后 holder 清零');
  }
  try {
    const returnsDifferentValue: () => void = () => '返回值不作为结果';
    for (const customOk of [undefined, returnsDifferentValue]) {
      const { promise } = await open(customOk);
      await act(() => {
        probe().props.customOk?.('用户入参');
      });
      equal(await promise, '用户入参', 'Promise 解析为 customOk 入参');
      await finishClose();
    }

    const pending = deferred();
    const asyncOk = await open(() => pending.promise);
    let okResult: void | Promise<void> = undefined;
    let settled = false;
    void asyncOk.promise.then(() => {
      settled = true;
    });
    await act(() => {
      okResult = probe().props.customOk?.('异步入参');
    });
    equal(settled, false, '异步 customOk 完成前不结算');
    equal(probe().props.open, true, '异步 customOk 完成前保持打开');
    await act(async () => {
      pending.resolve();
      await okResult;
    });
    equal(await asyncOk.promise, '异步入参', '异步成功解析为入参');
    await finishClose();

    for (const asynchronous of [false, true]) {
      const error = new Error('预期错误');
      const failed = await open(() => {
        if (asynchronous) return Promise.reject(error);
        throw error;
      });
      const caught = failed.promise.catch((reason: unknown) => reason);
      let forwarded: unknown;
      await act(async () => {
        try {
          await probe().props.customOk?.('失败入参');
        } catch (reason) {
          forwarded = reason;
        }
      });
      equal(await caught, error, '外层 Promise 透传同一错误');
      equal(forwarded, error, 'customOk 透传同一错误');
      equal(probe().props.open, true, '失败后保持打开');
      equal(f.holders.size, 1, '失败后保留 holder');
      await f.close();
    }

    const first = await open();
    const second = await open();
    equal(await first.promise, undefined, '重复打开抢占前一个 Promise');
    equal(f.holders.size, 1, '重复打开不重复注册');
    const callbacks = probe().props;
    await act(() => {
      callbacks.customOk?.('第二次');
      callbacks.customClose();
    });
    equal(await second.promise, '第二次', '同一 Promise 仅结算一次');
    await finishClose();

    const unmounted = await open();
    await f.render(0);
    equal(await unmounted.promise, undefined, '调用方卸载结算 undefined');
    equal(f.holders.size, 0, '卸载清理 holder');
  } finally {
    await f.dispose();
  }
}

async function checkContext(subject: Subject) {
  const f = await fixture(subject);
  try {
    const original = f.context();
    const baseline = f.renders[0];
    const manual = <span key="manual">内部注册观察</span>;
    await act(() => {
      original.addHolder(manual);
    });
    equal(f.holders.has(manual), true, '内部 addHolder 已执行');
    equal(f.renders[0], baseline, '其他 holder 更新不影响内部 Hook');
    await act(() => {
      original.removeHolder(manual);
    });
    equal(f.holders.size, 0, '内部 removeHolder 已执行');
    equal(f.context().addHolder, original.addHolder, 'addHolder 引用稳定');
    equal(f.context().removeHolder, original.removeHolder, 'removeHolder 引用稳定');
    const defaults = {
      defaultModalProps: { zIndex: 2001 },
      defaultDrawerProps: { zIndex: 2002 },
      defaultTourProps: { zIndex: 2003 },
    };
    await f.render(-1, defaults);
    await f.open();
    const expected = subject.name.includes('Modal')
      ? 2001
      : subject.name.includes('Drawer')
        ? 2002
        : 2003;
    equal(probe().props.zIndex, expected, '默认配置变化仍传递给覆盖层');
    const registrations = f.holderCounts.length;
    const unrelated = subject.name.includes('Modal') ? 'defaultDrawerProps' : 'defaultModalProps';
    await f.render(-1, { ...defaults, [unrelated]: { zIndex: 4000 } });
    equal(f.holderCounts.length, registrations, '其他类型的默认属性变化不应重新注册 holder');
    await f.render(-1, {
      defaultModalProps: { zIndex: 3001 },
      defaultDrawerProps: { zIndex: 3002 },
      defaultTourProps: { zIndex: 3003 },
    });
    equal(probe().props.zIndex, expected + 1000, '已打开覆盖层接收最新默认配置');
    await f.close();
  } finally {
    await f.dispose();
  }
}

function AnimatedModal(props: ProbeProps) {
  return (
    <>
      <Probe {...props} />
      <Modal
        open={props.open}
        onCancel={props.customClose}
        afterClose={props.afterClose}
        afterOpenChange={props.afterOpenChange}
      >
        真实 Modal 动画回归
      </Modal>
    </>
  );
}

function AnimatedDrawer(props: ProbeProps) {
  return (
    <>
      <Probe {...props} />
      <Drawer open={props.open} onClose={props.customClose} afterOpenChange={props.afterOpenChange}>
        真实 Drawer 动画回归
      </Drawer>
    </>
  );
}

async function until(check: () => boolean) {
  for (let attempt = 0; attempt < 100 && !check(); attempt++) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
  }
  assert(check(), '等待真实动画回调超时');
}

async function checkAnimation(subject: Subject) {
  const f = await fixture(subject);
  try {
    let opened = false;
    let closed = false;
    const { result } = await f.open({
      afterOpenChange: (open) => {
        if (open) opened = true;
        else closed = true;
      },
      afterClose: () => {
        closed = true;
      },
    });
    await until(() => opened);
    await act(() => {
      probe().props.customClose();
    });
    if (result instanceof Promise) equal(await result, undefined, '真实弹窗取消时立即结算 Promise');
    equal(closed, false, '关闭决策时 CSS 动画尚未结束');
    equal(f.holders.size, 1, '真实 CSS 动画期间保留 holder');
    await until(() => f.holders.size === 0);
    equal(closed, true, '真实动画回调已经执行');
    equal(probes.size, 0, '真实动画结束后卸载覆盖层');
  } finally {
    await f.dispose();
  }
}

const output = document.getElementById('results')!;
const results: { name: string; passed: boolean; details?: unknown; error?: string }[] = [];
async function run(name: string, check: () => Promise<unknown>) {
  try {
    results.push({ name, passed: true, details: await check() });
  } catch (error) {
    results.push({
      name,
      passed: false,
      error: error instanceof Error ? error.stack : String(error),
    });
  }
  output.textContent = JSON.stringify(results, null, 2);
}

await run('公开 API 不暴露内部 Context', async () => {
  for (const name of ['useAntdOverlayContext', 'AntdOverlayContext']) {
    equal(name in publicApi, false, `${name} 不应出现在包入口`);
  }
});

for (const subject of subjects) {
  await run(subject.name + '：按业务参数打开', () => checkCreateProps(subject, subject.direct));
  await run(subject.name + '：工厂按业务参数打开', () => checkCreateProps(subject, subject.bound));
  await run(subject.name + '：切换账号时子组件在布局阶段打开', () => checkLayoutOpen(subject));
}
await run('useGlobalModal：生成的同名组件属性不作为 Hook 选项解析', async () => {
  function CustomModal({
    animation,
    defaultProps,
    ...props
  }: ProbeProps & {
    animation?: boolean;
    defaultProps?: string;
  }) {
    return <Probe {...props} title={String(animation) + '/' + defaultProps} />;
  }
  const f = await fixture({
    name: 'useGlobalModal',
    useSubject() {
      const open = useGlobalModal(CustomModal, () => ({
        animation: false,
        defaultProps: '组件属性',
      }));
      return [open, null];
    },
  });
  try {
    await f.open();
    equal(probe().props.title, 'false/组件属性', '组件收到完整的生成属性');
    await f.close();
    equal(f.holders.size, 1, '组件的 animation 字段不改变 Modal 关闭策略');
    await finishAnimation();
    equal(f.holders.size, 0, '等待 afterClose 后卸载');
  } finally {
    await f.dispose();
  }
});
for (const useOverlayHook of [useGlobalOverlay<ProbeProps>, useGlobalPromiseOverlay<ProbeProps>]) {
  await run(useOverlayHook.name + '：旧对象选项保留默认值和动画策略', async () => {
    const f = await fixture({
      name: useOverlayHook.name,
      useSubject() {
        const open = useOverlayHook(Probe, {
          title: '顶层',
          defaultProps: { title: '默认', zIndex: 8 },
        });
        return [open, null];
      },
    });
    try {
      const { result } = await f.open();
      equal(probe().props.title, '顶层', '旧对象顶层属性优先于 defaultProps');
      equal(probe().props.zIndex, 8, '旧对象保留其他默认值');
      await f.close();
      if (result instanceof Promise) equal(await result, undefined, '取消时结算');
      equal(probe().props.open, false, '旧对象选项省略 animation 时仍等待结束通知');
      await f.render(0);
      equal(f.holders.size, 0, '卸载清理等待中的 holder');
    } finally {
      await f.dispose();
    }
  });
}
for (const promise of [false, true]) {
  await run(`工厂默认适配器不等待动画：promise=${promise}`, () =>
    checkFactoryOptions(promise, true, false),
  );
  for (const animation of [false, true]) {
    await run(`工厂自定义适配器：promise=${promise}, animation=${animation}`, () =>
      checkFactoryOptions(promise, animation),
    );
  }
}
await run('useGlobalModal：旧对象选项 animation=false 直接卸载', async () => {
  const f = await fixture({
    name: 'useGlobalModal',
    useSubject: () => [useGlobalModal(Probe, { animation: false }), null],
  });
  try {
    await f.open();
    await f.close();
    equal(f.holders.size, 0, '旧选项不等待 afterClose');
  } finally {
    await f.dispose();
  }
});

await run('useGlobalModal：同步操作与选项更新', async () => {
  let change!: () => void;
  const f = await fixture({
    name: 'useGlobalModal',
    useSubject() {
      const [changed, setChanged] = useState(false);
      change = () => setChanged(true);
      const open = useGlobalModal(Probe, {
        animation: !changed,
        defaultProps: { title: '默认标题', ...(changed && { zIndex: 8 }) },
        title: changed ? '新标题' : '原标题',
      });
      return [open, null];
    },
  });
  try {
    const first = f.openers[0];
    let controller!: OverlayController<ProbeProps>;
    await act(() => {
      const result = first({ payload: { first: 1 } });
      assert(!(result instanceof Promise), '普通 opener 返回控制器');
      controller = result;
      controller.update({ payload: { second: 2 } });
    });
    equal(f.holders.size, 1, '首次提交前更新只留下一个 holder');
    equal(probe().props.title, '原标题', '顶层选项覆盖默认属性');
    equal(probe().props.payload?.first, undefined, '同步更新仍然浅合并');
    await act(change);
    equal(f.openers[0], first, '选项变化保持 opener 引用');
    await act(() => controller.update({}));
    equal(probe().props.title, '原标题', 'update 保留已存属性');
    equal(probe().props.zIndex, 8, 'update 合并最新默认属性');
    await act(controller.close);
    equal(f.holders.size, 0, 'close 读取最新的动画配置');
    await act(() => controller.update({ title: '过期' }));
    equal(f.holders.size, 0, '完成卸载后更新不能重新挂载');
    await f.open();
    equal(probe().props.title, '新标题', '下次打开使用新选项');
    await f.close();
    equal(f.holders.size, 0, '新实例可正常关闭');
  } finally {
    await f.dispose();
  }
});

await run('useGlobalPromiseOverlay：更换适配器不抢占 Promise', async () => {
  let change!: () => void;
  const f = await fixture({
    name: 'useGlobalPromiseOverlay',
    useSubject() {
      const [prefix, setPrefix] = useState('A');
      change = () => setPrefix('B');
      const open = useGlobalPromiseOverlay<ProbeProps>(Probe, {
        animation: false,
        propsAdapter: (props, state) => ({
          ...props,
          title: prefix + props?.title,
          open: state.open,
          customClose: state.onClose,
        }),
      });
      return [open, null];
    },
  });
  try {
    const { result } = await f.open({ title: '1' });
    const instance = probe().instance;
    equal(probe().props.title, 'A1', '首次渲染使用初始适配器');
    await act(change);
    equal(probe().props.title, 'B1', '已打开的组件接收新适配器');
    equal(probe().instance, instance, '相同 key 保留组件状态');
    await act(() => probe().props.customOk?.('完成'));
    equal(await result, '完成', '重注册 holder 不结算已有 Promise');
    equal(f.holders.size, 0, '提交后释放实例');
  } finally {
    await f.dispose();
  }
});

await run('useGlobalPromiseModal：StrictMode 中布局阶段打开与卸载', async () => {
  let pending!: Promise<string | undefined>;
  const f = await fixture(
    {
      name: 'useGlobalPromiseModal',
      useSubject() {
        const open = useGlobalPromiseModal(Probe);
        useLayoutEffect(() => {
          pending ??= open({ title: '首次打开' });
        }, [open]);
        return [open, null];
      },
    },
    1,
    true,
  );
  try {
    equal(f.holders.size, 1, '重放副作用后保留一个 holder');
    equal(probe().props.title, '首次打开', '布局阶段打开生效');
    await act(() => probe().props.customOk?.('确认'));
    equal(await pending, '确认', '重放副作用不提前取消');
    const previous = f.openers[0];
    const { result } = await f.open();
    await f.render(0);
    equal(await result, undefined, '真正卸载时结算当前 Promise');
    equal(await previous(), undefined, '卸载后调用旧 opener 不留下未结算的 Promise');
    equal(f.holders.size, 0, '旧 opener 不注册 holder');
  } finally {
    await f.dispose();
  }
});

for (const subject of subjects) {
  await run(`${subject.name}：10,000 个 Item`, () => checkList(subject, 10_000, false));
  await run(`${subject.name}：StrictMode`, () => checkList(subject, 3, true));
  if (subject.promise) await run(`${subject.name}：Promise 语义`, () => checkPromise(subject));
  if (!subject.name.endsWith('Overlay'))
    await run(`${subject.name}：Context 隔离和默认配置`, () => checkContext(subject));
}
for (const subject of [
  { name: 'useModal', useSubject: () => useModal(Probe), animated: true },
  { name: 'useDrawer', useSubject: () => useDrawer(Probe), animated: true },
  { name: 'useTour', useSubject: () => useTour(Probe) },
  { name: 'usePromiseModal', useSubject: () => usePromiseModal(Probe), animated: true },
  { name: 'usePromiseDrawer', useSubject: () => usePromiseDrawer(Probe), animated: true },
]) {
  await run(`${subject.name}：局部 Hook 的 Context 隔离`, () => checkContext(subject));
}
// 复用相同的 Promise 和真实动画断言，确保新重载没有改变原有的关闭链路。
const copyProps = (props: InternalOverlayProps<ProbeProps> = {}) => ({ ...props });
for (const subject of [
  {
    name: 'useGlobalPromiseOverlay',
    useSubject: () => [useGlobalPromiseOverlay(Probe, copyProps), null] as const,
  },
  {
    name: 'useGlobalPromiseModal',
    useSubject: () => [useGlobalPromiseModal(Probe, copyProps), null] as const,
    animated: true,
  },
  {
    name: 'useGlobalPromiseDrawer',
    useSubject: () => [useGlobalPromiseDrawer(Probe, copyProps), null] as const,
    animated: true,
  },
]) {
  await run(subject.name + '：函数重载的 Promise 语义', () => checkPromise(subject));
}
for (const subject of [
  { name: 'useGlobalModal', useSubject: () => [useGlobalModal(AnimatedModal), null] as const },
  { name: 'useGlobalDrawer', useSubject: () => [useGlobalDrawer(AnimatedDrawer), null] as const },
  {
    name: 'useGlobalPromiseModal',
    useSubject: () => [useGlobalPromiseModal(AnimatedModal), null] as const,
  },
  {
    name: 'useGlobalPromiseDrawer',
    useSubject: () => [useGlobalPromiseDrawer(AnimatedDrawer), null] as const,
  },

  {
    name: 'useGlobalModal 函数重载',
    useSubject: () => [useGlobalModal(AnimatedModal, copyProps), null] as const,
  },
  {
    name: 'useGlobalDrawer 函数重载',
    useSubject: () => [useGlobalDrawer(AnimatedDrawer, copyProps), null] as const,
  },
  {
    name: 'useGlobalPromiseModal 函数重载',
    useSubject: () => [useGlobalPromiseModal(AnimatedModal, copyProps), null] as const,
  },
  {
    name: 'useGlobalPromiseDrawer 函数重载',
    useSubject: () => [useGlobalPromiseDrawer(AnimatedDrawer, copyProps), null] as const,
  },
]) {
  await run(`${subject.name}：真实 Ant Design 关闭动画`, () => checkAnimation(subject));
}
output.dataset.status = results.every((result) => result.passed) ? 'passed' : 'failed';
