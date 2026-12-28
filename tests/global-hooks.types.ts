// 仅由 tsc 检查，覆盖包入口的重载、上下文类型和工厂绑定。
import type { FC } from 'react';
import {
  generateUseDrawerHook,
  generateUseModalHook,
  generateUseOverlayHook,
  generateUsePromiseDrawerHook,
  generateUsePromiseModalHook,
  generateUsePromiseOverlayHook,
  generateUseTourHook,
  useGlobalDrawer,
  useGlobalModal,
  useGlobalOverlay,
  useGlobalPromiseDrawer,
  useGlobalPromiseModal,
  useGlobalPromiseOverlay,
  useGlobalTour,
  useModal,
  type CustomModalProps,
  type CustomOverlayProps,
  type InternalOverlayProps,
  type OverlayController,
  type OverlayOpener,
  type PromiseOverlayOpener,
  type UsePromiseDrawerOptions,
  type UsePromiseModalOptions,
  type UsePromiseOverlayOptions,
} from '../src';

interface SelectProps extends CustomOverlayProps<string[]> {
  hostWxid: string;
  initialValue?: string[];
}

declare const Select: FC<SelectProps>;
declare function expectType<T>(value: T): void;

const openInvite = useGlobalModal(Select, (wxid: string) => ({
  hostWxid: 'B',
  customOk: async ([roomId]) => {
    expectType<string>(roomId);
    // @ts-expect-error roomId 由组件推断为 string，不能退化成 any
    expectType<number>(roomId);
    expectType<string>(wxid);
  },
}));
expectType<OverlayController<SelectProps>>(openInvite('u1'));
// @ts-expect-error 邀请必须指定联系人
openInvite();
// @ts-expect-error 邀请只接受一个字符串
openInvite(['u1']);
// @ts-expect-error 生成的属性必须包含 hostWxid
useGlobalModal(Select, (ids: string[]) => ({ initialValue: ids }));
// @ts-expect-error 生成的属性需要匹配组件字段类型
useGlobalModal(Select, (id: number) => ({ hostWxid: id }));
// @ts-expect-error 生成函数直接返回组件属性，不能把必填属性放进选项的 defaultProps
useGlobalModal(Select, () => ({ defaultProps: { hostWxid: 'B' } }));
// @ts-expect-error 不支持第三个参数
useGlobalModal(Select, () => ({ hostWxid: 'B' }), { animation: false });

interface SelectContactProps extends CustomModalProps<string[]> {
  hostWxid: string;
  initialValue?: string[];
}
declare const SelectContact: FC<SelectContactProps>;
const openCreate = useGlobalModal(SelectContact, (initialValue: string[] = []) => ({
  hostWxid: 'B',
  initialValue,
  customOk: (ids) => {
    expectType<string[]>(ids);
    // @ts-expect-error customOk 的入参必须是数组
    expectType<string>(ids);
  },
}));
expectType<OverlayController<SelectContactProps>>(openCreate());
openCreate(['u1']);
// @ts-expect-error 默认值保留可选参数的类型限制
openCreate('u1');

const openWithDefaults = useGlobalModal(Select, (hostWxid = 'A') => ({
  hostWxid,
}));
openWithDefaults();
openWithDefaults('B');
// @ts-expect-error 不带类型标注的默认值也应推断出 string
openWithDefaults(1);

// 组件字段可以与函数自身的属性同名。
type NamedProps = SelectProps & { name: string; length: number };
declare const Named: FC<NamedProps>;
const openNamed = useGlobalModal(Named, (name: string) => ({
  hostWxid: 'B',
  name,
  length: name.length,
}));
expectType<OverlayController<NamedProps>>(openNamed('u1'));

const create = (hostWxid: string, initialValue?: string[]) => ({ hostWxid, initialValue });
const modal = generateUseModalHook(Select);
const promises = generateUsePromiseModalHook(Select);
const overlay = generateUseOverlayHook(Select, { defaultProps: { hostWxid: 'default' } });

