# SKALEE CLOUD 1.0 — Relatório Técnico, Arquitetura e Viabilidade (Etapa 2.2B)

**Status da etapa:** Concluída exclusivamente em **laboratório isolado** (rota `/cloud-lab` e aba experimental `SKALEE CLOUD` na Central Administrativa) com dados fictícios.  
**Restrições rigorosamente cumpridas:** Nenhuma migração aplicada em produção, nenhum registro excluído, nenhum backup removido, nenhuma conta Google real conectada, nenhum dado real transferido, nenhuma alteração no aplicativo operacional, abertura cinematográfica, Skalito ou troféus, nenhuma cobrança ativada.

---

## 1. Arquitetura Proposta (Híbrida: Supabase + Google Drive API v3)

A arquitetura divide responsabilidades de forma limpa e auditável:

| Camada | Provedor | Responsabilidade | Dados Armazenados |
| :--- | :--- | :--- | :--- |
| **Quente (Operacional)** | **Supabase (Free — 500 MB)** | Fonte oficial de transações, autenticação, RLS multiempresa, permissões e consultas de baixa latência. | Usuários, empresas, lojas, setores, `validity_products`, janela recente de `activity_events` (configurável: 15/30/60/90/180d), missões em andamento, XP acumulado, patentes, troféus, personalizações do Skalito, `user_activity_daily_summary`, `user_activity_monthly_summary`, `archive_manifest`, `cloud_retention_policies` e `cloud_access_audit_log`. |
| **Fria (Histórico Privado)** | **Google Drive API v3 (Google AI Pro — 5 TB)** | Repositório privado, imutável e criptografado de arquivos históricos compactados, auditorias arquivadas, relatórios mensais, movimentações e fotografias antigas. | Pacotes `.jsonl.gz.enc` organizados em `Skalee Cloud/{Sistema}/Empresas/{organization_id}/Lojas/{retail_location_id}/Historico/{ano}/{mes}/`, além de `Auditorias/`, `Relatorios/`, `Fotografias/`, `Movimentacoes/`, `Backups/`, `Manifestos/` e `Recuperacao/`. |
| **Orquestração Segura** | **Supabase Edge Functions + Vault/Secrets** | OAuth 2.0 server-side (`drive.file`), motor diário de 15 passos, criptografia AES-256-GCM com AAD e consulta transparente com RBAC. | `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `GOOGLE_OAUTH_REFRESH_TOKEN`, `SKALEE_ARCHIVE_KEK` (separados do Google Drive e nunca expostos ao navegador). |

### Estrutura de Pastas Estável (por UUID)
```text
Skalee Cloud/
  Controle de Validade/
    Empresas/
      {organization_id}/
        Lojas/
          {retail_location_id}/
            Historico/{ano}/{mes}/
            Auditorias/
            Relatorios/
            Fotografias/
            Movimentacoes/
    Backups/
    Manifestos/
    Recuperacao/
  [Expansão nativa: Skalee Cartaz · Skalee TV · Fechamentos · Almoxarifado]
