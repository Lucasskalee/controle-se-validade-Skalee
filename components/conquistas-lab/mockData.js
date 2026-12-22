/**
 * Skalee Conquistas 1.0 — Etapa 1.1 (Protótipo Visual Isolado & Homologação Visual)
 * Dados 100% locais e demonstrativos. Nenhuma leitura ou escrita em banco de dados.
 */

export const RARITIES = {
  bronze: {
    id: "bronze",
    label: "Bronze",
    order: 1,
    color: "#D88B4E",
    lightColor: "#9A4D16",
    barStart: "#9E5624",
    barEnd: "#E6A168",
    glow: "rgba(216, 139, 78, 0.34)"
  },
  prata: {
    id: "prata",
    label: "Prata",
    order: 2,
    color: "#C7CDD5",
    lightColor: "#334155",
    barStart: "#64748B",
    barEnd: "#C7CDD5",
    glow: "rgba(147, 197, 253, 0.34)"
  },
  ouro: {
    id: "ouro",
    label: "Ouro",
    order: 3,
    color: "#E8B949",
    lightColor: "#9A6B06",
    barStart: "#B47B17",
    barEnd: "#FDE047",
    glow: "rgba(232, 185, 73, 0.38)"
  },
  platina: {
    id: "platina",
    label: "Platina",
    order: 4,
    color: "#7CEBFF",
    lightColor: "#0369A1",
    barStart: "#006BFF",
    barEnd: "#7CEBFF",
    glow: "rgba(0, 200, 255, 0.44)"
  },
  secreto: {
    id: "secreto",
    label: "Secreto",
    order: 5,
    color: "#B49BFF",
    lightColor: "#6D28D9",
    barStart: "#6D28D9",
    barEnd: "#C4B5FD",
    glow: "rgba(139, 92, 246, 0.42)"
  }
};

export const RANKS = [
  {
    id: "aprendiz",
    name: "Aprendiz",
    minLevel: 1,
    maxLevel: 5,
    xpPerLevel: 250,
    tierColor: "#94A3B8",
    frameClass: "sk-cq-frame-aprendiz",
    description: "Início da jornada operacional com foco em rigor de conferência."
  },
  {
    id: "conferente",
    name: "Conferente",
    minLevel: 6,
    maxLevel: 10,
    xpPerLevel: 500,
    tierColor: "#CD7F45",
    frameClass: "sk-cq-frame-conferente",
    description: "Domínio consistente das rotinas diárias de validade e checklist."
  },
  {
    id: "especialista",
    name: "Especialista",
    minLevel: 11,
    maxLevel: 20,
    xpPerLevel: 1200,
    tierColor: "#006BFF",
    frameClass: "sk-cq-frame-especialista",
    description: "Atuação preventiva qualificada em PVPS e lotes de alta prioridade."
  },
  {
    id: "guardiao",
    name: "Guardião",
    minLevel: 21,
    maxLevel: 30,
    xpPerLevel: 3000,
    tierColor: "#00C8FF",
    frameClass: "sk-cq-frame-guardiao",
    description: "Referência de proteção contra perdas e confiabilidade de auditoria."
  },
  {
    id: "guardiao_elite",
    name: "Guardião Elite",
    minLevel: 31,
    maxLevel: 40,
    xpPerLevel: 4200,
    tierColor: "#7CEBFF",
    frameClass: "sk-cq-frame-guardiao-elite",
    description: "Alto índice contínuo de qualidade e intervenção preventiva em loja."
  },
  {
    id: "mestre_prevencao",
    name: "Mestre da Prevenção",
    minLevel: 41,
    maxLevel: 50,
    xpPerLevel: 5600,
    tierColor: "#E8B949",
    frameClass: "sk-cq-frame-mestre",
    description: "Excelência sustentada em prevenção de perdas e disciplina operacional."
  },
  {
    id: "lenda_skalee",
    name: "Lenda Skalee",
    minLevel: 51,
    maxLevel: 999,
    xpPerLevel: 7500,
    tierColor: "#E0F7FF",
    frameClass: "sk-cq-frame-lenda",
    description: "Reconhecimento simbólico máximo de consistência e integridade operacional."
  }
];

export function getRankForLevel(level) {
  const safeLevel = Math.max(1, Number(level) || 1);
  return RANKS.find((r) => safeLevel >= r.minLevel && safeLevel <= r.maxLevel) || RANKS[0];
}

export function getNextRankForLevel(level) {
  const current = getRankForLevel(level);
  const idx = RANKS.indexOf(current);
  return idx >= 0 && idx < RANKS.length - 1 ? RANKS[idx + 1] : null;
}

