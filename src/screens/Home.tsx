import { ScrollView, TouchableOpacity } from 'react-native';
import { VStack, Text, HStack, Heading, useToast } from '@gluestack-ui/themed';
import { useNavigation, useFocusEffect, useRoute, RouteProp } from '@react-navigation/native';
import { AppNavigatorRoutesProps } from '@routes/app.routes';
import { useAuth } from '@hooks/useAuth';
import { useState, useCallback, useMemo } from 'react';
import api from '@services/api';
import axios from 'axios';
import { ToastMessage } from '@components/ToastMessage';
import { HomeHeader } from '@components/HomeHeader';
import { PieChart } from '@components/PieChart';
import { PointsDTO } from '@dtos/PointsDTO';

export function Home(){
    const toast = useToast();
    const { user } = useAuth();
    const navigation = useNavigation<AppNavigatorRoutesProps>();
    const dataInicial = "2025-01-01T00:00:01";
    const dataFinal = new Date().toISOString().split('.')[0];
    const [isLoading, setIsLoading] = useState(false);
    const [points, setPoints] = useState<PointsDTO[]>([]);
    const route = useRoute<RouteProp<any>>();
    const tipoApontamentoTypes = ["Maquina", "Deposito", "Expedicao", "Recebimento", "Outros"];

    const lineChartData = useMemo(() => {
        return tipoApontamentoTypes.map(type => ({
            value: points.filter(p => p.tipoApontamento === type).length,
            label: type,
            dataPointText: String(points.filter(p => p.tipoApontamento === type).length),
        }));
    }, [points]);
    
    async function getUserPoints() {
        try{
            setIsLoading(true);
            const response = await api.get(`/inventario?dataFinal=${dataFinal}&dataInicial=${dataInicial}&pageSize=50`, { 'headers': { 'Authorization': `Bearer ${user.accessToken}` } });
           if(response.data && response.data.list){
            console.log('Response pontos: ', response.data.list);
            setPoints(response.data.list);
           }
        }catch(e){
            console.log('Erro: ', e)
            if(axios.isAxiosError(e)){
                return toast.show({
                    placement: "top",
                    render: ({ id }) => (
                        <ToastMessage id={id} title="Erro ao resgatar grupos" description={e.response?.data?.errors[0]} action="error" onClose={()=>toast.close(id)} />
                    )
                })
            }
        }finally{
            setIsLoading(false);
        }
    }

    useFocusEffect(useCallback(() => {
        if(user && user.hasSetGroup){
            getUserPoints();
        }
    }, [route.params?.refresh]))


    return (
        <VStack flex={1}>
            <ScrollView contentContainerStyle={{ paddingBottom: 36 }}>
                <HomeHeader />
                <VStack mb="$6">
                    <Heading color="white" fontSize="$sm" fontFamily="$heading" mb="$4">
                        Apontamentos por Tipo/n
                        Beleza é meu brother
                    </Heading>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                        <PieChart />
                    </ScrollView>
                </VStack>
            </ScrollView>
        </VStack>
    )
}