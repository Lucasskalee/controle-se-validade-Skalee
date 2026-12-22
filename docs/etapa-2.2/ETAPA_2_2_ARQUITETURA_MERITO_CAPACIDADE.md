# SKALEE CONQUISTAS — ETAPA 2.2
## Arquitetura de Eventos, Regra de Mérito, Capacidade e Retenção

> **Ambiente autorizado**: Exclusivamente desenvolvimento e homologação. Nenhuma migração foi executada no banco de produção do Supabase. A ativação de XP real, missões, ranking e conquistas retroativas permanece desativada até aprovação formal da Etapa 2.3.

---

## 1. Modelo de Eventos e Garantias de Integridade

A tabela permanente `public.activity_events` é a fonte oficial de verdade para histórico individual, futuros motores de missões/XP/troféus, indicadores operacionais, auditoria da Controladoria e prevenção a fraudes.

### 1.1 Garantias Estruturais Implementadas
- **Autoria exclusivamente no servidor**: toda escrita em `public.activity_events` utiliza `auth.uid()` resolvido em banco via funções `SECURITY DEFINER` com `SET search_path = ''`. O cliente não pode informar ou forjar `actor_user_id`.
- **Separação de papéis por evento**:
  - `actor_user_id`: autor real da ação.
  - `product_owner_user_id`: responsável original pelo cadastro do lote (`validity_products.user_id`), quando aplicável.
  - `validator_user_id`: reservado para validação posterior pela Controladoria/Auditoria.
  - `reversed_by_user_id`: responsável pela reversão quando o evento é revertido por um evento subsequente (`reference_event_id`).
- **Imutabilidade e preservação sem cascata**:
  - `REVOKE INSERT, UPDATE, DELETE` para `anon` e `authenticated`.
  - Trigger `trg_activity_events_immutability` bloqueia `DELETE` e qualquer tentativa de alteração de colunas históricas (permitindo apenas marcação controlada de `event_status`, `reversed_by_user_id`, `reversed_at` ou `validator_user_id`/`validated_at` via funções oficiais).
  - Nenhuma chave estrangeira possui `ON DELETE CASCADE` sobre `activity_events`: exclusão autorizada de lote, transferência de loja, mudança de setor ou desativação de conta preservam integralmente a trilha histórica.
- **Captura atômica sem bypass**:
  - RPCs transacionais idempotentes (`record_lot_creation`, `record_lot_verification`, `record_lot_mutation`, `record_lot_reopen`, `record_lot_deletion`, `record_checklist_transition`) + trigger atômico em `public.validity_products` garantem que mesmo clientes em versões anteriores (caminho legado direto) gerem eventos consistentes na mesma transação.
- **Idempotência e modo offline**:
  - Chave determinística `(actor_user_id, idempotency_key)` impede duplicidade em cliques duplos, retries de rede e reenvio da fila offline.
  - `source_channel` diferencia `online`, `offline` e `legacy_trigger`; `client_executed_at` preserva o instante informado pelo aparelho e `server_recorded_at` registra o carimbo oficial do servidor.
- **Isolamento organizacional incondicional**:
  - Políticas RLS em `public.activity_events` exigem vínculo ativo na organização independentemente da flag legada de transição da Etapa 2.1.
  - **Colaborador**: vê apenas os próprios eventos (`actor_user_id = auth.uid()`).
  - **Gerente**: vê os próprios eventos e os eventos das unidades em que atua como gerente.
  - **Controladoria**: vê os eventos das unidades autorizadas dentro da própria organização.
  - **Administrador da plataforma**: acesso global para auditoria e suporte autorizado.
- **Metadados enxutos**:
  - Restrição `CHECK (octet_length(metadata::text) <= 4096)` impede armazenamento de payloads extensos ou imagens no ledger de eventos.

---

## 2. Proposta de Regra de Atribuição de Mérito para Desmarcação e Re-conferência

*(Proposta técnica para avaliação e aprovação formal antes da ativação do motor de XP e missões na Etapa 2.3+.)*

### 2.1 Cenário Crítico
Um lote é conferido pelo Operador A (`VERIFICATION_COMPLETED #1`), posteriormente desmarcado pelo Operador A ou B (`VERIFICATION_REVERSED #2`) e novamente conferido pelo Operador C (`VERIFICATION_COMPLETED #3`) no mesmo dia operacional.

