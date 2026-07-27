import { ScrollView } from 'react-native';
import { VStack, HStack, Heading, Text } from "@gluestack-ui/themed";
import { LineChart } from "react-native-gifted-charts";

const MONTH_NAMES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

type Props = {
    data: { yearMonth: string; count: number }[];
};

export function MonthlyChart({ data }: Props) {
    // Build last 6 months as reference window
    const now = new Date();
    const months: { key: string; label: string }[] = [];
    for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        const label = MONTH_NAMES[d.getMonth()];
        months.push({ key, label });
    }

    const countMap: Record<string, number> = {};
    data.forEach(d => { countMap[d.yearMonth] = d.count; });

    const chartData = months.map(m => ({
        value: countMap[m.key] ?? 0,
        label: m.label,
        dataPointText: String(countMap[m.key] ?? 0),
    }));

    const maxVal = Math.max(...chartData.map(d => d.value), 1);

    return (
        <VStack bg="$white" rounded="$xl" p="$4" mb="$4"
            style={{ shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.08, shadowRadius: 4, elevation: 2 }}
        >
            <HStack justifyContent="space-between" alignItems="center" mb="$4">
                <Heading color="$gray700" fontSize="$sm" fontFamily="$heading">
                    Apontamentos por Mês
                </Heading>
                <Text color="$gray400" fontSize={10}>últimos 6 meses</Text>
            </HStack>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <LineChart
                    data={chartData}
                    height={140}
                    width={300}
                    spacing={48}
                    color="#22c55e"
                    thickness={2.5}
                    startFillColor="#22c55e"
                    endFillColor="#bbf7d0"
                    startOpacity={0.35}
                    endOpacity={0.02}
                    areaChart
                    curved
                    dataPointsColor="#22c55e"
                    dataPointsRadius={5}
                    dataPointsWidth={3}
                    textShiftY={-10}
                    textShiftX={-4}
                    textFontSize={11}
                    textColor="#333"
                    showTextOnFocus={false}
                    yAxisColor="#00000012"
                    xAxisColor="#00000012"
                    yAxisTextStyle={{ color: '#888', fontSize: 10 }}
                    xAxisLabelTextStyle={{ color: '#555', fontSize: 10 }}
                    rulesColor="#00000008"
                    noOfSections={4}
                    maxValue={maxVal + Math.ceil(maxVal * 0.2) || 5}
                    backgroundColor="transparent"
                    initialSpacing={20}
                    endSpacing={20}
                    hideDataPoints={false}
                    showValuesAsDataPointsText
                />
            </ScrollView>
        </VStack>
    );
}
