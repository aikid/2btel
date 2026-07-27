import { View } from 'react-native';
import { VStack, HStack, Heading, Text } from '@gluestack-ui/themed';

type Props = {
    data: { nome: string; count: number }[];
};

const BAR_COLORS = ['#0077E6', '#22c55e', '#F75A68', '#eab308', '#a855f7'];

export function TopDepositsChart({ data }: Props) {
    const top5 = [...data]
        .sort((a, b) => b.count - a.count)
        .slice(0, 5);

    const max = top5[0]?.count ?? 1;

    return (
        <VStack
            bg="$white"
            rounded="$xl"
            p="$4"
            mb="$4"
            style={{ shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.08, shadowRadius: 4, elevation: 2 }}
        >
            <HStack justifyContent="space-between" alignItems="center" mb="$4">
                <Heading color="$gray700" fontSize="$sm" fontFamily="$heading">
                    Top Depósitos
                </Heading>
                <Text color="$gray400" fontSize={10}>por nº de apontamentos</Text>
            </HStack>

            {top5.length === 0 ? (
                <Text color="$gray400" fontSize="$xs">Nenhum dado disponível.</Text>
            ) : (
                top5.map((item, index) => {
                    const barWidth = max > 0 ? (item.count / max) * 100 : 0;
                    const color = BAR_COLORS[index % BAR_COLORS.length];
                    return (
                        <VStack key={item.nome} mb={index < top5.length - 1 ? 12 : 0}>
                            <HStack justifyContent="space-between" mb="$1">
                                <Text
                                    color="$gray600"
                                    fontSize={11}
                                    fontFamily="$heading"
                                    numberOfLines={1}
                                    style={{ flex: 1, marginRight: 8 }}
                                >
                                    {item.nome.trim() || 'N/D'}
                                </Text>
                                <Text color="$gray500" fontSize={11} style={{ fontVariant: ['tabular-nums'] }}>
                                    {item.count}
                                </Text>
                            </HStack>
                            <View style={{ height: 8, backgroundColor: '#f0f0f0', borderRadius: 4, overflow: 'hidden' }}>
                                <View style={{
                                    height: 8,
                                    width: `${barWidth}%`,
                                    backgroundColor: color,
                                    borderRadius: 4,
                                }} />
                            </View>
                        </VStack>
                    );
                })
            )}
        </VStack>
    );
}
