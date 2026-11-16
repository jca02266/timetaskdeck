import { useEffect, useRef, useCallback, useMemo, useState } from 'react';
import { addDays, startOfDay } from 'date-fns';
import { useTaskStore } from '@/store/useTaskStore';

const LOCAL_AGENT_URL = 'http://127.0.0.1:8765/notify';
const LOCAL_AGENT_SCHEDULE_URL = 'http://127.0.0.1:8765/schedule';

export type LocalAgentSchedule = {
    id: string;
    name: string;
    scheduledTime: string;
    scheduledDate: string;
    logicalDate: string;
};

export async function syncLocalAgentSchedules(tasks: LocalAgentSchedule[], missedTaskWindowMinutes = 0): Promise<boolean> {
    try {
        const response = await fetch(LOCAL_AGENT_SCHEDULE_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
            body: JSON.stringify({ tasks, missedTaskWindowMinutes }),
            cache: 'no-store',
        });
        return response.ok;
    } catch {
        return false;
    }
}

export function useNotification() {
    // Keep track of tasks we've already notified about today to avoid spamming
    const notifiedTasksRef = useRef<Set<string>>(new Set());

    useEffect(() => {
        // Reset notified tasks at midnight
        const now = new Date();
        const tomorrow = addDays(startOfDay(now), 1);
        const msUntilMidnight = tomorrow.getTime() - now.getTime();

        const timeout = setTimeout(() => {
            notifiedTasksRef.current.clear();
        }, msUntilMidnight);

        return () => clearTimeout(timeout);
    }, []);

    const [permissionStatus, setPermissionStatus] = useState<NotificationPermission | 'unsupported'>(
        typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
    );

    const requestPermission = useCallback(async () => {
        if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
        const permission = await Notification.requestPermission();
        setPermissionStatus(permission);
        return permission;
    }, []);

    const sendNotification = useCallback(async (taskId: string, title: string, body?: string, immediate = false): Promise<boolean> => {
        if (typeof window === 'undefined') return false;

        // Create a unique key for the notification to avoid duplicates in the same minute
        const now = new Date();
        const timeKey = `${now.getHours()}:${now.getMinutes()}`;
        const notificationKey = `${taskId}-${timeKey}`;

        if (notifiedTasksRef.current.has(notificationKey)) return true;

        const mode = useTaskStore.getState().notificationMode;
        try {
            if (mode === 'local-agent') {
                // Scheduled alerts are pre-registered with the agent; only explicit test alerts are immediate.
                if (!immediate) return true;
                const response = await fetch(LOCAL_AGENT_URL, {
                    method: 'POST',
                    headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
                    body: JSON.stringify({ title, body: body ?? '' }),
                    cache: 'no-store',
                });
                if (!response.ok) return false;
            } else {
                if (!('Notification' in window) || Notification.permission !== 'granted') return false;
                new Notification(title, { body, icon: '/icon.png' });
            }
            notifiedTasksRef.current.add(notificationKey);
            return true;
        } catch {
            return false;
        }
    }, []);

    return useMemo(() => ({
        sendNotification,
        requestPermission,
        permission: permissionStatus
    }), [sendNotification, requestPermission, permissionStatus]);
}
