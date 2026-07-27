import { ScrollView, View, TouchableOpacity } from 'react-native';
import { VStack, Text, HStack, Heading, useToast } from '@gluestack-ui/themed';
import { useFocusEffect, useRoute, RouteProp } from '@react-navigation/native';
import { useAuth } from '@hooks/useAuth';
import { useState, useCallback, useMemo } from 'react';
import api from '@services/api';
import axios from 'axios';
import { ToastMessage } from '@components/ToastMessage';
import { HomeHeader } from '@components/HomeHeader';
import { PieChart } from '@components/PieChart';
import { BarChart } from '@components/BarChart';
import { MonthlyChart } from '@components/MonthlyChart';
import { TopDepositsChart } from '@components/TopDepositsChart';
import { Loading } from '@components/Loading';
import { PointsDTO } from '@dtos/PointsDTO';

const TIPO_COLORS: Record<string, string> = {
    Maquina: '#F75A68',
    Deposito: '#0077E6',
    Expedicao: '#22c55e',
    Recebimento: '#eab308',
    Outros: '#a855f7',
};
const TIPO_LABELS = ["Maquina", "Deposito", "Expedicao", "Recebimento", "Outros"];

type KpiProps = { label: string; value: string; accent: string; small?: boolean };

function KpiCard({ label, value, accent, small }: KpiProps) {
    return (
        <VStack flex={1} bg="$white" rounded="$xl" p="$3" alignItems="center" gap="$1"
            style={{ shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.08, shadowRadius: 4, elevation: 2 }}
        >
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: accent }} />
            <Heading
                color="$gray700"
                fontSize={small ? "$xs" : "$2xl"}
                fontFamily="$heading"
                numberOfLines={1}
                adjustsFontSizeToFit
            >
                {value}
            </Heading>
            <Text color="$gray400" fontSize={10} textAlign="center">{label}</Text>
        </VStack>
    );
}