### 2.2 Regra Proposta (4 Princípios)
1. **Preservação integral da trilha**:
   - Os 3 eventos permanecem gravados de forma permanente em `activity_events`, encadeados por `reference_event_id`.
   - O evento `#1` recebe `event_status = 'reversed'` e `reversed_by_user_id = ator(#2)`; o evento `#2` aponta para `#1`; o evento `#3` aponta para `#2` e permanece `event_status = 'active'`.
2. **Regra do crédito único por lote/dia operacional**:
   - Cada `(lot_id, operational_date)` gera **no máximo 1 crédito de conferência válida** no dia operacional.
   - O crédito individual pertence exclusivamente ao autor do evento `VERIFICATION_COMPLETED` com `event_status = 'active'` no fechamento da janela operacional (no exemplo acima, Operador C).
   - O Operador A, cuja conferência foi revertida, **não acumula crédito** pelo evento revertido (e, quando o XP estiver ativo, eventual XP pendente/provisório daquela conferência é estornado por evento explícito `XP_REVERSED`, sem apagar o histórico).
3. **Atribuição coletiva vs. individual no checklist**:
   - Quando uma loja conclui 100% do checklist diário com 100 lotes conferidos (ex.: Lucas 40, William 35, João 25), a métrica coletiva da loja registra `100` lotes conferidos, mas cada colaborador recebe crédito individual estritamente proporcional aos lotes efetivamente conferidos por seu `auth.uid()` (`40`, `35` e `25`), além da participação individual no checklist concluído. O operador que confere o 100º lote recebe o registro de fechamento (`CHECKLIST_COMPLETED`), sem herdar os 75 lotes conferidos pelos colegas.
4. **Sinalização preventiva antifraude (sem punição automática)**:
   - Reversões isoladas ocasionais (erro de toque) são normais e registradas sem bloqueio operacional.
   - Padrões anômalos geram sinalização para revisão da Controladoria (sem bloqueio do fluxo de loja):
     - **Loop de reversão**: `>= 2` reversões no mesmo lote no mesmo dia operacional.
     - **Alternância rápida**: desmarcação e re-conferência em menos de 120 segundos com troca ou repetição do mesmo operador.
     - **Taxa de reversão elevada**: colaborador com índice de reversões acima de `15%` das conferências na semana (com amostra mínima de 20 conferências).
   - Quando o motor de XP for ativado na Etapa 2.3+, lotes com sinalização ativa aguardam validação da Controladoria antes de consolidar bônus de qualidade.

---

## 3. Medição Real de Armazenamento, Índices e Projeção de Crescimento

Os números abaixo foram **medidos diretamente em PostgreSQL real** durante a execução do cenário `E29` da suite automatizada (`tools/test_etapa2_2_activity_events.cjs`), sobre uma amostra real de **221 eventos operacionais** gravados em `public.activity_events` com todos os 9 índices B-tree/parciais criados e `ANALYZE public.activity_events` executado:

| Métrica Medida em PostgreSQL (`E29`) | Valor Medido |
|---|---:|
| Amostra real analisada (`COUNT(*)`) | **221 eventos** |
| Tamanho médio da tupla (`AVG(pg_column_size(ae.*))`) | **354 bytes** |
| Espaço físico da tabela (`pg_relation_size`) | **81.920 bytes** (~371 B/evento) |
| Espaço físico dos 9 índices (`pg_indexes_size`) | **319.488 bytes** (~1.446 B/evento) |
| Total tabela + índices por evento (conservador) | **1.816 bytes/evento** |
| Espaço total da relação com metadados (`pg_total_relation_size`) | **434.176 bytes** |
| Razão índice / tabela (amostra inicial de 221 linhas) | **3,90×** *(tende a ~1,8×–2,4× em páginas cheias)* |
| Latência de consulta paginada (`get_activity_history_page`, 20 itens) | **17 ms** |

### 3.1 Projeção Conservadora de Crescimento (base: 1.816 bytes/evento)

| Volume Operacional | Eventos / Mês (30d) | Crescimento Mensal | Eventos / Ano (365d) | Crescimento Anual (MB) | Crescimento Anual (GB) |
|---|---:|---:|---:|---:|---:|
| **1.000 eventos / dia** | 30.000 | **51,97 MB** | 365.000 | **632,25 MB** | **0,617 GB** |
| **5.000 eventos / dia** | 150.000 | **259,83 MB** | 1.825.000 | **3.161,23 MB** | **3,087 GB** |
| **10.000 eventos / dia** | 300.000 | **519,65 MB** | 3.650.000 | **6.322,47 MB** | **6,174 GB** |

