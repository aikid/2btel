# Arquitetura Offline First

## Arquitetura original

O aplicativo usa Expo SDK 54, React Native 0.81, React 19, TypeScript e React Navigation 7. A interface é construída com Gluestack UI. O estado de autenticação fica em `AuthContext`; a sessão é persistida em AsyncStorage e o token JWT é decodificado no login/restauração. O cliente HTTP é uma instância Axios com base `https://portal.2btech.com.br/tmt/api/v1/`. Não havia interceptor ativo nem renovação automática de token.

Os apontamentos eram criados diretamente por `POST /inventario`. Os itens eram criados por `POST /inventario/{id}/item`; foi removida uma chave `}` excedente que existia na URL da tela. As consultas usam `GET /inventario`, `GET /inventario/{id}`, `GET /maquina`, `GET /deposito` e `GET /produto`. Exclusões remotas continuam usando `DELETE /inventario/{id}` e `DELETE /inventario-item/{id}`.

Antes desta implementação, apontamentos, itens e listas auxiliares não tinham persistência local. O único armazenamento era o AsyncStorage da sessão. Não há anexos nos fluxos de apontamento/item. A foto existente pertence ao perfil e não participa da outbox.

## Visão geral implementada

O SQLite passou a ser a fonte de verdade para os registros criados no dispositivo e para a fila de sincronização. O fluxo é único tanto online quanto offline:

1. O formulário executa as validações existentes.
2. Um UUID é gerado com `expo-crypto`.
3. Entidade e operação de outbox são gravadas na mesma transação SQLite.
4. A interface confirma apenas o armazenamento local e navega usando o `localId`.
5. O serviço sequencial processa a fila quando o aplicativo está ativo e há conectividade.
6. O retorno do servidor associa o `serverId` ao registro local e conclui a operação na mesma transação.
7. Itens aguardam o `serverId` do apontamento e nunca enviam o UUID local para a API.

Não foi criado fluxo paralelo de cadastro online. Mesmo com internet, o cadastro entra primeiro na outbox.

## Banco SQLite e migrations

Banco: `2btel-offline.db`. O schema é versionado pela tabela `schema_migrations`. A migration 1 é não destrutiva e cria:

- `local_points`: `local_id`, `server_id`, proprietário, payload original, dados de exibição, status e datas;
- `local_items`: os mesmos metadados mais `point_local_id` e `point_server_id`;
- `sync_queue`: operação, entidade, proprietário, dependência, status, tentativas, lock, datas, erro e código HTTP;
- `reference_cache`: cache por proprietário/tipo/ID para máquinas, depósitos e produtos.

Há índices por proprietário/status, relacionamento, elegibilidade da fila e pesquisa auxiliar. Foreign keys e WAL são habilitados. Consultas com dados variáveis são parametrizadas. Não existe migration destrutiva nem limpeza automática de pendências.

O proprietário local é composto por usuário, domínio, entidade e filial. Isso impede que dados de outro usuário ou grupo apareçam e sejam sincronizados com a sessão incorreta.

## Identificadores e relacionamentos

- `localId`: UUID do dispositivo, estável durante todo o ciclo local;
- `serverId`: identificador numérico retornado pela API, inicialmente nulo;
- `pointLocalId`: vínculo persistente do item com o apontamento local;
- `pointServerId`: preenchido quando o apontamento é confirmado pelo servidor.

Listagens e detalhes usam o `localId` na navegação. Após a sincronização, o mesmo registro ganha `serverId`; respostas remotas atualizam esse registro em vez de criar uma segunda linha.

## Estados da fila

- `PENDING`: pronto para envio;
- `SYNCING`: requisição em processamento;
- `SYNCED`: confirmação persistida localmente;
- `RETRY`: nova tentativa segura agendada (atualmente HTTP 429);
- `WAITING_DEPENDENCY`: item aguardando o apontamento;
- `FAILED`: rejeição explícita, como 400/403/404/409/422;
- `UNCERTAIN`: timeout, ausência de resposta, 5xx, encerramento durante envio ou falha local após o servidor responder;
- `AUTH_REQUIRED`: aguarda uma nova sessão/token.

O status visual do apontamento considera itens ainda não sincronizados. Operações `SYNCING` encontradas após reinicialização são recuperadas como `UNCERTAIN`, pois o servidor pode ter processado a requisição antes do encerramento.

## Sincronização

O `SyncContextProvider` mantém um único listener do NetInfo e aciona a sincronização:

- após restauração/login;
- ao voltar a ficar online;
- após inclusão na outbox;
- ao retornar ao primeiro plano;
- a cada 30 segundos enquanto houver trabalho;
- pelo botão discreto no banner de sincronização.

O processamento é sequencial e protegido por mutex em memória. Nenhuma transação SQLite fica aberta durante HTTP. A troca de usuário/grupo interrompe novas operações do proprietário anterior; a requisição que já estiver em voo termina usando o token capturado daquele proprietário.

HTTP 429 usa `Retry-After` quando válido. Caso contrário, o backoff parte de 5 segundos, dobra até 300 segundos e recebe jitter de ±20%. Tentativas e próxima execução são persistidas.

## Resultados incertos e idempotência

O backend atual não expõe no código analisado chave de idempotência nem consulta inequívoca por identificador gerado pelo cliente. Por isso, timeout, falha de rede sem resposta e 5xx não são reenviados automaticamente. A operação fica `UNCERTAIN`.

O banner permite inspecionar a primeira pendência e só oferece reenvio de uma operação incerta depois de uma confirmação explícita de que o usuário verificou que o registro não existe no servidor. Essa decisão é manual e ainda possui risco humano. Garantia absoluta contra duplicidade requer suporte futuro do backend, preferencialmente uma chave de idempotência persistida e única por operação.

