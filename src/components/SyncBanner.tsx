import { Alert, TouchableOpacity } from 'react-native';
import { HStack, Text, VStack } from '@gluestack-ui/themed';
import { useSync } from '@hooks/useSync';
import { useAuth } from '@hooks/useAuth';
import { listAttentionOperations, retryAttentionOperation } from '@offline/offlineRepository';
import { getOfflineOwnerId } from '@offline/identity';

export function SyncBanner() {
  const { isOnline, isSyncing, summary, synchronizeNow } = useSync();
  const { user } = useAuth();
  const offlineUserId = getOfflineOwnerId(user);
  const total = summary.pending + summary.syncing + summary.attention;
  if (isOnline !== false && total === 0 && !isSyncing) return null;

  let message = isOnline === false ? 'Você está offline. Continue trabalhando normalmente.' : 'Registros pendentes de sincronização.';
  if (isSyncing) message = 'Sincronizando registros pendentes...';
  if (summary.attention > 0) message = `${summary.attention} registro(s) precisam de atenção.`;

  async function showDetails() {
    if (summary.attention > 0) {
      const issues = await listAttentionOperations(offlineUserId);
      const issue = issues[0];
      if (!issue) return;
      const label = issue.entity_type === 'POINT' ? 'apontamento' : 'item';
      const details = issue.status === 'UNCERTAIN'
        ? `Não foi possível confirmar o envio do ${label}. Verifique primeiro se ele existe no servidor.\n\n${issue.last_error ?? ''}`
        : `O ${label} foi rejeitado pelo servidor.\n\n${issue.last_error ?? ''}`;
      Alert.alert(
        'Sincronização precisa de atenção',
        details,
        [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: issue.status === 'UNCERTAIN' ? 'Já verifiquei: reenviar' : 'Tentar novamente',
            onPress: () => {
              Alert.alert(
                'Confirmar reenvio',
                issue.status === 'UNCERTAIN'
                  ? 'Confirme somente se você verificou que o registro não foi criado no servidor. O reenvio incorreto pode gerar duplicidade.'
                  : 'A operação será colocada novamente na fila com o mesmo payload.',
                [
                  { text: 'Voltar', style: 'cancel' },
                  { text: 'Confirmar', onPress: () => void retryAttentionOperation(offlineUserId, issue.operation_id) },
                ]
              );
            },
          },
        ]
      );
      return;
    }
    void synchronizeNow();
  }

  return (
    <TouchableOpacity onPress={() => void showDetails()} disabled={isSyncing || (isOnline === false && summary.attention === 0)}>
      <HStack bg={summary.attention > 0 ? '$warning500' : '$gray800'} px="$4" py="$2" justifyContent="space-between" alignItems="center">
        <VStack flex={1}>
          <Text color="$white" fontSize="$xs">{message}</Text>
          {total > 0 && <Text color="$white" fontSize="$2xs">{total} operação(ões) local(is)</Text>}
        </VStack>
        {isOnline !== false && !isSyncing && summary.attention === 0 && <Text color="$white" fontSize="$xs">Sincronizar</Text>}
      </HStack>
    </TouchableOpacity>
  );
}