export function getXpRequirementForLevel(level) {
  const safeLevel = Math.max(1, Number(level) || 1);
  if (safeLevel === 24) return 3000;
  const rank = getRankForLevel(safeLevel);
  return rank.xpPerLevel;
}

export const INITIAL_PROFILE = {
  name: "Lucas Skalee",
  initials: "LS",
  store: "Supermercado Sol 01",
  sector: "Controladoria",
  level: 24,
  xpCurrent: 2450,
  xpRequired: 3000,
  streakDays: 14,
  bestStreak: 22,
  qualityScore: 98.4,
  validatedChecksMonth: 186
};

export const INITIAL_TROPHIES = [
  // BRONZE (5) — 4 unlocked, 1 near unlock (80%)
  {
    id: "primeiros-passos",
    name: "Primeiros Passos",
    rarity: "bronze",
    xp: 10,
    description: "Realizar a primeira conferência validada.",
    story: "Toda operação de excelência começa com um primeiro registro feito com atenção real aos detalhes de lote e validade.",
    requirement: "Concluir 1 conferência diária validada no sistema.",
    current: 1,
    target: 1,
    unlocked: true,
    unlockedAt: "12/08/2026",
    unlockRate: 94.2
  },
  {
    id: "missao-cumprida",
    name: "Missão Cumprida",
    rarity: "bronze",
    xp: 20,
    description: "Participar da primeira conclusão validada de lote vendido.",
    story: "Quando um lote próximo ao vencimento é acompanhado e escoado antes da perda, a loja inteira ganha eficiência.",
    requirement: "Registrar ou colaborar em 1 conclusão validada de lote vendido.",
    current: 1,
    target: 1,
    unlocked: true,
    unlockedAt: "18/08/2026",
    unlockRate: 86.5
  },
  {
    id: "olhar-atento",
    name: "Olhar Atento",
    rarity: "bronze",
    xp: 30,
    description: "Realizar 10 conferências validadas.",
    story: "A constância transforma conferências isoladas em percepção apurada para antecipar desvios de validade.",
    requirement: "Atingir 10 conferências validadas sem divergência de auditoria.",
    current: 10,
    target: 10,
    unlocked: true,
    unlockedAt: "29/08/2026",
    unlockRate: 78.1
  },
  {
    id: "ronda-completa",
    name: "Ronda Completa",
    rarity: "bronze",
    xp: 50,
    description: "Finalizar o primeiro checklist diário validado.",
    story: "Encerrar a lista de prioridades do dia garante que nenhum item crítico fique fora do radar da equipe.",
    requirement: "Concluir 100% do checklist inteligente diário validado.",
    current: 1,
    target: 1,
    unlocked: true,
    unlockedAt: "04/09/2026",
    unlockRate: 71.8
  },
  {
    id: "sempre-presente",
    name: "Sempre Presente",
    rarity: "bronze",
    xp: 50,
    description: "Completar 3 jornadas consecutivas de trabalho.",
    story: "Ritmo constante respeitando a escala oficial: folgas programadas e feriados preservam sua sequência.",
    requirement: "Completar 3 jornadas seguidas de escala com entregas validadas.",
    current: 2,
    target: 3,
    unlocked: false,
    unlockedAt: null,
    unlockRate: 64.4
  },

  // PRATA (4) — 2 unlocked, 2 in progress / near unlock (50%)
  {
    id: "guardiao-da-validade",
    name: "Guardião da Validade",
    rarity: "prata",
    xp: 100,
    description: "Realizar 100 conferências validadas.",
    story: "Cem inspeções validadas demonstram domínio sólido sobre a qualidade e rastreabilidade dos produtos em gôndola.",
    requirement: "Completar 100 conferências validadas em múltiplos setores.",
    current: 100,
    target: 100,
    unlocked: true,
    unlockedAt: "22/10/2026",
    unlockRate: 41.3
  },
  {
    id: "disciplina-operacional",
    name: "Disciplina Operacional",
    rarity: "prata",
    xp: 150,
    description: "Completar 10 checklists diários.",
    story: "A disciplina não depende de urgências: ela sustenta a rotina limpa dia após dia.",
    requirement: "Finalizar 10 checklists diários completos e validados.",
    current: 10,
    target: 10,
    unlocked: true,
    unlockedAt: "11/11/2026",
    unlockRate: 35.6
  },
  {
    id: "prevencao-ativa",
    name: "Prevenção Ativa",
    rarity: "prata",
    xp: 200,
    description: "Participar de 10 intervenções preventivas comprovadas.",
    story: "Agir com antecedência com oferta, remanejamento ou destaque reduz perdas antes que o prazo se torne crítico.",
    requirement: "Comprovar 10 intervenções preventivas com redução de risco.",
    current: 5,
    target: 10,
    unlocked: false,
    unlockedAt: null,
    unlockRate: 27.9
  },
  {
    id: "consistencia",
    name: "Consistência",
    rarity: "prata",
    xp: 250,
    description: "Completar 15 jornadas de trabalho com qualidade validada.",
    story: "Entregar qualidade acima da média por quinze jornadas consolida confiança para toda a controladoria.",
    requirement: "Acumular 15 jornadas de trabalho com índice de qualidade validado.",
    current: 13,
    target: 15,
    unlocked: false,
    unlockedAt: null,
    unlockRate: 24.1
  },

  // OURO (3) — 1 unlocked, 2 in progress / near unlock (33%)
  {
    id: "especialista-em-pvps",
    name: "Especialista em PVPS",
    rarity: "ouro",
    xp: 500,
    description: "Realizar 500 conferências com critérios de rodízio validados.",
    story: "Primeiro que Vence, Primeiro que Sai aplicado com rigor técnico em quinhentas conferências validadas.",
    requirement: "Atingir 500 conferências com critérios de rodízio PVPS confirmados.",
    current: 500,
    target: 500,
    unlocked: true,
    unlockedAt: "02/12/2026",
    unlockRate: 12.8
  },
  {
    id: "excelencia-operacional",
    name: "Excelência Operacional",
    rarity: "ouro",
    xp: 750,
    description: "Completar 30 jornadas com alto índice de qualidade.",
    story: "Trinta jornadas consecutivas de alto desempenho sem falhas de conformidade elevam o padrão da unidade.",
    requirement: "Alcançar 30 jornadas com índice de qualidade operacional acima de 95%.",
    current: 26,
    target: 30,
    unlocked: false,
    unlockedAt: null,
    unlockRate: 9.4
  },
  {
    id: "mestre-da-prevencao",
    name: "Mestre da Prevenção",
    rarity: "ouro",
    xp: 1000,
    description: "Participar de 50 ações preventivas validadas.",
    story: "Cinquenta ações preventivas comprovadas representam impacto direto e mensurável na proteção de margem da loja.",
    requirement: "Comprovar 50 intervenções preventivas validadas pela Controladoria.",
    current: 18,
    target: 50,
    unlocked: false,
    unlockedAt: null,
    unlockRate: 6.7
  },

  // PLATINA (1) — 0 unlocked
  {
    id: "lenda-skalee",
    name: "Lenda Skalee",
    rarity: "platina",
    xp: 2000,
    description: "Desbloquear todas as conquistas principais da coleção inicial.",
    story: "O mais alto reconhecimento da galeria inicial Skalee: reservado aos profissionais que dominam cada etapa da prevenção de perdas.",
    requirement: "Desbloquear as 12 conquistas principais (Bronze, Prata e Ouro).",
    current: 7,
    target: 12,
    unlocked: false,
    unlockedAt: null,
    unlockRate: 2.1
  },

  // SECRETO (2) — 0 unlocked
  {
    id: "olhos-de-aguia",
    name: "Olhos de Águia",
    rarity: "secreto",
    xp: 350,
    hiddenTitle: "Conquista Secreta I",
    hiddenDescription: "Identidade e critérios revelados após o desbloqueio ou auditoria confirmada.",
    description: "Identificar uma divergência relevante confirmada pela auditoria.",
    story: "Você percebeu um desvio silencioso de lote que passou despercebido na rotina comum e protegeu o estoque com precisão cirúrgica.",
    requirement: "Sinalizar divergência relevante posteriormente confirmada pela Controladoria.",
    current: 0,
    target: 1,
    unlocked: false,
    revealed: false,
    unlockedAt: null,
    unlockRate: 4.5
  },
  {
    id: "alem-do-esperado",
    name: "Além do Esperado",
    rarity: "secreto",
    xp: 500,
    hiddenTitle: "Conquista Secreta II",
    hiddenDescription: "Desafio confidencial da Controladoria — revelado somente após o cumprimento.",
    description: "Cumprir um desafio especial definido pela Controladoria.",
    story: "Atuação exemplar em operação extraordinária definida pela Controladoria, com impacto direto em perdas evitadas.",
    requirement: "Concluir uma missão especial oficial emitida pela Controladoria.",
    current: 0,
    target: 1,
    unlocked: false,
    revealed: false,
    unlockedAt: null,
    unlockRate: 1.8
  }
];

