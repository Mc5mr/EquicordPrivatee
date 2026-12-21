/*
 * Follow Users — a Vencord/Equicord plugin
 * Based on "Follow User" by cegged <https://github.com/cegged>
 * Multi-user following by 6mr_.
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import type { SVGProps } from "react";

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, "width" | "height"> {
    width?: number;
    height?: number;
}

function Svg({ width = 24, height = 24, children, ...props }: IconProps) {
    return (
        <svg
            width={width}
            height={height}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            {...props}
        >
            {children}
        </svg>
    );
}

export function FollowIcon({ following, ...props }: IconProps & { following?: boolean; }) {
    return (
        <Svg {...props}>
            <circle cx="9" cy="8" r="4" />
            <path d="M2 20c0-3.6 3.1-6 7-6s7 2.4 7 6" />
            {following
                ? <path d="M16 11l2.2 2.2L22 9.5" />
                : <path d="M19 8v6M16 11h6" />}
        </Svg>
    );
}

export function FollowingIcon(props: IconProps) {
    return <FollowIcon following {...props} />;
}

export function UnfollowIcon(props: IconProps) {
    return (
        <Svg {...props}>
            <circle cx="9" cy="8" r="4" />
            <path d="M2 20c0-3.6 3.1-6 7-6s7 2.4 7 6" />
            <path d="M17 8l5 5M22 8l-5 5" />
        </Svg>
    );
}

export function JoinIcon(props: IconProps) {
    return (
        <Svg {...props}>
            <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" />
            <path d="M10 8l4 4-4 4M14 12H3" />
        </Svg>
    );
}

export function PauseIcon(props: IconProps) {
    return (
        <Svg {...props} fill="currentColor" stroke="none">
            <rect x="6" y="4" width="4" height="16" rx="1.2" />
            <rect x="14" y="4" width="4" height="16" rx="1.2" />
        </Svg>
    );
}

export const PauseBarsIcon = PauseIcon;

export function ResumeIcon(props: IconProps) {
    return (
        <Svg {...props} fill="currentColor" stroke="none">
            <path d="M7 4.5v15a1 1 0 0 0 1.5.86l12-7.5a1 1 0 0 0 0-1.72l-12-7.5A1 1 0 0 0 7 4.5z" />
        </Svg>
    );
}

export function TransparencyIcon(props: IconProps) {
    return (
        <Svg {...props}>
            <circle cx="12" cy="12" r="9" />
            <path d="M12 3v18" />
            <path d="M12 3a9 9 0 0 1 0 18" fill="currentColor" stroke="none" opacity={0.45} />
        </Svg>
    );
}

export function StarIcon({ filled, ...props }: IconProps & { filled?: boolean; }) {
    return (
        <Svg {...props} fill={filled ? "currentColor" : "none"}>
            <path d="M12 3.2l2.7 5.5 6 .9-4.4 4.2 1 6-5.3-2.8-5.4 2.8 1.1-6-4.4-4.2 6-.9z" />
        </Svg>
    );
}

export function DiagnosticsIcon(props: IconProps) {
    return (
        <Svg {...props}>
            <rect x="3" y="4" width="18" height="16" rx="3" />
            <path d="M7 10l3 2.5L7 15M12.5 15H17" />
        </Svg>
    );
}