```

### Motor de Arquivamento de 15 Passos (Rotina Autônoma no Servidor)
1. Identificar registros elegíveis respeitando a retenção configurada e **excluindo automaticamente** registros em `audit_hold`, investigações abertas, reversões ou validações pendentes.
2. Separar em lotes incrementais por `(organization_id, retail_location_id, ano, mês)`.
3. Consolidar indicadores permanentes diários e mensais por usuário (`user_activity_daily_summary` / `user_activity_monthly_summary`), com deduplicação idempotente para impedir XP duplicado ou reprocessamento.
4. Serializar registros em **JSONL determinístico** (`schema_version = 1.0.0`).
5. Compactar com **GZIP** (redução medida em laboratório: **~76% a 84%** em JSONL operacional).
6. Criptografar com **AES-256-GCM** (IV aleatório de 12 bytes + AAD vinculado a `organization_id|retail_location_id|archive_type|period_start|period_end`), impedindo adulteração ou troca de escopo entre empresas/lojas.
7. Montar o manifesto (`archive_manifest`) com metadados completos e chave de idempotência.
8. Calcular **SHA-256** do JSONL original, do bloco GZIP e do envelope cifrado.
9. Enviar ao Google Drive via API v3 com escopo `drive.file`, sem links públicos e com retry/backoff exponencial progressivo (tratando 429, 503, queda de rede e token expirado).
10. Confirmar recebimento (`archive_status = 'uploaded'`).
11. Rebaixar o arquivo do Google Drive e validar o SHA-256 do pacote recebido (`verified`).
12. Descriptografar, descompactar GZIP, conferir SHA-256 do JSONL original e validar `records_count` exato.
13. Atualizar `archive_manifest` no Supabase com `verified_at` e `restore_tested_at` (`restore_validated` → `archived`).
14. Registrar o resultado na trilha `cloud_access_audit_log`.
15. Marcar `cleanup_eligible = true` **sem excluir dados** — a rotina de limpeza é separada, exige janela de carência após `restore_tested_at` e permanece **DESATIVADA por padrão**.

---

## 2. Viabilidade Técnica

**Veredito: ALTA VIABILIDADE TÉCNICA**, com as seguintes ressalvas arquiteturais críticas:

1. **Desacoplamento total dos colaboradores:** Apenas uma conta Google central (proprietário/institucional) autoriza o escopo mínimo `drive.file` via backend. Nenhum colaborador conecta conta Google nem recebe links do Drive.
2. **Arquivamento mensal por loja resolve egress e memória:** Em vez de baixar arquivos anuais gigantes, cada arquivo mensal compactado de 1.000 eventos/dia ocupa apenas **~2,8 MB** (GZIP) — cabendo com folga dentro dos 256 MB de RAM e 2s de CPU das Edge Functions.
3. **Ponto crítico obrigatório antes de liberar crescimento de eventos:** O banco atual já está em **342 MB / 500 MB (68,4%)**, sendo **221 MB (64,6%)** apenas `admin_audit_log` (mais de 107 mil registros de importação do catálogo) e **18 MB** do backup legado Base64. **O Skalee Cloud resolve 100% do crescimento futuro dos eventos**, mas **deve ser combinado com a Etapa 2.2A** (arquivar/otimizar o passado de `admin_audit_log` + corrigir trigger de importação em massa + remover Base64 duplicado após validação) para recuperar ~195–215 MB de margem imediata no Supabase Free.

---

## 3. Economia Projetada (Estimativas de Simulação — Base 342 MB / Limite 500 MB)

> **Transparência obrigatória:** Os valores abaixo são **estimativas de simulação** (modelo compacto Etapa 2.2A de ~640 B/evento na camada quente + índices + ~92 B/evento em JSONL+GZIP no Drive). Não representam medições reais de produção.

### Cenário A — Mantendo base atual de 342 MB (sem limpeza prévia de `admin_audit_log`)

| Eventos/dia | Política | 1 mês | 3 meses | 6 meses | 12 meses | 24 meses | Drive (24m) | Autonomia até 500 MB |
| ---: | :--- | ---: | ---: | ---: | ---: | ---: | ---: | :--- |
| **100** | Sem arquivamento | 343,9 MB | 347,7 MB | 353,4 MB | 364,8 MB | 387,6 MB | 0 MB | ~83 meses |
| **100** | Retenção 30d | 343,9 MB | 344,2 MB | 344,5 MB | 345,2 MB | 346,6 MB | 6,1 MB | 60+ meses |
| **500** | Sem arquivamento | 351,5 MB | 370,5 MB | 399,0 MB | 456,1 MB | **570,1 MB** | 0 MB | **16,6 meses** |
| **500** | Retenção 30d | 351,5 MB | 352,4 MB | 353,7 MB | 356,3 MB | 361,6 MB | 30,5 MB | **60+ meses** |
| **500** | Retenção 60d | 351,5 MB | 361,5 MB | 362,8 MB | 365,5 MB | 370,8 MB | 29,2 MB | **60+ meses** |
| **500** | Retenção 90d | 351,5 MB | 370,5 MB | 372,0 MB | 374,6 MB | 379,9 MB | 27,8 MB | **60+ meses** |
| **1.000** | Sem arquivamento | 361,0 MB | 399,1 MB | 456,1 MB | **570,3 MB** | **798,5 MB** | 0 MB | **8,3 meses** |
| **1.000** | Retenção 30d | 361,0 MB | 362,8 MB | 365,5 MB | 370,8 MB | 381,5 MB | 61,0 MB | **60+ meses** |
| **1.000** | Retenção 60d | 361,0 MB | 381,1 MB | 383,8 MB | 389,1 MB | 399,8 MB | 58,3 MB | **60+ meses** |
| **1.000** | Retenção 90d | 361,0 MB | 399,1 MB | 402,1 MB | 407,4 MB | 418,1 MB | 55,6 MB | **60+ meses** |
| **5.000** | Sem arquivamento | 437,2 MB | **627,5 MB** | **913,0 MB** | **1.484,0 MB** | **2.626,1 MB** | 0 MB | **1,7 meses** |
| **5.000** | Retenção 30d | 437,2 MB | 446,0 MB | 459,2 MB | 485,7 MB | **538,5 MB** | 304,9 MB | **14,7 meses** *(60+ meses após 2.2A)* |
| **5.000** | Retenção 60d | 437,2 MB | **537,6 MB** | **550,8 MB** | **577,2 MB** | **630,0 MB** | 291,6 MB | **1,7 meses** *(45+ meses após 2.2A)* |

**Economia projetada (1.000 eventos/dia · Retenção 30d em 24 meses):**
- **Sem arquivamento:** 798,5 MB (estoura o plano Free em ~8 meses).
- **Com Skalee Cloud (30d):** 381,5 MB no Supabase + apenas **61 MB** nos **5 TB** do Google Drive (**0,001% da cota do Drive**), economizando **417 MB (~91% do crescimento de eventos)**.

---

## 4. Limitações Conhecidas

1. **Google Drive não é banco transacional nem consulta SQL:** Consultas em períodos arquivados precisam baixar, validar SHA-256, descriptografar e descompactar o arquivo do mês/loja correspondente (~200 ms a 1,5 s no primeiro acesso; instantâneo dentro do TTL de cache seguro).
2. **Conta pessoal Google AI Pro vs Governança Institucional:** OAuth em conta pessoal possui restrição de app em "modo de teste" (refresh token expira em 7 dias se o app no Google Cloud não for publicado/verificado ou vinculado a Google Workspace). Além disso, dados corporativos de terceiros exigem consentimento formal e plano de migração para conta corporativa ou object storage (S3/GCS) caso o negócio escale.
3. **Egress do Supabase Free (5 GB/mês):** Leituras frequentes de muitos meses antigos ou reprocessamentos em massa podem consumir egress; por isso a arquitetura particiona por `(empresa, loja, mês)` e aplica cache temporário seguro.
4. **Arquivamento ≠ Backup completo:** O arquivamento move histórico frio por período, mas **não substitui** backups estruturais periódicos (schema + tabelas operacionais ativas) salvos separadamente na pasta `Backups/`.

---

## 5. Dependências

- Projeto no **Google Cloud Console** com **Google Drive API v3** ativada e cliente OAuth 2.0 Web configurado (apenas escopo `https://www.googleapis.com/auth/drive.file`).
- **Supabase Edge Functions** (já incluídas no plano Free: 500.000 invocações/mês) para troca de tokens, upload/download, criptografia e consulta híbrida.
- **Supabase Vault / Edge Function Secrets** para guarda isolada de `GOOGLE_OAUTH_CLIENT_SECRET`, `GOOGLE_OAUTH_REFRESH_TOKEN` e `SKALEE_ARCHIVE_KEK`.
- Agendador diário (`pg_cron` ou GitHub Actions / cron HTTP autenticado com secret dedicado) para acionar a rotina autônoma noturna.