// 两种写法返回的 opener 参数不同，调用 Hook 时必须能确定使用哪一种。
declare const enabled: boolean;
declare const maybeCreate: typeof create | undefined;
// @ts-expect-error 不能在生成函数和对象选项之间切换
useGlobalModal(Select, enabled ? (hostWxid: string) => ({ hostWxid }) : { animation: false });
// @ts-expect-error 生成函数不能为 undefined
useGlobalPromiseDrawer(Select, maybeCreate);
// @ts-expect-error 工厂入口也不能混用生成函数和对象选项
overlay.useGlobalOverlay(enabled ? create : { animation: false });
// @ts-expect-error Promise 工厂的生成函数也必须存在
promises.useGlobalPromiseModal(maybeCreate);
// @ts-expect-error 显式指定生成函数类型时，必须实际传入该函数
useGlobalModal<SelectProps, typeof create>(Select);
// @ts-expect-error 不能用对象选项代替指定的生成函数
modal.useGlobalModal<typeof create>({ animation: false });
expectType<OverlayOpener<SelectProps>>(
  useGlobalModal(Select, enabled ? { animation: false } : undefined),
);
expectType<OverlayOpener<SelectProps>>(modal.useGlobalModal(undefined));

const ordinary = [
  useGlobalDrawer(Select, create),
  useGlobalTour(Select, create),
  useGlobalOverlay(Select, create),
  modal.useGlobalModal(create),
  generateUseDrawerHook(Select).useGlobalDrawer(create),
  generateUseTourHook(Select).useGlobalTour(create),
  overlay.useGlobalOverlay(create),
];
const promise = [
  useGlobalPromiseModal(Select, create),
  useGlobalPromiseDrawer(Select, create),
  useGlobalPromiseOverlay(Select, create),
  promises.useGlobalPromiseModal(create),
  generateUsePromiseDrawerHook(Select).useGlobalPromiseDrawer(create),
  generateUsePromiseOverlayHook(Select).useGlobalPromiseOverlay(create),
];
for (const open of ordinary) {
  expectType<OverlayController<SelectProps>>(open('B'));
  open('B', ['u1']).close();
  // @ts-expect-error 普通版不返回 Promise
  open('B').then();
}
for (const open of promise) {
  expectType<Promise<string[] | undefined>>(open('B', ['u1']));
  // @ts-expect-error Promise 版不返回控制器
  open('B').close();
}
for (const open of [...ordinary, ...promise]) {
  // @ts-expect-error 首个参数必填
  open();
  // @ts-expect-error 第二个参数只接受字符串数组
  open('B', 'u1');
}

const openBound = promises.useGlobalPromiseModal((hostWxid: string, wxid = 'u1') => ({
  hostWxid,
  initialValue: [wxid],
  customOk: (ids) => {
    // @ts-expect-error 工厂入口也应从组件推断 customOk 入参
    expectType<number[]>(ids);
  },
}));
expectType<Promise<string[] | undefined>>(openBound('B'));
// @ts-expect-error 工厂入口也保留默认参数的类型
openBound('B', 1);
// @ts-expect-error 工厂的默认属性不能放宽生成函数的必填字段约束
overlay.useGlobalOverlay(() => ({ initialValue: [] }));

// 旧选项、显式泛型、无参和局部 Hook 均保持兼容。
expectType<OverlayOpener<SelectProps>>(useGlobalModal(Select));
expectType<OverlayOpener<SelectProps>>(useGlobalModal<SelectProps>(Select, { animation: false }));
// @ts-expect-error 仅指定旧签名的组件泛型时，不能把生成函数误判为旧选项
useGlobalModal<SelectProps>(Select, create);
expectType<OverlayOpener<SelectProps>>(modal.useGlobalModal({ defaultProps: { hostWxid: 'A' } }));
expectType<PromiseOverlayOpener<SelectProps>>(promises.useGlobalPromiseModal({ animation: false }));
// @ts-expect-error 对象选项仍校验 animation 类型
useGlobalDrawer(Select, { animation: 'off' });
// @ts-expect-error 对象选项的 defaultProps 保留组件字段约束
useGlobalPromiseOverlay(Select, { defaultProps: { initialValue: 'u1' } });
useGlobalModal(Select, {
  customOk: (ids) => {
    // @ts-expect-error 原有对象写法仍有上下文类型
    expectType<number[]>(ids);
  },
});
const openNoArgs = useGlobalPromiseModal(Select, () => ({ hostWxid: 'B' }));
openNoArgs();
// @ts-expect-error 零参数生成函数不接受额外参数
openNoArgs('u1');
const openRest = useGlobalPromiseModal(Select, (...ids: string[]) => ({
  hostWxid: 'B',
  initialValue: ids,
}));
expectType<Promise<string[] | undefined>>(openRest('u1', 'u2'));
// @ts-expect-error 剩余参数仍须满足生成函数的签名
openRest('u1', 2);
// @ts-expect-error 局部 Hook 仍然只接受对象选项
useModal(Select, create);

