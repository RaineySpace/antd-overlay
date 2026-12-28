/**
 * @file usePromiseDrawer - Promise 风格的 Drawer 管理 Hook
 * @description
 * 在 usePromiseOverlay 上使用 Drawer 专用的 propsAdapter，行为与 useDrawer 完全对齐：
 * - opener 返回 `Promise<V | undefined>`
 * - customOk(value) → resolve(value)；非 OK 关闭 → resolve(undefined)；customOk 抛错 / reject → reject 透传
 *
 * @example
 * const [openPromiseDrawer, holder] = usePromiseDrawer(MyDrawer);
 * const result = await openPromiseDrawer({ title: 'Edit' });
 * if (result === undefined) return; // 用户取消
 */

import React, { useMemo } from 'react';

import { useAntdOverlayContext } from './AntdOverlayContext';
import {
  GlobalInput,
  GlobalOpener,
  OptionalCreator,
  splitGlobalInput,
  useGlobalOpener,
} from './globalOpener';
import { CustomDrawerProps, UseDrawerOptions, createDrawerPropsAdapter } from './useDrawer';
import { UseOverlayOptions } from './useOverlay';
import {
  PromiseOverlayOpener,
  rejectOpen,
  UsePromiseOverlayOptions,
  useGlobalPromiseOverlayBase,
  usePromiseOverlay,
} from './usePromiseOverlay';

/**
 * usePromiseDrawer 的配置选项（与 useDrawer 一致：不含 propsAdapter / keyPrefix）
 */
export type UsePromiseDrawerOptions<T extends CustomDrawerProps = CustomDrawerProps> =
  UseDrawerOptions<T>;

export function usePromiseDrawer<T extends CustomDrawerProps>(
  DrawerComponent: React.FC<T>,
  options?: UsePromiseDrawerOptions<T>,
): [PromiseOverlayOpener<T>, React.ReactNode] {
  const context = useAntdOverlayContext();
  const propsAdapter = useMemo(
    () => createDrawerPropsAdapter<T>(context?.defaultDrawerProps),
    [context?.defaultDrawerProps],
  );
  return usePromiseOverlay(DrawerComponent, {
    ...options,
    keyPrefix: 'use-drawer',
    propsAdapter,
  } as UsePromiseOverlayOptions<T>);
}

/**
 * 按业务参数打开 Drawer，返回引用稳定的打开函数。
 * @param input - 配置选项，或每次打开时同步生成本次组件属性的函数。
 * 请将 afterOpenChange 透传给 Drawer，在收到 false 时完成卸载。
 * 生成失败时返回被拒绝的 Promise，不抢占上次调用。
 */
export function useGlobalPromiseDrawer<
  T extends CustomDrawerProps,
  Creator extends OptionalCreator<T> = OptionalCreator<T>,
>(
  DrawerComponent: React.FC<T>,
  ...input: GlobalInput<UsePromiseDrawerOptions<T>, Creator>
): GlobalOpener<Creator, PromiseOverlayOpener<T>> {
  const { options, createProps } = splitGlobalInput(input);
  const context = useAntdOverlayContext();
  const propsAdapter = useMemo(
    () => createDrawerPropsAdapter<T>(context?.defaultDrawerProps),
    [context?.defaultDrawerProps],
  );
  const open = useGlobalPromiseOverlayBase(DrawerComponent, {
    ...options,
    keyPrefix: 'use-drawer',
    propsAdapter,
  } as UseOverlayOptions<T>);
  return useGlobalOpener(open, createProps, rejectOpen);
}

/**
 * 生成绑定了特定 Drawer 组件的 Promise Hook 工厂
 */
export function generateUsePromiseDrawerHook<T extends CustomDrawerProps>(
  DrawerComponent: React.FC<T>,
) {
  return {
    usePromiseDrawer: (options?: UsePromiseDrawerOptions<T>) =>
      usePromiseDrawer(DrawerComponent, options),
    useGlobalPromiseDrawer: <Creator extends OptionalCreator<T> = OptionalCreator<T>>(
      ...input: GlobalInput<UsePromiseDrawerOptions<T>, Creator>
    ) => useGlobalPromiseDrawer<T, Creator>(DrawerComponent, ...input),
  };
}