## Cache de dados auxiliares

Resultados válidos das pesquisas de máquina, depósito e produto são inseridos/atualizados no cache. Falhas de rede usam os últimos resultados locais e nunca substituem o cache por lista vazia. Caso o dispositivo nunca tenha carregado o dado pesquisado, o formulário informa que é necessária uma conexão inicial.

O cache é incremental: somente registros retornados pelas pesquisas realizadas ficam disponíveis offline. Não foi inventado endpoint de catálogo completo.

## Interface e comportamento offline

- Apontamentos e itens locais aparecem imediatamente nas telas existentes.
- Cards exibem pendência, erro ou envio não confirmado.
- Um banner informa offline, quantidade pendente, processamento e atenção necessária.
- O processamento da fila não usa loading global nem bloqueia novos cadastros.
- Logout informa quantas operações do escopo atual permanecerão no dispositivo.
- Apontamentos/itens ainda não enviados podem ser excluídos localmente se não estiverem `SYNCING` ou `UNCERTAIN`.

## Funcionalidades que continuam online

- login, troca de grupo e recuperação de senha;
- exclusão de registros já existentes no servidor;
- consultas que ainda não possuem cache local (permissões, perfil e dashboards);
- validações exclusivas do backend;
- edição/finalização, pois não há fluxo correspondente identificado nas telas analisadas.

Não foram adicionadas tarefas nativas em segundo plano. A sincronização ocorre com o app ativo ou ao ser reaberto.

## Dependências adicionadas

- `expo-sqlite ~16.0.10`;
- `expo-crypto ~15.0.9`;
- `@react-native-community/netinfo 11.4.1`.

## Arquivos principais

Criados:

- `src/offline/database.ts`;
- `src/offline/offlineRepository.ts`;
- `src/offline/referenceRepository.ts`;
- `src/offline/syncService.ts`;
- `src/offline/syncPolicy.ts`;
- `src/offline/identity.ts`;
- `src/offline/events.ts`;
- `src/offline/types.ts`;
- `src/contexts/SyncContext.tsx`;
- `src/components/SyncBanner.tsx`;
- `src/hooks/useSync.ts`;
- `src/offline/__tests__/syncPolicy.test.ts`.

As telas `CreatePoint`, `CreatePointIten`, `Points` e `PointsItens`, as rotas, DTOs, card, autenticação e composição de providers foram adaptados.

## Depuração

Filtre o console por `[offline]`. Os logs registram inicialização, conectividade, início/fim da fila, IDs locais, entidade, status e IDs remotos. Tokens e payloads completos não são registrados.

Para inspecionar uma falha, verifique `sync_queue.status`, `attempts`, `last_attempt_at`, `next_attempt_at`, `last_error`, `http_status` e `locked_at`. Não edite ou apague a base de um usuário real para “corrigir” uma pendência.

## Testes automatizados

O teste `syncPolicy.test.ts` cobre classificação HTTP, backoff exponencial, limite de 300 segundos e `Retry-After`.

Comandos de validação:

```sh
npx tsc --noEmit
npx jest --runInBand
```

O projeto original não possui configuração ESLint persistida; por isso, o lint não faz parte da validação reproduzível sem adicionar tooling fora do escopo.

## Roteiro de homologação manual

Use ambiente de homologação/mocks, nunca produção.

1. Entre, selecione o grupo e pesquise máquina/depósito/produto para popular o cache.
2. Em modo avião, crie um apontamento e vários itens; confirme listagem imediata e status pendente.
3. Feche e reabra o app ainda offline; confirme persistência e navegação.
4. Crie item offline em apontamento que já tem `serverId`.
5. Restaure Wi-Fi e depois rede móvel em testes separados; confirme apontamento antes dos itens e remoção dos indicadores.
6. Acione sincronização repetidamente; confirme uma única sequência e ausência de reenvio dos sincronizados.
7. Interrompa a rede durante POST; confirme `UNCERTAIN` e ausência de reenvio automático.
8. Após verificar no servidor, use a resolução manual da pendência e confirme o alerta de risco.
9. Simule 400/401/429/500/502/503/504, timeout e API inacessível; confira os estados documentados.
10. Faça logout com pendências, login com outro usuário e retorno ao usuário/grupo original; confira isolamento e retomada.
11. Force encerramento durante `SYNCING`; reabra e confirme recuperação para `UNCERTAIN`.
12. Atualize o app sobre uma base com pendências e confirme que a migration preserva todos os registros.
13. Teste múltiplos toques no cadastro; o botão deve permanecer desabilitado durante a gravação e a restrição única da outbox deve impedir operação duplicada da mesma entidade.
14. Simule armazenamento indisponível/cheio; confirme erro sem mensagem falsa de sucesso.

## Limitações e riscos conhecidos

- Sem idempotência no backend não existe garantia absoluta contra duplicidade após resultado incerto.
- A reconciliação manual depende de verificação humana no servidor.
- O cache auxiliar é incremental, não um catálogo completo.
- Não há sincronização nativa com o aplicativo encerrado.
- O fluxo existente não implementa renovação automática de token; operações 401 aguardam uma nova sessão/token.
- É necessária homologação real para confirmar que o endpoint de item sempre retorna `data.id`. Sem esse ID, a operação é conservadoramente marcada como `UNCERTAIN`.
- Espaço insuficiente e encerramento no ponto exato entre resposta HTTP e commit precisam de teste em dispositivo físico.

Nenhum backend, banco remoto, endpoint, payload exigido ou contrato de API foi alterado.
