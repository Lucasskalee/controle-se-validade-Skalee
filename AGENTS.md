# Orientações para trabalhar no Skalee

Antes de criar ou alterar qualquer interface (HTML, CSS ou JavaScript de visualização), é **mandatório ler e consultar o [DESIGN.md](DESIGN.md)** e os componentes existentes indicados nele. Utilize o guia para preservar a identidade visual Dark-First proprietária da Skalee, os temas e o comportamento responsivo mobile/desktop.

Regras estritas de Design e Tokens:
- Novos estilos devem utilizar estritamente os tokens oficiais `--sk-*` ou as variáveis legadas autorizadas na camada de compatibilidade do `DESIGN.md`.
- É proibido criar tokens arbitrários fora da convenção ou instalar frameworks externos de UI (como Tailwind, Bootstrap ou Ionic).
- Preserve as áreas de toque mínimas (44 × 44 px), tipografia com números tabulares (`tabular-nums`) e a eliminação de animações rotativas pesadas (`conic-gradient` contínuo).

O projeto usa HTML, CSS e JavaScript Vanilla, com Capacitor no Android. Prefira mudanças localizadas na estrutura atual.

Em alterações visuais, preserve cálculos de validade, contagens, filtros combináveis e fluxos de cadastro. Permissões de Auditoria e Relatórios devem continuar apoiadas no Supabase; a visibilidade de um controle não é uma autorização de acesso.

Execute as verificações adequadas à mudança descritas em `package.json` (incluindo `npm run verify:ui-tokens`, `npm run typecheck`, `npm run test:mobile` e `npm run test:android`) e informe resultados e limitações. Para mudanças apenas na documentação, confira links locais e o diff.

A modernização mobile está em validação local. A instrução atual do usuário é não realizar deploy em produção antes da validação; uma autorização posterior explícita pode alterar essa condição.

## Skill local de QA visual

Quando solicitado um ciclo de inspeção visual, utilize `.agents/skills/skalee-visual-qa/SKILL.md`. A skill usa o Chrome Headless/CDP existente, captura telas reais em `.tmp/skalee-visual-qa/`, inspeciona visualmente os PNGs e registra geometria, overflow, safe areas e áreas de toque. Correções devem ser pequenas, justificadas por evidência e limitadas à interface.

## Skills instaladas no projeto (`skills/`)

As seguintes skills estão instaladas localmente em `skills/` (cada pasta contém seu próprio `SKILL.md`):
- **Anti-UI-Slop** (`skills/anti-ui-slop`): criação, polimento, simplificação e auditoria de interface.
- **UI/UX Pro Max** (`skills/ui-ux-pro-max`, `skills/design`, `skills/design-system`, `skills/ui-styling`, `skills/brand`, `skills/banner-design`, `skills/slides`): catálogo de padrões, tipografia, acessibilidade e sistemas de design.
- **Taste Skill Classics** (`skills/taste-skill-v1`, `skills/taste-skill-v2-experimental`, `skills/gpt-tasteskill`, `skills/minimalist-skill`, `skills/soft-skill`, `skills/stitch-skill`, `skills/brutalist-skill`): direções visuais e refinamento estético.
- **Vercel Agent Skills & Find Skills** (`skills/web-design-guidelines`, `skills/writing-guidelines`, `skills/composition-patterns`, `skills/deploy-to-vercel`, `skills/vercel-optimize`, `skills/vercel-cli-with-tokens`, `skills/react-best-practices`, `skills/react-native-skills`, `skills/react-view-transitions`, `skills/find-skills`): diretrizes web, escrita de interface, deploy e descoberta de skills.

**Hierarquia obrigatória:** ao aplicar qualquer skill externa acima, as regras deste `AGENTS.md` e do [DESIGN.md](DESIGN.md) prevalecem sempre (identidade Dark-First Skalee, tokens oficiais `--sk-*` e stack HTML/CSS/JS Vanilla sem instalar Tailwind, Bootstrap ou frameworks externos de UI).