export function Home(){
    const toast = useToast();
    const { user } = useAuth();
    const dataInicial = "2025-01-01T00:00:01";
    const dataFinal = new Date().toISOString().split('.')[0];
    const [isLoading, setIsLoading] = useState(false);
    const [points, setPoints] = useState<PointsDTO[]>([]);
    const [filterMine, setFilterMine] = useState(false);
    const route = useRoute<RouteProp<any>>();

    const today = new Date().toISOString().split('T')[0];

    const activePoints = useMemo(() =>
        filterMine
            ? points.filter(p => p.loginRegistro?.toLowerCase() === user.userName?.toLowerCase())
            : points,
    [points, filterMine, user.userName]);

    const total = activePoints.length;

    const todayCount = useMemo(() =>
        activePoints.filter(p => p.dataApontamento?.startsWith(today)).length,
    [activePoints, today]);

    const topTipo = useMemo(() => {
        const counts = TIPO_LABELS.map(t => ({
            tipo: t,
            count: activePoints.filter(p => p.tipoApontamento === t).length,
        }));
        return counts.sort((a, b) => b.count - a.count)[0]?.tipo ?? '-';
    }, [activePoints]);

    const pieData = useMemo(() =>
        TIPO_LABELS
            .map(type => ({
                value: activePoints.filter(p => p.tipoApontamento === type).length,
                color: TIPO_COLORS[type],
                label: type,
            }))
            .filter(d => d.value > 0),
    [activePoints]);

    const barData = useMemo(() =>
        TIPO_LABELS.map(type => ({
            value: activePoints.filter(p => p.tipoApontamento === type).length,
            label: type,
            frontColor: TIPO_COLORS[type],
        })),
    [activePoints]);

    const monthlyData = useMemo(() => {
        const countMap: Record<string, number> = {};
        activePoints.forEach(p => {
            if (!p.dataApontamento) return;
            const yearMonth = p.dataApontamento.slice(0, 7);
            countMap[yearMonth] = (countMap[yearMonth] ?? 0) + 1;
        });
        return Object.entries(countMap).map(([yearMonth, count]) => ({ yearMonth, count }));
    }, [activePoints]);

    const topDepositsData = useMemo(() => {
        const countMap: Record<string, number> = {};
        activePoints.forEach(p => {
            const nome = p.nomeDeposito?.trim() || 'N/D';
            countMap[nome] = (countMap[nome] ?? 0) + 1;
        });
        return Object.entries(countMap).map(([nome, count]) => ({ nome, count }));
    }, [activePoints]);

    const recentPoints = useMemo(() =>
        [...activePoints]
            .sort((a, b) => new Date(b.dataApontamento ?? '').getTime() - new Date(a.dataApontamento ?? '').getTime())
            .slice(0, 5),
    [activePoints]);

    async function getUserPoints() {
        try {
            setIsLoading(true);
            const response = await api.get(
                `/inventario?dataFinal=${dataFinal}&dataInicial=${dataInicial}&pageSize=2000`,
                { headers: { Authorization: `Bearer ${user.accessToken}` } }
            );
            if (response.data && response.data.list) {
                setPoints(response.data.list);
            }
        } catch(e) {
            if (axios.isAxiosError(e)) {
                toast.show({
                    placement: "top",
                    render: ({ id }) => (
                        <ToastMessage id={id} title="Erro ao carregar dados" description={e.response?.data?.errors?.[0]} action="error" onClose={() => toast.close(id)} />
                    )
                });
            }
        } finally {
            setIsLoading(false);
        }
    }

    useFocusEffect(useCallback(() => {
        if (user && user.hasSetGroup) {
            getUserPoints();
        }
    }, [route.params?.refresh]));

    if (isLoading) {
        return (
            <VStack flex={1} bg="$green100">
                <HomeHeader />
                <Loading />
            </VStack>
        );
    }

    return (
        <VStack flex={1} bg="$green100">
            <HomeHeader />
            <ScrollView
                contentContainerStyle={{ paddingBottom: 36, paddingHorizontal: 16 }}
                showsVerticalScrollIndicator={false}
            >
                <Heading color="$gray700" fontSize="$sm" fontFamily="$heading" mt="$2" textAlign='center'>
                    Indicadores com base nos últimos {total} apontamentos
                </Heading>

                {/* Filter Toggle */}
                <HStack
                    mt="$3" mb="$1"
                    bg="$trueGray200"
                    rounded="$full"
                    p="$1"
                    alignSelf="center"
                    style={{ width: 220 }}
                >
                    <TouchableOpacity
                        onPress={() => setFilterMine(false)}
                        style={{
                            flex: 1,
                            paddingVertical: 6,
                            borderRadius: 99,
                            alignItems: 'center',
                            backgroundColor: !filterMine ? 'white' : 'transparent',
                            shadowColor: !filterMine ? '#000' : 'transparent',
                            shadowOffset: { width: 0, height: 1 },
                            shadowOpacity: !filterMine ? 0.1 : 0,
                            shadowRadius: 2,
                            elevation: !filterMine ? 2 : 0,
                        }}
                    >
                        <Text
                            fontSize="$xs"
                            fontFamily="$heading"
                            color={!filterMine ? '$gray700' : '$gray400'}
                        >
                            Geral
                        </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        onPress={() => setFilterMine(true)}
                        style={{
                            flex: 1,
                            paddingVertical: 6,
                            borderRadius: 99,
                            alignItems: 'center',
                            backgroundColor: filterMine ? 'white' : 'transparent',
                            shadowColor: filterMine ? '#000' : 'transparent',
                            shadowOffset: { width: 0, height: 1 },
                            shadowOpacity: filterMine ? 0.1 : 0,
                            shadowRadius: 2,
                            elevation: filterMine ? 2 : 0,
                        }}
                    >
                        <Text
                            fontSize="$xs"
                            fontFamily="$heading"
                            color={filterMine ? '$green600' : '$gray400'}
                        >
                            Meus
                        </Text>
                    </TouchableOpacity>
                </HStack>

                {/* KPI Cards */}
                <HStack gap="$3" mt="$5" mb="$4">
                    <KpiCard label="Total" value={String(total)} accent="#22c55e" />
                    <KpiCard label="Hoje" value={String(todayCount)} accent="#0077E6" />
                    <KpiCard label="Top Tipo" value={topTipo} accent="#eab308" small />
                </HStack>

                {/* Donut PieChart */}
                <PieChart data={pieData} total={total} />

                {/* BarChart */}
                <BarChart data={barData} />

                {/* Monthly LineChart */}
                <MonthlyChart data={monthlyData} />

                {/* Top Deposits Chart */}
                <TopDepositsChart data={topDepositsData} />

                {/* Recent Activity */}
                <VStack bg="$white" rounded="$xl" p="$4" mb="$4"
                    style={{ shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.08, shadowRadius: 4, elevation: 2 }}
                >
                    <Heading color="$gray700" fontSize="$sm" fontFamily="$heading" mb="$3">
                        Últimos Apontamentos
                    </Heading>
                    {recentPoints.length === 0 ? (
                        <Text color="$gray400" fontSize="$xs">Nenhum apontamento encontrado.</Text>
                    ) : (
                        recentPoints.map((p, index) => (
                            <HStack
                                key={p.id}
                                alignItems="center"
                                gap="$3"
                                py="$2"
                                borderBottomWidth={index < recentPoints.length - 1 ? 1 : 0}
                                borderBottomColor="$gray100"
                            >
                                <View style={{
                                    width: 10, height: 10, borderRadius: 5,
                                    backgroundColor: TIPO_COLORS[p.tipoApontamento] ?? '#aaa',
                                    flexShrink: 0,
                                }} />
                                <VStack flex={1}>
                                    <Text color="$gray700" fontSize="$xs" fontFamily="$heading" numberOfLines={1}>
                                        {p.nomeDeposito?.trim() || 'N/D'}
                                    </Text>
                                    <Text color="$gray400" fontSize={10}>
                                        {p.tipoApontamento?.trim() || 'N/D'} · {p.dataApontamento?.split('T')[0]}
                                    </Text>
                                </VStack>
                                <View style={{
                                    backgroundColor: '#e8f5e9', paddingHorizontal: 8,
                                    paddingVertical: 3, borderRadius: 8,
                                }}>
                                    <Text color="$gray700" fontSize="$xs">{p.quantidade}</Text>
                                </View>
                            </HStack>
                        ))
                    )}
                </VStack>
            </ScrollView>
        </VStack>
    );
}