export const INITIAL_MISSIONS = [
  {
    id: "m-diaria-1",
    cadence: "diaria",
    icon: "checklist",
    title: "Checklist Prioritário do Turno",
    objective: "Finalizar todas as verificações de itens críticos do checklist inteligente de hoje.",
    current: 9,
    target: 10,
    xp: 60,
    deadline: "Termina hoje às 22:00",
    completed: false
  },
  {
    id: "m-diaria-2",
    cadence: "diaria",
    icon: "pvps",
    title: "Auditoria de Rodízio PVPS",
    objective: "Validar o alinhamento PVPS em 6 lotes com vencimento em até 7 dias.",
    current: 6,
    target: 6,
    xp: 45,
    deadline: "Concluída hoje às 10:42",
    completed: true
  },
  {
    id: "m-diaria-3",
    cadence: "diaria",
    icon: "shield",
    title: "Intervenção Preventiva de Oferta",
    objective: "Sinalizar ou atualizar 2 produtos em janela preventiva antes dos últimos 3 dias.",
    current: 1,
    target: 2,
    xp: 50,
    deadline: "Termina hoje às 22:00",
    completed: false
  },
  {
    id: "m-semanal-1",
    cadence: "semanal",
    icon: "streak",
    title: "Semana de Qualidade Consistente",
    objective: "Completar 5 jornadas da escala com índice de conformidade acima de 95%.",
    current: 4,
    target: 5,
    xp: 180,
    deadline: "Encerra domingo · 2d restantes",
    completed: false
  },
  {
    id: "m-semanal-2",
    cadence: "semanal",
    icon: "batch",
    title: "Escoamento Controlado de Lotes",
    objective: "Concluir 8 lotes acompanhados com registro transparente de venda ou ação preventiva.",
    current: 6,
    target: 8,
    xp: 220,
    deadline: "Encerra domingo · 2d restantes",
    completed: false
  },
  {
    id: "m-semanal-3",
    cadence: "semanal",
    icon: "audit",
    title: "Zero Pendências Críticas",
    objective: "Manter o setor de Controladoria sem alertas críticos vencidos por 4 dias úteis.",
    current: 4,
    target: 4,
    xp: 150,
    deadline: "Concluída na semana",
    completed: true
  }
];

