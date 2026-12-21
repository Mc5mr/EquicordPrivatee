/*
 * Follow Users — a Vencord/Equicord plugin
 * Based on "Follow User" by cegged <https://github.com/cegged>
 * Multi-user following by 6mr_.
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { useEffect, useState } from "@webpack/common";

export type TaskState = "running" | "completed" | "cancelled" | "failed";

export interface Task {
    id: string;
    kind: string;
    userId: string | null;
    channelId: string | null;
    state: TaskState;
    reason: string;
    startedAt: number;
    endedAt: number | null;
}

export interface DiagnosticEntry {
    id: number;
    at: number;
    stage: string;
    reason: string;
    userId: string | null;
    channelId: string | null;
}

const MAX_TASKS = 60;
const MAX_DIAGNOSTICS = 120;

let tasks: Task[] = [];
let diagnostics: DiagnosticEntry[] = [];
let sequence = 0;

const listeners = new Set<() => void>();

function emit() {
    for (const listener of listeners) {
        try { listener(); } catch { }
    }
}

export function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}

export function diagnostic(
    stage: string,
    reason: string,
    userId: string | null = null,
    channelId: string | null = null
) {
    diagnostics = [
        ...diagnostics,
        { id: ++sequence, at: Date.now(), stage, reason, userId, channelId }
    ].slice(-MAX_DIAGNOSTICS);
    emit();
}

export function beginTask(
    kind: string,
    userId: string | null = null,
    channelId: string | null = null
): string {
    const id = `${Date.now()}-${++sequence}`;
    tasks = [
        ...tasks,
        { id, kind, userId, channelId, state: "running", reason: "", startedAt: Date.now(), endedAt: null }
    ].slice(-MAX_TASKS);
    emit();
    return id;
}

export function endTask(id: string, state: TaskState, reason = "") {
    let changed = false;
    tasks = tasks.map(task => {
        if (task.id !== id || task.state !== "running") return task;
        changed = true;
        return { ...task, state, reason, endedAt: Date.now() };
    });
    if (changed) emit();
}

export function clearLog() {
    tasks = tasks.filter(task => task.state === "running");
    diagnostics = [];
    emit();
}

export function resetLog() {
    tasks = [];
    diagnostics = [];
    emit();
}

export function useLog() {
    const [, setTick] = useState(0);
    useEffect(() => subscribe(() => setTick(n => n + 1)), []);
    return {
        tasks: tasks.slice().reverse(),
        diagnostics: diagnostics.slice().reverse()
    };
}
