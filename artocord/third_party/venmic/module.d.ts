/* SPDX-License-Identifier: MPL-2.0; Source: Vencord/venmic v7.2.5 lib/module.d.ts. Wrapped for Windows type checking only; Linux native implementation is not bundled. */
declare module "@vencord/venmic" {
type DefaultProps = 'node.name' | 'application.name';

type LiteralUnion<
	LiteralType,
	BaseType extends string,
> = LiteralType | (BaseType & Record<never, never>);

type Optional<
    Type, 
    Key extends keyof Type
> = Partial<Pick<Type, Key>> & Omit<Type, Key>;

export type Node<T extends string = never> = Record<LiteralUnion<T, string>, string>;

export interface LinkData
{
    include: Node[];
    exclude: Node[];

    only_speakers?: boolean;
    only_default_speakers?: boolean;

    ignore_devices?: boolean;
    
    mute?: boolean;
    workaround?: Node[];
}

export class PatchBay
{
    unlink(): void;
    unmute(): void;
    
    list<T extends string = DefaultProps>(props?: T[]): Node<T>[];
    link(data: Optional<LinkData, "exclude"> | Optional<LinkData, "include">): boolean;

    static hasPipeWire(): boolean;
}

}