export const RANKING_DATA = {
  individual: {
    semanal: [
      { id: "u1", name: "Mariana Duarte", initials: "MD", store: "Supermercado Sol 01", sector: "Laticínios", level: 29, points: 1480, delta: "+2", trophies: { platina: 1, ouro: 3, prata: 4, bronze: 5 } },
      { id: "u2", name: "Lucas Skalee", initials: "LS", store: "Supermercado Sol 01", sector: "Controladoria", level: 24, points: 1410, delta: "+1", trophies: { platina: 0, ouro: 1, prata: 2, bronze: 4 }, isCurrentUser: true },
      { id: "u3", name: "Rafael Nogueira", initials: "RN", store: "Supermercado Sol 02", sector: "Mercearia", level: 26, points: 1365, delta: "-1", trophies: { platina: 0, ouro: 2, prata: 4, bronze: 5 } },
      { id: "u4", name: "Camila Ferreira", initials: "CF", store: "Supermercado Sol 01", sector: "Frios & Embutidos", level: 22, points: 1290, delta: "+3", trophies: { platina: 0, ouro: 1, prata: 3, bronze: 5 } },
      { id: "u5", name: "Henrique Alves", initials: "HA", store: "Supermercado Sol 03", sector: "Bebidas", level: 19, points: 1215, delta: "0", trophies: { platina: 0, ouro: 1, prata: 3, bronze: 4 } },
      { id: "u6", name: "Beatriz Moura", initials: "BM", store: "Supermercado Sol 02", sector: "Padaria", level: 17, points: 1140, delta: "+1", trophies: { platina: 0, ouro: 0, prata: 3, bronze: 5 } },
      { id: "u7", name: "Thiago Santana", initials: "TS", store: "Supermercado Sol 03", sector: "Controladoria", level: 15, points: 1085, delta: "-2", trophies: { platina: 0, ouro: 0, prata: 2, bronze: 5 } }
    ],
    mensal: [
      { id: "u2", name: "Lucas Skalee", initials: "LS", store: "Supermercado Sol 01", sector: "Controladoria", level: 24, points: 5940, delta: "+1", trophies: { platina: 0, ouro: 1, prata: 2, bronze: 4 }, isCurrentUser: true },
      { id: "u1", name: "Mariana Duarte", initials: "MD", store: "Supermercado Sol 01", sector: "Laticínios", level: 29, points: 5820, delta: "-1", trophies: { platina: 1, ouro: 3, prata: 4, bronze: 5 } },
      { id: "u3", name: "Rafael Nogueira", initials: "RN", store: "Supermercado Sol 02", sector: "Mercearia", level: 26, points: 5490, delta: "+2", trophies: { platina: 0, ouro: 2, prata: 4, bronze: 5 } },
      { id: "u4", name: "Camila Ferreira", initials: "CF", store: "Supermercado Sol 01", sector: "Frios & Embutidos", level: 22, points: 5110, delta: "0", trophies: { platina: 0, ouro: 1, prata: 3, bronze: 5 } },
      { id: "u5", name: "Henrique Alves", initials: "HA", store: "Supermercado Sol 03", sector: "Bebidas", level: 19, points: 4780, delta: "+1", trophies: { platina: 0, ouro: 1, prata: 3, bronze: 4 } }
    ],
    geral: [
      { id: "u1", name: "Mariana Duarte", initials: "MD", store: "Supermercado Sol 01", sector: "Laticínios", level: 29, points: 28640, delta: "0", trophies: { platina: 1, ouro: 3, prata: 4, bronze: 5 } },
      { id: "u3", name: "Rafael Nogueira", initials: "RN", store: "Supermercado Sol 02", sector: "Mercearia", level: 26, points: 26120, delta: "0", trophies: { platina: 0, ouro: 2, prata: 4, bronze: 5 } },
      { id: "u2", name: "Lucas Skalee", initials: "LS", store: "Supermercado Sol 01", sector: "Controladoria", level: 24, points: 24890, delta: "+1", trophies: { platina: 0, ouro: 1, prata: 2, bronze: 4 }, isCurrentUser: true },
      { id: "u4", name: "Camila Ferreira", initials: "CF", store: "Supermercado Sol 01", sector: "Frios & Embutidos", level: 22, points: 21450, delta: "-1", trophies: { platina: 0, ouro: 1, prata: 3, bronze: 5 } },
      { id: "u5", name: "Henrique Alves", initials: "HA", store: "Supermercado Sol 03", sector: "Bebidas", level: 19, points: 18910, delta: "+2", trophies: { platina: 0, ouro: 1, prata: 3, bronze: 4 } }
    ]
  },
  setor: {
    semanal: [
      { id: "s1", name: "Controladoria", initials: "CT", store: "Rede Sol · 3 unidades", sector: "Qualidade & Prevenção", level: 34, points: 4280, delta: "+1", trophies: { platina: 1, ouro: 6, prata: 11, bronze: 15 }, isCurrentUser: true },
      { id: "s2", name: "Laticínios & Frios", initials: "LF", store: "Rede Sol · 3 unidades", sector: "Perecíveis", level: 31, points: 4120, delta: "-1", trophies: { platina: 1, ouro: 5, prata: 10, bronze: 15 } },
      { id: "s3", name: "Mercearia Seca", initials: "MS", store: "Rede Sol · 3 unidades", sector: "Alto Giro", level: 27, points: 3890, delta: "+2", trophies: { platina: 0, ouro: 4, prata: 9, bronze: 14 } },
      { id: "s4", name: "Bebidas & Adega", initials: "BA", store: "Rede Sol · 3 unidades", sector: "Sazonal", level: 23, points: 3540, delta: "0", trophies: { platina: 0, ouro: 3, prata: 8, bronze: 12 } }
    ],
    mensal: [
      { id: "s1", name: "Controladoria", initials: "CT", store: "Rede Sol · 3 unidades", sector: "Qualidade & Prevenção", level: 34, points: 16920, delta: "0", trophies: { platina: 1, ouro: 6, prata: 11, bronze: 15 }, isCurrentUser: true },
      { id: "s2", name: "Laticínios & Frios", initials: "LF", store: "Rede Sol · 3 unidades", sector: "Perecíveis", level: 31, points: 16150, delta: "+1", trophies: { platina: 1, ouro: 5, prata: 10, bronze: 15 } },
      { id: "s3", name: "Mercearia Seca", initials: "MS", store: "Rede Sol · 3 unidades", sector: "Alto Giro", level: 27, points: 15020, delta: "-1", trophies: { platina: 0, ouro: 4, prata: 9, bronze: 14 } },
      { id: "s4", name: "Bebidas & Adega", initials: "BA", store: "Rede Sol · 3 unidades", sector: "Sazonal", level: 23, points: 13840, delta: "0", trophies: { platina: 0, ouro: 3, prata: 8, bronze: 12 } }
    ],
    geral: [
      { id: "s2", name: "Laticínios & Frios", initials: "LF", store: "Rede Sol · 3 unidades", sector: "Perecíveis", level: 31, points: 78400, delta: "0", trophies: { platina: 1, ouro: 5, prata: 10, bronze: 15 } },
      { id: "s1", name: "Controladoria", initials: "CT", store: "Rede Sol · 3 unidades", sector: "Qualidade & Prevenção", level: 34, points: 76950, delta: "+1", trophies: { platina: 1, ouro: 6, prata: 11, bronze: 15 }, isCurrentUser: true },
      { id: "s3", name: "Mercearia Seca", initials: "MS", store: "Rede Sol · 3 unidades", sector: "Alto Giro", level: 27, points: 71210, delta: "-1", trophies: { platina: 0, ouro: 4, prata: 9, bronze: 14 } }
    ]
  },
  loja: {
    semanal: [
      { id: "l1", name: "Supermercado Sol 01", initials: "S1", store: "Matriz · Dourados", sector: "Índice PVPS 98,6%", level: 36, points: 9840, delta: "0", trophies: { platina: 2, ouro: 9, prata: 18, bronze: 25 }, isCurrentUser: true },
      { id: "l2", name: "Supermercado Sol 02", initials: "S2", store: "Unidade Centro", sector: "Índice PVPS 96,4%", level: 32, points: 9210, delta: "+1", trophies: { platina: 1, ouro: 7, prata: 15, bronze: 23 } },
      { id: "l3", name: "Supermercado Sol 03", initials: "S3", store: "Unidade Parque", sector: "Índice PVPS 94,9%", level: 28, points: 8670, delta: "-1", trophies: { platina: 0, ouro: 6, prata: 14, bronze: 21 } }
    ],
    mensal: [
      { id: "l1", name: "Supermercado Sol 01", initials: "S1", store: "Matriz · Dourados", sector: "Índice PVPS 98,6%", level: 36, points: 39420, delta: "0", trophies: { platina: 2, ouro: 9, prata: 18, bronze: 25 }, isCurrentUser: true },
      { id: "l2", name: "Supermercado Sol 02", initials: "S2", store: "Unidade Centro", sector: "Índice PVPS 96,4%", level: 32, points: 37180, delta: "0", trophies: { platina: 1, ouro: 7, prata: 15, bronze: 23 } },
      { id: "l3", name: "Supermercado Sol 03", initials: "S3", store: "Unidade Parque", sector: "Índice PVPS 94,9%", level: 28, points: 34950, delta: "+1", trophies: { platina: 0, ouro: 6, prata: 14, bronze: 21 } }
    ],
    geral: [
      { id: "l1", name: "Supermercado Sol 01", initials: "S1", store: "Matriz · Dourados", sector: "Índice PVPS 98,6%", level: 36, points: 164800, delta: "0", trophies: { platina: 2, ouro: 9, prata: 18, bronze: 25 }, isCurrentUser: true },
      { id: "l2", name: "Supermercado Sol 02", initials: "S2", store: "Unidade Centro", sector: "Índice PVPS 96,4%", level: 32, points: 154320, delta: "0", trophies: { platina: 1, ouro: 7, prata: 15, bronze: 23 } },
      { id: "l3", name: "Supermercado Sol 03", initials: "S3", store: "Unidade Parque", sector: "Índice PVPS 94,9%", level: 28, points: 141900, delta: "0", trophies: { platina: 0, ouro: 6, prata: 14, bronze: 21 } }
    ]
  }
};

