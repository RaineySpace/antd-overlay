/**
 * @file usePromiseModal - Promise 风格的 Modal 管理 Hook
 * @description
 * 在 usePromiseOverlay 上使用 Modal 专用的 propsAdapter，行为与 useModal 完全对齐：
 * - opener 返回 `Promise<V | undefined>`
 * - customOk(value) → resolve(value)；非 OK 关闭 → resolve(undefined)；customOk 抛错 / reject → reject 透传
 *
 * @example
 * const [openConfirm, holder] = usePromiseModal(ConfirmModal);
 * const result = await openConfirm({ title: 'Confirm?' });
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
import { CustomModalProps, UseModalOptions, createModalPropsAdapter } from './useModal';
import { UseOverlayOptions } from './useOverlay';
import {
  PromiseOverlayOpener,
  rejectOpen,
  UsePromiseOverlayOptions,
  useGlobalPromiseOverlayBase,
  usePromiseOverlay,
} from './usePromiseOverlay';

/**
 * usePromiseModal 的配置选项（与 useModal 一致：不含 propsAdapter / keyPrefix）
 */
export type UsePromiseModalOptions<T extends CustomModalProps = CustomModalProps> =
  UseModalOptions<T>;

export function usePromiseModal<T extends CustomModalProps>(
  ModalComponent: React.FC<T>,
  options?: UsePromiseModalOptions<T>,
): [PromiseOverlayOpener<T>, React.ReactNode] {
  const context = useAntdOverlayContext();
  const propsAdapter = useMemo(
    () => createModalPropsAdapter<T>(context?.defaultModalProps),
    [context?.defaultModalProps],
  );
  return usePromiseOverlay(ModalComponent, {
    ...options,
    keyPrefix: 'use-modal',
    propsAdapter,
  } as UsePromiseOverlayOptions<T>);
}

/**
 * 按业务参数打开 Modal，返回引用稳定的打开函数。
 * @param input - 配置选项，或每次打开时同步生成本次组件属性的函数。
 * 请将 afterClose 透传给 Modal，以便在关闭动画结束后卸载。
 * 生成失败时返回被拒绝的 Promise，不抢占上次调用。
 */
export function useGlobalPromiseModal<
  T extends CustomModalProps,
  Creator extends OptionalCreator<T> = OptionalCreator<T>,
>(
  ModalComponent: React.FC<T>,
  ...input: GlobalInput<UsePromiseModalOptions<T>, Creator>
): GlobalOpener<Creator, PromiseOverlayOpener<T>> {
  const { options, createProps } = splitGlobalInput(input);
  const context = useAntdOverlayContext();
  const propsAdapter = useMemo(
    () => createModalPropsAdapter<T>(context?.defaultModalProps),
    [context?.defaultModalProps],
  );
  const open = useGlobalPromiseOverlayBase(ModalComponent, {
    ...options,
    keyPrefix: 'use-modal',
    propsAdapter,
  } as UseOverlayOptions<T>);
  return useGlobalOpener(open, createProps, rejectOpen);
}

/**
 * 生成绑定了特定 Modal 组件的 Promise Hook 工厂
 */
export function generateUsePromiseModalHook<T extends CustomModalProps>(
  ModalComponent: React.FC<T>,
) {
  return {
    usePromiseModal: (options?: UsePromiseModalOptions<T>) =>
      usePromiseModal(ModalComponent, options),
    useGlobalPromiseModal: <Creator extends OptionalCreator<T> = OptionalCreator<T>>(
      ...input: GlobalInput<UsePromiseModalOptions<T>, Creator>
    ) => useGlobalPromiseModal<T, Creator>(ModalComponent, ...input),
  };
}
