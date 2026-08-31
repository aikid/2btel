import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import NetInfo, { useNetInfo } from '@react-native-community/netinfo';
import { useFocusEffect } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import {
    CheckCircle2, Clock3, CloudUpload, Info, RefreshCw, Wifi, WifiOff, XCircle,
} from 'lucide-react-native';

import { HomeHeader } from '@components/HomeHeader';
import { useAuth } from '@hooks/useAuth';
import {
    getQueuedRequests,
    getSyncLogs,
    QueuedRequest,
    SyncLogEntry,
    SyncLogKind,
    synchronizeQueuedRequest,
} from '@storage/storageSyncQueue';

const LOG_STYLE: Record<SyncLogKind, { Icon: typeof Info; color: string }> = {
    queued: { Icon: Clock3, color: '#FBBF24' },
    info: { Icon: Info, color: '#93C5FD' },
    success: { Icon: CheckCircle2, color: '#4ADE80' },
    error: { Icon: XCircle, color: '#F87171' },
};

export function Synchronization() {
    const { user } = useAuth();
    const { isConnected, isInternetReachable } = useNetInfo();
    const [queue, setQueue] = useState<QueuedRequest[]>([]);
    const [logs, setLogs] = useState<SyncLogEntry[]>([]);
    const [syncing, setSyncing] = useState(false);
    const [progress, setProgress] = useState({ done: 0, total: 0 });
    const [stableOnline, setStableOnline] = useState(false);
    const abortRef = useRef<AbortController | null>(null);

    const confirmedOnline = isConnected === true && isInternetReachable === true;
    const confirmedOffline = isConnected === false || isInternetReachable === false;
    const percentage = progress.total > 0
        ? Math.round((progress.done / progress.total) * 100)
        : 0;

    const loadData = useCallback(async () => {
        const [storedQueue, storedLogs] = await Promise.all([
            getQueuedRequests(user.id),
            getSyncLogs(user.id),
        ]);
        setQueue(storedQueue);
        setLogs(storedLogs);
    }, [user.id]);

    useFocusEffect(useCallback(() => {
        void loadData();
        void NetInfo.refresh();
    }, [loadData]));

    useEffect(() => {
        setStableOnline(false);

        if (!confirmedOnline) {
            abortRef.current?.abort();
            return;
        }

        const timer = setTimeout(() => setStableOnline(true), 2500);
        return () => clearTimeout(timer);
    }, [confirmedOnline, confirmedOffline]);

    useEffect(() => () => abortRef.current?.abort(), []);

    async function handleSynchronize() {
        if (syncing || !stableOnline || queue.length === 0) return;

        const controller = new AbortController();
        abortRef.current = controller;
        setSyncing(true);
        setProgress({ done: 0, total: queue.length });
        let done = 0;

        try {
            for (const item of queue) {
                const state = await NetInfo.refresh();
                if (
                    controller.signal.aborted ||
                    state.isConnected !== true ||
                    state.isInternetReachable !== true
                ) {
                    throw new Error('Conexão perdida. Os itens restantes continuam na fila.');
                }

                await synchronizeQueuedRequest(item, user.accessToken, controller.signal);
                done += 1;
                setProgress({ done, total: queue.length });
            }
        } catch (error) {
            if (!controller.signal.aborted) {
                Alert.alert(
                    'Sincronização interrompida',
                    error instanceof Error ? error.message : 'Não foi possível concluir a sincronização.',
                );
            }
        } finally {
            abortRef.current = null;
            setSyncing(false);
            await loadData();
        }
    }

    const statusLabel = confirmedOffline
        ? 'Modo offline'
        : stableOnline ? 'Online' : 'Verificando conexão';
    const statusColor = confirmedOffline
        ? '#FBBF24'
        : stableOnline ? '#4ADE80' : '#93C5FD';
    const ConnectionIcon = confirmedOffline ? WifiOff : Wifi;
    const buttonDisabled = syncing || !stableOnline || queue.length === 0;

    return (
        <View style={styles.screen}>
            <StatusBar style="light" />
            <HomeHeader />

            <FlatList
                data={logs}
                keyExtractor={item => item.id}
                contentContainerStyle={styles.content}
                ListHeaderComponent={
                    <View style={styles.headerContent}>
                        <View style={styles.row}>
                            <CloudUpload color="#4ADE80" size={26} />
                            <Text style={styles.title}>Sincronização</Text>
                        </View>

                        <View style={[styles.card, { borderLeftColor: statusColor }]}>
                            <View style={styles.row}>
                                <ConnectionIcon color={statusColor} size={22} />
                                <Text style={[styles.subtitle, { color: statusColor }]}>{statusLabel}</Text>
                            </View>
                            <Text style={styles.description}>
                                {confirmedOffline
                                    ? 'Os dados ficam salvos no aparelho e não são enviados ao servidor.'
                                    : stableOnline
                                        ? 'Conexão confirmada. Você pode sincronizar os dados pendentes.'
                                        : 'Aguardando a confirmação de acesso à internet.'}
                            </Text>
                        </View>

                        <View style={styles.card}>
                            <View style={styles.row}>
                                <Clock3 color="#FBBF24" size={20} />
                                <Text style={styles.subtitle}>{queue.length} item(ns) pendente(s)</Text>
                            </View>
                            <Text style={styles.description}>
                                {progress.done} de {progress.total} sincronizado(s) · {percentage}%
                            </Text>
                            <View style={styles.track}>
                                <View style={[styles.fill, { width: `${percentage}%` }]} />
                            </View>
                            <Pressable
                                disabled={buttonDisabled}
                                onPress={() => void handleSynchronize()}
                                style={[styles.button, buttonDisabled && styles.buttonDisabled]}
                            >
                                <RefreshCw color="#FFFFFF" size={20} />
                                <Text style={styles.buttonText}>
                                    {syncing ? 'Sincronizando...' : 'Sincronizar agora'}
                                </Text>
                            </Pressable>
                        </View>

                        <Text style={styles.subtitle}>Log de sincronização</Text>
                    </View>
                }
                ListEmptyComponent={
                    <Text style={styles.description}>Nenhuma atividade registrada.</Text>
                }
                renderItem={({ item }) => {
                    const { Icon, color } = LOG_STYLE[item.kind];
                    return (
                        <View style={styles.logRow}>
                            <Icon color={color} size={19} />
                            <View style={styles.logBody}>
                                <Text style={styles.logTitle}>{item.title}</Text>
                                <Text style={styles.description}>{item.message}</Text>
                                <Text style={styles.time}>
                                    {new Date(item.createdAt).toLocaleString('pt-BR')}
                                </Text>
                            </View>
                        </View>
                    );
                }}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: '#121214' },
    content: { padding: 24, paddingBottom: 40 },
    headerContent: { gap: 16, marginBottom: 16 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    title: { color: '#FFFFFF', fontSize: 24, fontWeight: '700' },
    subtitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
    card: {
        backgroundColor: '#202024', borderRadius: 12, borderLeftWidth: 4,
        borderLeftColor: '#3F3F46', padding: 18, gap: 14,
    },
    description: { color: '#C4C4CC', fontSize: 14, lineHeight: 20 },
    track: { height: 10, borderRadius: 5, overflow: 'hidden', backgroundColor: '#3F3F46' },
    fill: { height: '100%', backgroundColor: '#22C55E' },
    button: {
        minHeight: 52, borderRadius: 8, backgroundColor: '#15803D', flexDirection: 'row',
        alignItems: 'center', justifyContent: 'center', gap: 10,
    },
    buttonDisabled: { opacity: 0.45 },
    buttonText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
    logRow: {
        flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 12,
        borderBottomWidth: 1, borderBottomColor: '#323238',
    },
    logBody: { flex: 1, gap: 4 },
    logTitle: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
    time: { color: '#71717A', fontSize: 12 },
});
