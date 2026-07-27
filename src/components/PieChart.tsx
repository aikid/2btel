import { View } from 'react-native';
import { VStack, HStack, Heading, Text } from "@gluestack-ui/themed";
import { PieChart as Pchart } from "react-native-gifted-charts";

type PieDataItem = {
    value: number;
    color: string;
    label: string;
};

type Props = {
    data: PieDataItem[];
    total: number;
};

export function PieChart({ data, total }: Props){
    return(
        <VStack bg="$white" rounded="$xl" p="$4" mb="$4"
            style={{ shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.08, shadowRadius: 4, elevation: 2 }}
        >
            <Heading color="$gray700" fontSize="$sm" fontFamily="$heading" mb="$4">
                Distribuição por Tipo
            </Heading>
            <VStack alignItems="center">
                <Pchart
                    donut
                    data={data.length > 0 ? data : [{ value: 1, color: '#e0e0e0' }]}
                    radius={90}
                    innerRadius={58}
                    centerLabelComponent={() => (
                        <VStack alignItems="center">
                            <Heading color="$gray700" fontSize="$2xl" fontFamily="$heading">{total}</Heading>
                            <Text color="$gray400" fontSize={11}>total</Text>
                        </VStack>
                    )}
                />
            </VStack>
            <HStack flexWrap="wrap" mt="$4" gap="$3">
                {data.map(d => (
                    <HStack key={d.label} alignItems="center" gap="$2">
                        <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: d.color }} />
                        <Text color="$gray500" fontSize="$xs">{d.label} ({d.value})</Text>
                    </HStack>
                ))}
            </HStack>
        </VStack>
    );
}