---

## 6. Custos Potenciais e Controle de Quotas

| Recurso | Limite Gratuito / Já Contratado | Consumo Estimado (1.000 ev/dia) | Custo Adicional |
| :--- | :--- | :--- | ---: |
| **Supabase Database** | 500 MB (Free) | ~371 MB em 12m (ou ~176 MB após 2.2A) | R$ 0,00 |
| **Supabase Egress** | 5 GB / mês (Free) | ~6,5 MB / mês (0,13% da cota) | R$ 0,00 |
| **Supabase Edge Functions** | 500.000 invocações / mês (Free) | ~240 invocações / mês (0,05% da cota) | R$ 0,00 |
| **Google Drive API v3** | 12.000 req/min · 750 GB upload/dia | ~720 chamadas / mês (< 0,01%) | R$ 0,00 |
| **Google AI Pro Storage** | 5 TB (já contratado) | ~30 MB / ano (~0,0006%) | R$ 0,00 |

**Conclusão financeira:** **R$ 0,00 de custo adicional previsto**, mantendo-se com ampla folga em todos os limites gratuitos do Supabase e da API Google Drive.

---

## 7. Testes Realizados em Laboratório Isolado

- **Suíte `npm run test:cloud` (`tools/test_skalee_cloud.cjs`):** **20 / 20 PASS (C01 a C20)** com compressão GZIP real, criptografia AES-256-GCM real com AAD, checksum SHA-256 real, simulação de falhas (HTTP 503, queda de rede, HTTP 429, revogação OAuth, corrupção de bit), isolamento multiempresa (C12) e entre usuários (C13), preservação de XP/conquistas (C14), consulta de histórico antigo com cache (C15), projeções (C16), preservação 100% dos dados originais (C19) e integridade do aplicativo operacional (C20).
- **Correção crítica da Etapa 2.2A (`E31` em `npm run test:etapa2.2`):** **31 / 31 PASS**, garantindo que conferências em novo dia operacional sobre lotes com `is_verified = true` do dia anterior registrem corretamente nova autoria sem corromper jornadas anteriores.
- **Verificações do projeto:** `npm run build:web`, `npm run verify:ui-tokens`, `npm run typecheck`, `npm run test:etapa2.1`, `npm run test:etapa2.2`, `npm run test:cloud`, `npm run test:android` — todas executadas e validadas.

