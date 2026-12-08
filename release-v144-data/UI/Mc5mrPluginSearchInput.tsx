/* Copyright (c) 2026 Mc5mr. SPDX-License-Identifier: GPL-3.0-or-later */
import { React } from "@webpack/common";

interface Props {
    className?: string;
    placeholder?: string;
    value: string;
    onChange(value: string): void;
    autoFocus?: boolean;
}

export function Mc5mrPluginSearchInput({ className, placeholder = "Search for a plugin...", value, onChange, autoFocus }: Props) {
    const [focused, setFocused] = React.useState(false);
    return (
        <div className={className} style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", minWidth: 0, minHeight: 42, boxSizing: "border-box", padding: "0 12px", border: `1px solid ${focused ? "var(--brand-500, #5865f2)" : "var(--input-border, var(--background-modifier-accent, #353535))"}`, borderRadius: 8, background: "var(--input-background, var(--background-base-lowest, #141414))", color: "var(--text-normal, #dbdee1)" }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" style={{ flexShrink: 0, opacity: 0.65, pointerEvents: "none" }}>
                <circle cx="10.5" cy="10.5" r="6.5" stroke="currentColor" strokeWidth="1.8" />
                <path d="m16 16 4.5 4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
            <input
                type="search"
                role="searchbox"
                aria-label={placeholder}
                placeholder={placeholder}
                value={value}
                onChange={event => onChange(event.currentTarget.value)}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                autoFocus={autoFocus}
                autoComplete="off"
                spellCheck={false}
                style={{ all: "unset", display: "block", width: "100%", minWidth: 0, flex: "1 1 0%", boxSizing: "border-box", height: 40, background: "transparent", color: "inherit", font: "inherit", fontSize: 14, lineHeight: "20px", caretColor: "currentColor" }}
            />
        </div>
    );
}
