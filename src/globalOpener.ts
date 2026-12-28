import { useEffect, useId, useInsertionEffect, useRef } from 'react';
import { useAntdOverlayContext } from './AntdOverlayContext';
import type {
  CustomOverlayProps,
  InternalOverlayProps,
  PropsAdapter,
  UseOverlayOptions,
} from './useOverlay';

// 只约束返回值，业务参数从实际函数提取，保留默认值和剩余参数。
type Fn<Result = unknown> = (...args: never[]) => Result;
export type OptionalCreator<T extends CustomOverlayProps> = Fn<InternalOverlayProps<T>> | void;

// 用一个签名保留旧 Promise Hook 的类型推断。整个 Creator 都是函数时，
// 必须传入该函数，只有对象选项可以省略。元组判断避免对联合类型逐项分发。
// 选项分支保留 Creator 为内联 customOk 提供上下文，用 void 排除实际函数，
// 同时让 Parameters 仍能读取 Options 的字段。
export type GlobalInput<Options, Creator> = [Creator] extends [Fn]
  ? [createProps: Creator]
  : [options?: Options | (Creator & Options & void)];

// 旧 options 为 any 或 undefined 时，沿用原 opener。元组避免联合类型分发。
export type GlobalOpener<Creator, Open extends Fn> = [Creator] extends [void]
  ? Open
  : [Creator] extends [Fn]
    ? (...args: Parameters<Creator>) => ReturnType<Open>
    : Open;

export function splitGlobalInput<Options, Creator>(
  input: GlobalInput<Options, Creator>,
): { options?: Options; createProps?: Creator };
export function splitGlobalInput([input]: [unknown?]) {
  return typeof input === 'function' ? { createProps: input } : { options: input };
}

export type GlobalContext = NonNullable<ReturnType<typeof useAntdOverlayContext>>;

type GlobalPreset<T extends CustomOverlayProps> = {
  keyPrefix: string;
  defaultsKey: 'defaultModalProps' | 'defaultDrawerProps' | 'defaultTourProps';
  createAdapter: (context: GlobalContext) => PropsAdapter<T>;
};

type GlobalConfig<T extends CustomOverlayProps> = {
  Component: React.FC<T>;
  options?: UseOverlayOptions<T>;
  createProps?: OptionalCreator<T>;
  context: GlobalContext;
  preset?: GlobalPreset<T>;
};

export interface GlobalInstance<T extends CustomOverlayProps, Result> {
  open: (props?: InternalOverlayProps<T>) => Result;
  attach: () => void;
  detach: () => void;
  unmount: () => void;
}

export interface GlobalOwner<T extends CustomOverlayProps, Result = unknown> {
  id: string;
  config: GlobalConfig<T> | null;
  instance: GlobalInstance<T, Result> | null;
}

/** 每次 Hook 调用只保留入口和最近提交的配置，首次成功打开才创建实例。 */
export function useGlobalOpener<
  T extends CustomOverlayProps,
  Creator extends OptionalCreator<T>,
  Result,
>(
  Component: React.FC<T>,
  input: {
    options?: UseOverlayOptions<T> | Omit<UseOverlayOptions<T>, 'keyPrefix' | 'propsAdapter'>;
    createProps?: Creator;
  },
  createInstance: (owner: GlobalOwner<T>) => GlobalInstance<T, Result>,
  preset?: GlobalPreset<T>,
  onError?: (error: unknown) => Result,
): GlobalOpener<Creator, (props?: InternalOverlayProps<T>) => Result> {
  const context = useAntdOverlayContext();
  if (!context) {
    throw new Error(
      'useGlobalOverlay must be used within an AntdOverlayProvider. ' +
        'Please wrap your application with <AntdOverlayProvider>.',
    );
  }

  // 专用 Hook 从选项中省略 keyPrefix 和 propsAdapter，实际渲染时由 preset 提供。
  const options = input.options as UseOverlayOptions<T> | undefined;
  const { createProps } = input;
  const id = useId();
  type Entry = GlobalOwner<T, Result> & { open: Fn<Result> };
  const ref = useRef<Entry | null>(null);
  if (!ref.current) {
    const entry: Entry = {
      id,
      config: null,
      instance: null,
      open(...args: never[]) {
        const creator = entry.config?.createProps;
        let props: InternalOverlayProps<T> | undefined;
        try {
          // 生成失败时不能抢占已有的 Promise，也不创建实例。
          props = creator ? creator(...args) : args[0];
        } catch (error) {
          if (onError) return onError(error);
          throw error;
        }
        const instance = (entry.instance ??= createInstance(entry));
        const result = instance.open(props);
        // 外部可能仍持有卸载前的 opener，此时不能注册 holder 或留下未结算的 Promise。
        if (!entry.config) instance.unmount();
        return result;
      },
    };
    ref.current = entry;
  }
  const owner = ref.current;

  // 子组件的布局副作用可能立即调用 opener，只能读取已提交的配置。
  useInsertionEffect(() => {
    owner.config = { Component, options, createProps, context, preset };
    return () => {
      owner.config = null;
    };
  });

  // 仅响应当前类型的默认属性，避免无关配置变化导致已打开的 holder 重新排序。
  const defaults = preset && context[preset.defaultsKey];
  // 切换配置或 StrictMode 重放副作用时仍有已提交配置，只有真正卸载才释放实例。
  useEffect(() => {
    owner.instance?.attach();
    return () => {
      if (owner.config) owner.instance?.detach();
      else owner.instance?.unmount();
    };
  }, [
    owner,
    Component,
    context.addHolder,
    context.removeHolder,
    defaults,
    preset,
    options?.propsAdapter,
    options?.keyPrefix,
  ]);

  return owner.open as GlobalOpener<Creator, (props?: InternalOverlayProps<T>) => Result>;
}
