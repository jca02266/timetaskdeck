"use client";

import { useEffect, useMemo, useRef } from 'react';
import { getLogicalDate, useTaskStore, Task } from '@/store/useTaskStore';
import { syncLocalAgentSchedules, useNotification } from '@/hooks/useNotification';

function checkAndAutoStart(
    tasks: Task[],
    targetTimeStr: string,
    targetDateStr: string,
    targetDayNum: number,
    sendNotification: (id: string, title: string, body?: string) => void
) {
    const state = useTaskStore.getState();

    tasks.forEach(task => {
        if (task.status === 'completed' || !task.scheduledTime) return;

        const normalize = (t: string) => t.includes(':')
            ? t.split(':').map(p => p.padStart(2, '0')).join(':')
            : t.length === 4
                ? `${t.slice(0, 2)}:${t.slice(2)}`
                : t;

        const taskTime = normalize(task.scheduledTime);
        if (taskTime !== targetTimeStr) return;

        const isMatchingDate = !task.scheduledDate || task.scheduledDate === targetDateStr;
        const isMatchingDay = !task.scheduledDaysOfWeek ||
            task.scheduledDaysOfWeek.length === 0 ||
            task.scheduledDaysOfWeek.includes(targetDayNum);

        if (!isMatchingDate || !isMatchingDay) return;

        sendNotification(task.id, 'Task Schedule', task.name);

        const autoStart = task.autoStart ?? true;
        if (!autoStart) return;

        // Re-read fresh state before each move to avoid stale captures
        const fresh = useTaskStore.getState();
        if (fresh.currentTask?.recurringTaskId === task.id) return;
        if (fresh.backlogTasks.some(t => t.id === task.id)) {
            fresh.pickFromBacklog(task.id);
        } else if (fresh.recurringTasks.some(t => t.id === task.id)) {
            fresh.startRecurringTask(task.id);
        } else if (fresh.taskStack.some(t => t.id === task.id)) {
            fresh.moveTaskToLocation(task.id, 'current');
        }
    });
}

function startScheduledTask(taskId: string) {
    const state = useTaskStore.getState();
    if (state.currentTask?.id === taskId) return;
    if (state.backlogTasks.some(task => task.id === taskId)) {
        state.pickFromBacklog(taskId);
    } else if (state.recurringTasks.some(task => task.id === taskId)) {
        state.startRecurringTask(taskId);
    } else if (state.taskStack.some(task => task.id === taskId)) {
        state.moveTaskToLocation(taskId, 'current');
    }
}