export const SKALITO_CATEGORIES = [
  { id: "todos", label: "Todos" },
  { id: "chapeus", label: "Chapéus" },
  { id: "oculos", label: "Óculos" },
  { id: "acessorios", label: "Acessórios" },
  { id: "aparencias", label: "Aparências" },
  { id: "auras", label: "Auras" },
  { id: "efeitos", label: "Efeitos" },
  { id: "emblemas", label: "Emblemas" }
];

export const INITIAL_SKALITO_CATALOG = [
  {
    id: "bone-skalee",
    category: "chapeus",
    slot: "hat",
    name: "Boné Skalee",
    rarity: "bronze",
    unlocked: true,
    requirement: "Desbloqueado ao atingir o Nível 5 (Aprendiz).",
    description: "Boné preto fosco com recorte azul elétrico e monograma S metálico na aba."
  },
  {
    id: "capelo-aprendiz",
    category: "chapeus",
    slot: "hat",
    name: "Capelo de Aprendiz",
    rarity: "prata",
    unlocked: true,
    requirement: "Desbloqueado ao completar a conquista Disciplina Operacional.",
    description: "Capelo tecnológico em grafite com borla ciano em homenagem à formação operacional."
  },
  {
    id: "coroa-dourada",
    category: "chapeus",
    slot: "hat",
    name: "Coroa Dourada",
    rarity: "ouro",
    unlocked: false,
    requirement: "Desbloquear a conquista Excelência Operacional (30 jornadas).",
    description: "Coroa minimalista em ouro escovado reservada aos destaques de qualidade."
  },
  {
    id: "oculos-escuros",
    category: "oculos",
    slot: "eyewear",
    name: "Óculos Escuros",
    rarity: "prata",
    unlocked: true,
    requirement: "Desbloqueado ao atingir a patente Conferente (Nível 6).",
    description: "Lentes fumê polarizadas com aro titânio mantendo o brilho ciano sob o visor."
  },
  {
    id: "visor-tatico",
    category: "oculos",
    slot: "eyewear",
    name: "Visor Tático Ciano",
    rarity: "ouro",
    unlocked: false,
    requirement: "Alcançar a patente Guardião Elite (Nível 31).",
    description: "Visor óptico translúcido com linha de varredura sutil para conferência precisa."
  },
  {
    id: "broche-controladoria",
    category: "acessorios",
    slot: "accessory",
    name: "Insígnia Controladoria",
    rarity: "prata",
    unlocked: true,
    requirement: "Desbloqueado ao completar 100 conferências validadas.",
    description: "Pin lateral prismático com selo de verificação de integridade."
  },
  {
    id: "halo-orbital",
    category: "acessorios",
    slot: "accessory",
    name: "Anel Orbital de Precisão",
    rarity: "platina",
    unlocked: false,
    requirement: "Desbloquear a conquista Lenda Skalee (Platina).",
    description: "Arco orbital fino em platina polida flutuando ao redor do mascote."
  },
  {
    id: "corpo-cristal",
    category: "aparencias",
    slot: "appearance",
    name: "Corpo de Cristal",
    rarity: "platina",
    unlocked: false,
    requirement: "Alcançar a patente Guardião Elite (Nível 31).",
    description: "Reflexo interno prismático translúcido em azul-gelo preservando o corpo Black Glass."
  },
  {
    id: "obsidiana-lendaria",
    category: "aparencias",
    slot: "appearance",
    name: "Aparência Obsidiana Lendária",
    rarity: "secreto",
    unlocked: false,
    requirement: "Revelar e desbloquear uma Conquista Secreta.",
    description: "Contorno de vidro vulcânico profundo com refração violeta controlada na base."
  },
  {
    id: "aura-eletrica-azul",
    category: "auras",
    slot: "aura",
    name: "Aura Elétrica Azul",
    rarity: "prata",
    unlocked: true,
    requirement: "Desbloqueado na patente Especialista (Nível 11).",
    description: "Halo de iluminação ambiente azul-elétrico e ciano emanando da plataforma."
  },
  {
    id: "aura-dourada",
    category: "auras",
    slot: "aura",
    name: "Aura Dourada",
    rarity: "ouro",
    unlocked: false,
    requirement: "Desbloquear Mestre da Prevenção (50 ações preventivas).",
    description: "Iluminação metálica quente em ouro refinado ao redor do pedestal."
  },
  {
    id: "particulas-cosmicas",
    category: "efeitos",
    slot: "effect",
    name: "Efeito de Partículas Cósmicas",
    rarity: "ouro",
    unlocked: true,
    requirement: "Desbloqueado ao completar a conquista Especialista em PVPS.",
    description: "Partículas sutis ciano e prata orbitando lentamente o Skalito."
  },
  {
    id: "emblema-guardiao",
    category: "emblemas",
    slot: "emblem",
    name: "Emblema Guardião Skalee",
    rarity: "prata",
    unlocked: true,
    requirement: "Desbloqueado ao atingir a patente Guardião (Nível 21).",
    description: "Projeção holográfica discreta do escudo Guardião na base do pedestal."
  },
  {
    id: "emblema-platina",
    category: "emblemas",
    slot: "emblem",
    name: "Emblema Platina Controladoria",
    rarity: "platina",
    unlocked: false,
    requirement: "Desbloquear todas as conquistas iniciais da coleção.",
    description: "Selo luminoso platina exibido no pedestal de honra do Skalito."
  }
];

