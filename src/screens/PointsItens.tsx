import { useState, useEffect, useCallback } from 'react';
import { FlatList, TouchableOpacity, Alert } from 'react-native';
import { Text, VStack, Icon, HStack, Heading, useToast } from '@gluestack-ui/themed';
import { Archive, ArrowLeft } from 'lucide-react-native';
import { useNavigation, useRoute, useFocusEffect } from '@react-navigation/native';
import { AppNavigatorRoutesProps } from '@routes/app.routes';
import { ToastMessage } from '@components/ToastMessage';
import api from '@services/api';
import axios from 'axios';
import { PointsItensDTO, PointsDTO } from '@dtos/PointsDTO';
import { useAuth } from '@hooks/useAuth';
import { PointCard } from '@components/PointCard';
import { Button } from '@components/Button';
import { Loading } from '@components/Loading';
import { cacheRemotePointDetail, deleteUnsyncedItem, getLocalPoint, listLocalItems, removeCachedItem } from '@offline/offlineRepository';
import { getOfflineOwnerId } from '@offline/identity';

type RouteParamsProps = {
    pointID: number | string
}

export function PointsItens(){
    const { user } = useAuth();
    const offlineUserId = getOfflineOwnerId(user);
    const route = useRoute();
    const toast = useToast();
    const navigation = useNavigation<AppNavigatorRoutesProps>();
    const { pointID } = route.params as RouteParamsProps;
    console.log("ID =>", pointID);
    const [pointsItem, setPointsItem] = useState<PointsItensDTO[]>([]);
    const [point, setPoint] = useState<PointsDTO>();
    const [isLoading, setIsLoading] = useState(false);

    function handleGoBack(){
        navigation.navigate("points");
    }

    function handleOpenCreatePointIten(point: PointsDTO){
        navigation.navigate("createPointIten", {point});
    }

    async function getPointItens(){
        try {
            setIsLoading(true);
            let localPoint = await getLocalPoint(offlineUserId, pointID);
            const remoteId = localPoint?.serverId ?? (typeof pointID === 'number' ? pointID : null);
            if (remoteId) {
                try {
                    const response = await api.get(`/inventario/${remoteId}`, { 'headers': { 'Authorization': `Bearer ${user.accessToken}` } });
                    if(response.data){
                        await cacheRemotePointDetail(offlineUserId, response.data);
                        localPoint = await getLocalPoint(offlineUserId, remoteId);
                    }
                } catch {
                    console.info('[offline] Usando detalhes locais do apontamento', { pointID });
                }
            }
            if (localPoint) {
                setPoint(localPoint);
                setPointsItem(await listLocalItems(offlineUserId, localPoint.localId));
            }
        } catch(e){
            console.log('Erro: ', e)
            if(axios.isAxiosError(e)){
                return toast.show({
                    placement: "top",
                    render: ({ id }) => (
                        <ToastMessage id={id} title="Erro ao resgatar grupos" description={e.response?.data?.errors[0]} action="error" onClose={()=>toast.close(id)} />
                    )
                })
            }
        } finally{
            setIsLoading(false);
        }
    }

        async function confirmDelete(item: PointsItensDTO){
            Alert.alert(
            'Aviso!',
            'Você deseja deletar esse apontamento?',
            [
                {
                text: 'Cancelar',
                onPress: () => console.log('Cancel Pressed'),
                style: 'cancel',
                },
                {text: 'OK', onPress: () => handleDelete(item)},
            ],
            {cancelable: false},
            );
        }
    
        async function handleDelete(item: PointsItensDTO) {
            try {
                if (!item.serverId && item.localId) {
                    await deleteUnsyncedItem(offlineUserId, item.localId);
                } else {
                    const remoteId = item.serverId ?? item.id;
                    await api.delete(`/inventario-item/${remoteId}`, {
                        headers: { Authorization: `Bearer ${user.accessToken}` }
                    });
                    if (item.localId) await removeCachedItem(offlineUserId, item.localId);
                }
    
                setPointsItem(prev =>
                    prev.filter(current => current.localId !== item.localId)
                );
    
                toast.show({
                    placement: "top",
                    render: ({ id: toastId }) => (
                        <ToastMessage
                        id={toastId}
                        title="Apontamento deletado"
                        description="O apontamento foi removido com sucesso."
                        action="success"
                        onClose={() => toast.close(toastId)}
                        />
                    )
                });
    
            } catch (e) {
                console.log('Erro ao deletar: ', e);
    
                if (axios.isAxiosError(e)) {
                return toast.show({
                    placement: "top",
                    render: ({ id: toastId }) => (
                    <ToastMessage
                        id={toastId}
                        title="Erro ao deletar"
                        description={e.response?.data?.errors?.[0] || 'Não foi possível excluir o apontamento.'}
                        action="error"
                        onClose={() => toast.close(toastId)}
                    />
                    )
                });
                }
            }
        }

    const isArrayExactlyNull = (arr: any[]) => {
      return Array.isArray(arr) && arr.length === 1 && arr[0] === null;
    };

     useEffect(() => {
        getPointItens();
    }, [pointID]);

    useFocusEffect(useCallback(() => {
            getPointItens();
    }, [pointID]))

    return (
        <VStack flex={1}>
            <VStack px="$8" bg="$green500" pt="$12">
                <TouchableOpacity onPress={handleGoBack}>
                    <Icon as={ArrowLeft} color="$primary000" size="xl"/>
                </TouchableOpacity>

                <HStack justifyContent="space-between" alignItems="center" mt="$4" mb="$8">
                    <Heading color="$primary000" fontFamily="$heading" fontSize="$lg" flexShrink={1}>Itens do Apontamento</Heading>
                    <HStack gap="$2" alignItems="center">
                        <Icon as={Archive} color="$primary000"/>
                        <Text color="$primary000" fontFamily="$body">{!isArrayExactlyNull(pointsItem) ? pointsItem.length : 0}</Text>
                    </HStack>
                </HStack>
            </VStack>
            {isLoading ? <Loading /> :
                <VStack px="$8" mt="$10" flex={1}>
                    {!isArrayExactlyNull(pointsItem) ? (
                        <FlatList 
                            data={pointsItem} 
                            keyExtractor={ item => item?.id.toString()}
                            renderItem={({ item }) => (
                                <PointCard data={item} onPress={() => {}} onDelete={() => confirmDelete(item)}/>
                            )}
                            showsVerticalScrollIndicator={false}
                            contentContainerStyle={{ paddingBottom: 20}}
                        />
                    ) : (
                        <Text color="white" fontSize="$sm" fontFamily="$body">
                            Parece que você ainda nao tem itens cadastrados.
                            Você pode estar adicionando novos itens clicando no
                            botão abaixo.
                        </Text>
                    )}
                </VStack>
            }
            <VStack px="$8" pt="$4" pb="$4">
                <Button title="Adicionar Itens ao Apontamento" variant="solid" onPress={() => point && handleOpenCreatePointIten(point)} disabled={!point} />
            </VStack>
        </VStack>
    )
}
