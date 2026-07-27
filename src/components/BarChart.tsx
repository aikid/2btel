import { ScrollView } from 'react-native';
import { VStack, Heading } from "@gluestack-ui/themed";
import { BarChart as BChart } from "react-native-gifted-charts";

type BarDataItem = {
    value: number;
    label: string;
    frontColor: string;
};

type Props = {
    data: BarDataItem[];
};

export function BarChart({ data }: Props){
    return(
        <VStack bg="$white" rounded="$xl" p="$4" mb="$4"
            style={{ shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.08, shadowRadius: 4, elevation: 2 }}
        >
            <Heading color="$gray700" fontSize="$sm" fontFamily="$heading" mb="$4">
                Volume por Tipo
            </Heading>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <BChart
                    data={data}
                    barWidth={44}
                    barBorderRadius={6}
                    yAxisColor="#00000015"
                    xAxisColor="#00000015"
                    yAxisTextStyle={{ color: '#555', fontSize: 10 }}
                    xAxisLabelTextStyle={{ color: '#555', fontSize: 9 }}
                    noOfSections={4}
                    rulesColor="#00000010"
                    backgroundColor="transparent"
                    showValuesAsTopLabel
                    topLabelTextStyle={{ color: '#333', fontSize: 11, fontWeight: 'bold' }}
                    spacing={20}
                    initialSpacing={14}
                    endSpacing={14}
                />
            </ScrollView>
        </VStack>
    );
}