export const INITIAL_EQUIPPED = {
  hat: null,
  eyewear: null,
  accessory: null,
  appearance: null,
  aura: "aura-eletrica-azul",
  effect: null,
  emblem: "emblema-guardiao"
};

export const INITIAL_HISTORY = [
  {
    id: "h-1",
    type: "trophy",
    rarity: "ouro",
    title: "Conquista desbloqueada: Especialista em PVPS",
    detail: "500 conferências com critérios de rodízio validados em gôndola.",
    xpDelta: "+500 XP",
    date: "02/12/2026 · 16:48"
  },
  {
    id: "h-2",
    type: "mission",
    rarity: "prata",
    title: "Missão diária concluída: Auditoria de Rodízio PVPS",
    detail: "6 lotes prioritários revisados dentro da janela de 7 dias.",
    xpDelta: "+45 XP",
    date: "Hoje · 10:42"
  },
  {
    id: "h-3",
    type: "level",
    rarity: "platina",
    title: "Evolução para o Nível 24 · Patente Guardião",
    detail: "Consistência de 14 jornadas completas com qualidade validada.",
    xpDelta: "Nível 24",
    date: "28/11/2026 · 19:15"
  },
  {
    id: "h-4",
    type: "trophy",
    rarity: "prata",
    title: "Conquista desbloqueada: Disciplina Operacional",
    detail: "10 checklists diários finalizados integralmente.",
    xpDelta: "+150 XP",
    date: "11/11/2026 · 18:05"
  },
  {
    id: "h-5",
    type: "trophy",
    rarity: "prata",
    title: "Conquista desbloqueada: Guardião da Validade",
    detail: "Marco de 100 conferências validadas pela Controladoria.",
    xpDelta: "+100 XP",
    date: "22/10/2026 · 14:22"
  },
  {
    id: "h-6",
    type: "trophy",
    rarity: "bronze",
    title: "Conquista desbloqueada: Ronda Completa",
    detail: "Primeiro checklist inteligente diário finalizado.",
    xpDelta: "+50 XP",
    date: "04/09/2026 · 17:30"
  }
];

