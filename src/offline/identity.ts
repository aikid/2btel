import { UserDTO } from '@dtos/UserDTO';

export function getOfflineOwnerId(user: Pick<UserDTO, 'id' | 'dominio' | 'entidadeId' | 'filialId'>) {
  return [user.id, user.dominio || '-', user.entidadeId ?? 0, user.filialId ?? 0].join(':');
}