export function NotificationManager() {
    const hasHydrated = useTaskStore(state => state.hasHydrated);
    const notificationMode = useTaskStore(state => state.notificationMode);
    const dayStartHour = useTaskStore(state => state.dayStartHour);
    const currentTask = useTaskStore(state => state.currentTask);
    const taskStack = useTaskStore(state => state.taskStack);
    const backlogTasks = useTaskStore(state => state.backlogTasks);
    const recurringTasks = useTaskStore(state => state.recurringTasks);
    const updateCurrentTime = useTaskStore(state => state.updateCurrentTime);
    const missedTaskWindowMinutes = useTaskStore(state => state.missedTaskWindowMinutes);
    const { sendNotification } = useNotification();
    const lastCheckMinute = useRef<string>('');
    const lastPublishedTime = useRef<string>('');
    const hasSettled = useRef(false);
    const checkedMissedMinutes = useRef<Set<string>>(new Set());
    const previousNotificationMode = useRef<'browser' | 'local-agent' | null>(null);

    // The running app tab polls the local agent for notification click commands.
    // This keeps the command in this tab and avoids opening another browser tab.
    useEffect(() => {
        if (!hasHydrated || notificationMode !== 'local-agent') return;
        let stopped = false;
        let polling = false;

        const poll = async () => {
            if (polling || stopped) return;
            polling = true;
            try {
                const response = await fetch('http://127.0.0.1:8765/command', { cache: 'no-store' });
                if (!response.ok) return;
                const command = await response.json() as { taskId?: string };
                if (!stopped && command.taskId) startScheduledTask(command.taskId);
            } catch {
                // The local agent may not be running; retry on the next poll.
            } finally {
                polling = false;
            }
        };

        void poll();
        const interval = window.setInterval(() => void poll(), 1000);
        return () => {
            stopped = true;
            window.clearInterval(interval);
        };
    }, [hasHydrated, notificationMode]);
    const schedulePayload = useMemo(() => {
        const byId = new Map<string, { id: string; name: string; scheduledTime: string; scheduledDate?: string; scheduledDaysOfWeek?: number[] }>();
        [...backlogTasks, ...recurringTasks, ...taskStack, ...(currentTask ? [currentTask] : [])].forEach(task => {
            if (task.status === 'completed' || !task.scheduledTime) return;
            const scheduledTime = task.scheduledTime.includes(':')
                ? task.scheduledTime.split(':').map(part => part.padStart(2, '0')).join(':')
                : task.scheduledTime.length === 4
                    ? `${task.scheduledTime.slice(0, 2)}:${task.scheduledTime.slice(2)}`
                    : task.scheduledTime;
            byId.set(task.id, {
                id: task.id,
                name: task.name,
                scheduledTime,
                scheduledDate: task.scheduledDate,
                scheduledDaysOfWeek: task.scheduledDaysOfWeek,
            });
        });
        return JSON.stringify([...byId.values()]);
    }, [backlogTasks, recurringTasks, taskStack, currentTask]);

    useEffect(() => {
        if (!hasHydrated) return;
        const previousMode = previousNotificationMode.current;
        previousNotificationMode.current = notificationMode;
        if (notificationMode !== 'local-agent') {
            if (previousMode === 'local-agent') void syncLocalAgentSchedules([]);
            return;
        }
        const sync = () => {
            const logicalDate = getLogicalDate(Date.now(), dayStartHour);
            const logicalDateKey = `${logicalDate.getFullYear()}-${String(logicalDate.getMonth() + 1).padStart(2, '0')}-${String(logicalDate.getDate()).padStart(2, '0')}`;
            const logicalDay = logicalDate.getDay();
            const schedules = (JSON.parse(schedulePayload) as Array<{
                id: string;
                name: string;
                scheduledTime: string;
                scheduledDate?: string;
                scheduledDaysOfWeek?: number[];
            }>)
                .filter(task =>
                    (!task.scheduledDate || task.scheduledDate === logicalDateKey) &&
                    (!task.scheduledDaysOfWeek?.length || task.scheduledDaysOfWeek.includes(logicalDay))
                )
                .map(task => {
                    const [hours = '0'] = task.scheduledTime.split(':');
                    const fireDate = new Date(logicalDate);
                    if (Number(hours) < dayStartHour) fireDate.setDate(fireDate.getDate() + 1);
                    const scheduledDate = `${fireDate.getFullYear()}-${String(fireDate.getMonth() + 1).padStart(2, '0')}-${String(fireDate.getDate()).padStart(2, '0')}`;
                    return { ...task, scheduledDate, logicalDate: logicalDateKey };
                });
            void syncLocalAgentSchedules(schedules, missedTaskWindowMinutes);
        };
        sync();
        // Retry after startup or agent restart, and keep the agent's snapshot fresh.
        const retry = window.setInterval(sync, 15000);
        return () => window.clearInterval(retry);
    }, [hasHydrated, notificationMode, schedulePayload, dayStartHour, missedTaskWindowMinutes]);

    useEffect(() => {
        if (!hasHydrated) return;
        if (!hasSettled.current) {
            hasSettled.current = true;
            useTaskStore.getState().settleStaleTasks();
        }
    }, [hasHydrated]);

    // 過去N分以内のスケジュールタスクをまとめてチェック
    const checkMissedTasks = (windowMinutes: number) => {
        const now = new Date();
        const state = useTaskStore.getState();
        // currentTask は既に実行中のため除外（定期タスクが recurringTasks に残り続けるため二重起動を防ぐ）
        const allTasks = [...state.backlogTasks, ...state.recurringTasks, ...state.taskStack];

        for (let i = windowMinutes; i >= 1; i--) {
            const t = new Date(now.getTime() - i * 60 * 1000);
            const timeStr = `${t.getHours().toString().padStart(2, '0')}:${t.getMinutes().toString().padStart(2, '0')}`;
            const dateStr = `${t.getFullYear()}-${(t.getMonth() + 1).toString().padStart(2, '0')}-${t.getDate().toString().padStart(2, '0')}`;
            const key = `${dateStr}-${timeStr}`;
            // 同じ分を二重チェックしない
            if (checkedMissedMinutes.current.has(key)) continue;
            checkedMissedMinutes.current.add(key);
            checkAndAutoStart(allTasks, timeStr, dateStr, t.getDay(), sendNotification);
        }
    };

    useEffect(() => {
        if (!hasHydrated) return;
        const updateTimer = () => {
            const now = new Date();
            const timeStr = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
            const dateStr = `${now.getFullYear()}-${(now.getMonth() + 1).toString().padStart(2, '0')}-${now.getDate().toString().padStart(2, '0')}`;
            const dayNum = now.getDay();

            // The UI uses minute precision. Avoid persisting the same clock value
            // every second, which causes unnecessary IndexedDB writes and renders.
            const timeStateKey = `${dateStr}-${timeStr}-${dayNum}`;
            if (lastPublishedTime.current !== timeStateKey) {
                lastPublishedTime.current = timeStateKey;
                updateCurrentTime(timeStr, dateStr, dayNum);
            }

            if (lastCheckMinute.current !== timeStr) {
                lastCheckMinute.current = timeStr;

                const state = useTaskStore.getState();
                const allTasks = [...state.backlogTasks, ...state.recurringTasks, ...state.taskStack];
                if (state.currentTask) allTasks.push(state.currentTask);

                checkAndAutoStart(allTasks, timeStr, dateStr, dayNum, sendNotification);
            }
        };

        // 起動時に過去N分のチェック（アプリを予定時刻後に開いた場合に対応）
        checkMissedTasks(missedTaskWindowMinutes);

        const interval = setInterval(updateTimer, 1000);
        updateTimer();

        // タブが前面に戻ったとき（バックグラウンド抑制で見逃した分をリカバリ）
        const handleVisibilityChange = () => {
            if (document.visibilityState === 'visible') {
                checkMissedTasks(missedTaskWindowMinutes);
                // 現在分も即時チェック（lastCheckMinuteをリセットして強制再チェック）
                lastCheckMinute.current = '';
                updateTimer();
            }
        };

        document.addEventListener('visibilitychange', handleVisibilityChange);

        return () => {
            clearInterval(interval);
            document.removeEventListener('visibilitychange', handleVisibilityChange);
        };
    }, [hasHydrated, sendNotification, updateCurrentTime, missedTaskWindowMinutes]);

    return null;
}