> **Observação técnica**: como a medição de 221 linhas aloca no mínimo 1–2 páginas de 8 KB por índice B-tree, o custo unitário de `1.816 B/evento` representa um **teto conservador**. Em produção com centenas de milhares de registros e páginas preenchidas, espera-se ocupação real entre **1.050 e 1.400 B/evento** (redução de ~25% a 40% em relação ao teto acima).

---

## 4. Política Proposta de Retenção, Particionamento e Arquivamento

Para preservar desempenho constante nas consultas de histórico e auditoria sem destruir a rastreabilidade histórica:

| Camada | Janela de Tempo | Estratégia Técnica | Impacto para Usuário e Auditoria |
|---|---|---|---|
| **Quente (Hot)** | **0 a 18 meses** | Tabela operacional principal `public.activity_events` com todos os 9 índices ativos | Consultas em tempo real no app (paginação por cursor de 20 itens), indicadores individuais, missões e auditoria da Controladoria |
| **Particionamento Preventivo** | Gatilho: **> 2 milhões de eventos** (~3,5 GB) ou **6 meses a 10k eventos/dia** | Particionamento declarativo por `RANGE (operational_date)` em blocos trimestrais ou mensais | Mantém índices ativos pequenos na memória RAM (`shared_buffers`), acelera `VACUUM` e isola manutenção por período |
| **Morna (Warm)** | **18 a 36 meses** | Partições somente leitura (`FILLFACTOR = 100`), mantendo apenas índices de auditoria `(organization_id, operational_date)` e `(actor_user_id, operational_date)` | Reduz ~50% do espaço em índices mantendo consulta direta sob demanda pela Controladoria |
| **Fria / Arquivo (Cold)** | **> 36 meses** | Exportação imutável por organização (Parquet/CSV comprimido + manifesto SHA-256 em bucket seguro) + preservação definitiva de agregados mensais no banco | Reduz custo de banco primário sem perda de trilha legal/fiscal nem alteração de conquistas, patentes ou histórico consolidado do colaborador |

---

## 5. Ordem de Execução Manual no Supabase SQL Editor (Etapas 2.1 + 2.2)

| Ordem | Arquivo | Classificação | Finalidade |
|---:|---|---|---|
| 1 | `docs/etapa-2.1/00_preflight_audit_etapa_2_1.sql` | `[SOMENTE LEITURA]` | Pré-auditoria da base antes da Etapa 2.1 |
| 2 | `docs/etapa-2.2/00_preflight_audit_etapa_2_2.sql` | `[SOMENTE LEITURA]` | Pré-auditoria de triggers, RLS e legado antes da Etapa 2.2 |
| 3 | `supabase/migrations/20261222100000_etapa2_1_org_foundation_and_identity.sql` | `[MODIFICA O BANCO DE DADOS]` | Migração 1/3 — Fundação organizacional e identidade (Etapa 2.1) |
| 4 | `supabase/migrations/20261222101000_etapa2_1_multitenant_isolation_guard.sql` | `[MODIFICA O BANCO DE DADOS]` | Migração 2/3 — Guarda de isolamento multiempresa (Etapa 2.1) |
| 5 | `supabase/migrations/20261222110000_etapa2_2_activity_events_and_traceability.sql` | `[MODIFICA O BANCO DE DADOS]` | Migração 3/3 — `activity_events`, triggers, RPCs, RLS e índices (Etapa 2.2) |
| 6 *(opcional)* | `docs/sql-supabase-editor/CONSOLIDADO_INSTALACAO_ETAPAS_2_1_E_2_2.sql` | `[MODIFICA O BANCO DE DADOS]` | Alternativa consolidada em transação única substituindo os passos 3, 4 e 5 |
| 7 | `docs/etapa-2.2/90_validation_queries_etapa_2_1_e_2_2.sql` | `[SOMENTE LEITURA]` | Validação pós-instalação completa (tabelas, índices, funções, triggers, RLS e grants) |
| 8 *(rollback 2.2)* | `docs/etapa-2.2/99_rollback_etapa_2_2_preserve_events.sql` | `[MODIFICA O BANCO DE DADOS]` | Rollback não destrutivo da Etapa 2.2 (**preserva 100% dos eventos já coletados**) |
| 9 *(rollback 2.1)* | `docs/etapa-2.1/99_rollback_etapa_2_1.sql` | `[MODIFICA O BANCO DE DADOS]` | Rollback da Etapa 2.1 (executar apenas após o rollback 2.2, se necessário) |
