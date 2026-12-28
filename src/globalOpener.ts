import { useCallback, useInsertionEffect, useRef } from 'react';
import type { CustomOverlayProps, InternalOverlayProps } from './useOverlay';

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

/** 只转换打开参数，选项和生命周期由原 Hook 处理。 */
export function useGlobalOpener<Props, Result, Creator extends Fn<Props> | void>(
  open: (props?: Props) => Result,
  createProps?: Creator,
  onError?: (error: unknown) => Result,
): GlobalOpener<Creator, typeof open>;
export function useGlobalOpener<Props, Result, Args extends unknown[]>(
  open: (props?: Props) => Result,
  createProps?: (...args: Args) => Props,
  onError?: (error: unknown) => Result,
) {
  // 子组件的布局副作用先于父组件执行。在提交阶段提前同步，避免读到旧值或未提交的值。
  const latest = useRef(createProps);
  useInsertionEffect(() => {
    latest.current = createProps;
  }, [createProps]);

  const openWithArgs = useCallback(
    (...args: Args) => {
      // 先生成再调用原 opener，失败时不会抢占已有的 Promise。
      let props: Props;
      try {
        props = latest.current!(...args);
      } catch (error) {
        if (onError) return onError(error);
        throw error;
      }
      return open(props);
    },
    [open, onError],
  );

  return createProps ? openWithArgs : open;
}