---

## 8. Configurações Necessárias no Google Cloud Console (Quando Aprovado)

1. Criar projeto dedicado no Google Cloud (ex.: `skalee-cloud-storage`) **sem habilitar faturamento (Billing desativado)**.
2. Ativar a API **Google Drive API** (`drive.googleapis.com`).
3. Configurar a **Tela de Consentimento OAuth (OAuth Consent Screen)**:
   - Tipo: Externo (ou Interno caso migre para Google Workspace).
   - Escopo único: `https://www.googleapis.com/auth/drive.file` (*Ver, editar, criar e excluir apenas arquivos específicos do Google Drive usados por este app*).
   - Adicionar exclusivamente o e-mail do proprietário da conta de armazenamento como usuário de teste (e avaliar publicação/verificação apenas se necessário para Refresh Token sem expiração de 7 dias).
4. Criar credencial **ID do cliente OAuth 2.0 (Aplicativo da Web)** com Redirect URI apontando **somente** para a Edge Function de callback administrativo (`https://<project-ref>.supabase.co/functions/v1/skalee-cloud-oauth-callback`).
5. Salvar `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `SKALEE_ARCHIVE_KEK` (32 bytes aleatórios em base64) e `CLOUD_CRON_SECRET` via `supabase secrets set` (nunca no código-fonte, nunca em `.env` versionado e nunca no frontend).
6. Executar o fluxo único de autorização do proprietário na Central Administrativa (com verificação de `platform_admin`) para gravar o `refresh_token` criptografado no Supabase Vault.

---

## 9. Plano de Integração Futura (Por Fases Controladas)

- **Fase 1 (Pré-requisito — Etapa 2.2A):** Executar o script `[SOMENTE LEITURA]` `docs/etapa-2.2a/00_audit_consumo_supabase_free.sql`, revisar o consumo de `admin_audit_log`, aprovar a otimização da trigger de importação em massa e aprovar a instalação enxuta das Etapas 2.1 + 2.2.
- **Fase 2 (Homologação Google Drive Real):** Configurar o projeto Google Cloud conforme Seção 8, implantar as Edge Functions (`skalee-cloud-oauth`, `skalee-cloud-archive`, `skalee-cloud-query`) em ambiente de homologação, aplicar `01_proposta_schema_skalee_cloud.sql` em homologação e validar 7 dias consecutivos de arquivamento + teste de restauração com **limpeza desativada**.
- **Fase 3 (Produção em Modo Somente-Arquivamento):** Ativar o arquivamento diário em produção mantendo **100% dos registros originais** por 14–30 dias de observação e conferência pela Controladoria.
- **Fase 4 (Limpeza Controlada Opcional):** Somente após aprovação formal do proprietário, habilitar a rotina independente de limpeza apenas para lotes com `archive_status = 'archived'`, `restore_tested_at` válido há pelo menos 7 dias e fora de qualquer `audit_hold`.
- **Fase 5 (Expansão Ecossistema Skalee):** Reutilizar o mesmo motor e estrutura de pastas para `Skalee Cartaz`, `Skalee TV`, `Fechamentos` e `Almoxarifado` — mantendo o adaptador de provedor desacoplado para permitir migração transparente futura para Google Workspace corporativo ou S3/GCS.