// 兼容 0.5.0 中把 Hook 本身传给业务封装的写法。
type LegacyPromiseHook<Options> = (
  component: FC<SelectProps>,
  options?: Options,
) => PromiseOverlayOpener<SelectProps>;
expectType<LegacyPromiseHook<UsePromiseModalOptions<SelectProps>>>(useGlobalPromiseModal);
expectType<LegacyPromiseHook<UsePromiseDrawerOptions<SelectProps>>>(useGlobalPromiseDrawer);
expectType<LegacyPromiseHook<UsePromiseOverlayOptions<SelectProps>>>(useGlobalPromiseOverlay);
const useSelect: typeof useGlobalPromiseModal<SelectContactProps> = useGlobalPromiseModal;
expectType<Promise<string[] | undefined>>(useSelect(SelectContact)({ hostWxid: 'A' }));
type WrongPromiseHook = (
  component: FC<SelectProps>,
  options?: UsePromiseModalOptions<SelectProps>,
) => PromiseOverlayOpener<SelectProps, number>;
// @ts-expect-error 旧签名的 Promise 结果仍由组件的 customOk 入参决定
expectType<WrongPromiseHook>(useGlobalPromiseModal);

// Parameters 仍然能从原有入口读取对象选项。
expectType<Parameters<typeof useGlobalModal>[1]>({ animation: false });
expectType<Parameters<typeof useGlobalPromiseModal>[1]>({ animation: false });
expectType<Parameters<typeof modal.useGlobalModal>[0]>({ animation: false });
expectType<Parameters<typeof promises.useGlobalPromiseModal>[0]>({ animation: false });
expectType<NonNullable<Parameters<typeof useGlobalPromiseModal>[1]>['animation']>(false);

// 即使 options 来自无类型的旧代码，打开参数仍由组件决定。
declare const legacyOptions: any;
const legacyOpens = [
  useGlobalModal(Select, legacyOptions),
  useGlobalDrawer(Select, legacyOptions),
  useGlobalTour(Select, legacyOptions),
  useGlobalOverlay(Select, legacyOptions),
  useGlobalPromiseModal(Select, legacyOptions),
  useGlobalPromiseDrawer(Select, legacyOptions),
  useGlobalPromiseOverlay(Select, legacyOptions),
  modal.useGlobalModal(legacyOptions),
  generateUseDrawerHook(Select).useGlobalDrawer(legacyOptions),
  generateUseTourHook(Select).useGlobalTour(legacyOptions),
  overlay.useGlobalOverlay(legacyOptions),
  promises.useGlobalPromiseModal(legacyOptions),
  generateUsePromiseDrawerHook(Select).useGlobalPromiseDrawer(legacyOptions),
  generateUsePromiseOverlayHook(Select).useGlobalPromiseOverlay(legacyOptions),
] as const;
declare const legacyArgs: Parameters<(typeof legacyOpens)[number]>;
expectType<[props?: InternalOverlayProps<SelectProps>]>(legacyArgs);
// @ts-expect-error 即使 options 是 any，打开时仍校验组件必填字段
useGlobalModal(Select, legacyOptions)({ initialValue: [] });
// @ts-expect-error 工厂返回的打开函数仍只接受组件属性
promises.useGlobalPromiseModal(legacyOptions)(['u1']);
