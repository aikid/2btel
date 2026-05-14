import { VStack, HStack, Heading } from "@gluestack-ui/themed";
import { PieChart as Pchart } from "react-native-gifted-charts";

export function PieChart(){
    const data = [{value: 15}, {value: 30}, {value: 26}, {value: 40}];

    return(
        <VStack flex={1} bg="$textLight0" alignItems="center" p="$2" pr="$4" m="$4" rounded="$md" mb="$3">
            <Heading fontSize="$sm" color="$gray500" fontFamily="$heading" mb="$3">Quantidade de apontamentos por mês</Heading>
            <Pchart data={data}/>
        </VStack>
    );
}