export const QA_SCENARIOS = [
  { id: "perfil-inicial", label: "Perfil inicial" },
  { id: "perfil-avancado", label: "Perfil avançado" },
  { id: "colecao-completa", label: "Coleção completa" },
  { id: "todas-raridades", label: "Todas as raridades" },
  { id: "todos-bloqueados", label: "Todos bloqueados" },
  { id: "todos-desbloqueados", label: "Todos desbloqueados" },
  { id: "celebracao-platina", label: "Celebração de Platina" },
  { id: "evolucao-patente", label: "Evolução de patente" },
  { id: "skalito-original", label: "Skalito original" },
  { id: "skalito-personalizado", label: "Skalito personalizado" },
  { id: "ranking-completo", label: "Ranking completo" }
];

export const VIEWPORT_PRESETS = [
  {
    id: "desktop",
    label: "Desktop",
    dims: "Nativo",
    width: null,
    height: null,
    safeTop: 0,
    safeBottom: 0,
    platform: "desktop"
  },
  {
    id: "tablet",
    label: "Tablet",
    dims: "768 × 1024",
    width: 768,
    height: 1024,
    safeTop: 20,
    safeBottom: 16,
    platform: "tablet"
  },
  {
    id: "iphone-11-pro-max",
    label: "iPhone 11 Pro Max",
    dims: "414 × 896",
    width: 414,
    height: 896,
    safeTop: 44,
    safeBottom: 34,
    platform: "ios"
  },
  {
    id: "iphone-390",
    label: "iPhone 390 px",
    dims: "390 × 844",
    width: 390,
    height: 844,
    safeTop: 47,
    safeBottom: 34,
    platform: "ios"
  },
  {
    id: "android-360",
    label: "Android 360 px",
    dims: "360 × 800",
    width: 360,
    height: 800,
    safeTop: 24,
    safeBottom: 14,
    platform: "android"
  },
  {
    id: "android-412",
    label: "Android 412 px",
    dims: "412 × 915",
    width: 412,
    height: 915,
    safeTop: 24,
    safeBottom: 14,
    platform: "android"
  },
  {
    id: "compacto-320",
    label: "Compacto 320 px",
    dims: "320 × 568",
    width: 320,
    height: 568,
    safeTop: 20,
    safeBottom: 12,
    platform: "ios"
  }
];

export function createInitialDemoState() {
  return {
    profile: { ...INITIAL_PROFILE },
    trophies: INITIAL_TROPHIES.map((t) => ({ ...t })),
    missions: INITIAL_MISSIONS.map((m) => ({ ...m })),
    skalitoCatalog: INITIAL_SKALITO_CATALOG.map((i) => ({ ...i })),
    equipped: { ...INITIAL_EQUIPPED },
    previewingItemId: null,
    recentlyUnlockedIds: [],
    history: INITIAL_HISTORY.map((h) => ({ ...h })),
    activeTab: "visao-geral",
    trophyFilter: "todos",
    rankingScope: "individual",
    rankingPeriod: "semanal",
    skalitoCategory: "todos",
    animationsEnabled: true,
    forceSvgFallback: false,
    labDrawerOpen: false,
    qaDrawerOpen: false,
    mobileNavOpen: false,
    viewportPreset: "desktop",
    activeQaScenario: "perfil-inicial",
    trophyStudioOpen: false,
    studioRarity: "platina",
    studioUnlockState: "unlocked",
    studioLighting: "standard",
    studioAutoRotate: true,
    studioParticles: true,
    studioQuality: "high",
    studioShowFullRef: false,
    studioViewPreset: "front"
  };
}
