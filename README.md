<div align="center">

# Sistema Solar 3D — Edição Definitiva Supernova

**Uma simulação interativa do Sistema Solar em tempo real, direto no navegador.**

[![Site no ar](https://img.shields.io/badge/▶_Explorar_agora-tsak1111.github.io%2FSpaceTest-0ea5e9?style=for-the-badge)](https://tsak1111.github.io/SpaceTest/)
[![Three.js](https://img.shields.io/badge/Three.js-WebGL-black?style=for-the-badge&logo=three.js)](https://threejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vite.dev/)

![Terra em contraluz contra o Sol, com luzes noturnas das cidades](docs/screenshots/terra.jpg)

*Terra em contraluz: atmosfera em dispersão de Rayleigh e luzes das cidades no hemisfério noturno.*

</div>

---

## Sobre o projeto

O **Sistema Solar 3D — Edição Definitiva Supernova** é um observatório espacial interativo que roda inteiramente no navegador. Oito planetas, Plutão, a Lua, cinturões de asteroides, cometas, nebulosas e mais de 20 mil estrelas são renderizados em tempo real com WebGL e shaders GLSL próprios — sem instalar nada, sem baixar nada.

Cada corpo celeste tem órbita kepleriana, rotação axial, inclinação real do eixo e dados físicos consultáveis. A câmera pode orbitar livremente, perseguir um planeta, voar em 6 graus de liberdade ou assumir o papel de diretor de cinema, com cortes automáticos entre os astros.

<div align="center">

![Panorama do Sistema Solar com órbitas, cinturão de asteroides e nebulosa azul](docs/screenshots/panorama.jpg)

*Panorama orbital: o Sol ao centro, os cinturões e as trilhas keplerianas dos planetas.*

</div>

## Destaques

- **Sol vivo** — shader de plasma com granulação em múltiplas oitavas, escurecimento de limbo cromosférico, coroa animada e proeminências radiais.
- **Terra detalhada** — atmosfera com dispersão de Rayleigh, nuvens tridimensionais em rotação e luzes douradas das metrópoles acesas apenas no lado oposto ao Sol.
- **Anéis de Saturno** com a Divisão de Cassini e o intervalo de Encke renderizados com nitidez.
- **Céu profundo** — campo estelar multi-espectral (classes O, B, A, F, G, K e M), Via Láctea inclinada com núcleo denso, nebulosas volumétricas e cometas com cauda.
- **Pós-processamento cinematográfico** — bloom HDR seletivo, vinheta, aberração cromática sutil e filtros de cor (Aesthetic Pink, Neon Cyberpunk, Warm Kodak, Cool Sci-Fi e Deep Void).
- **Estúdio de iluminação** — controle fotométrico completo do Sol: intensidade de 0,0× a 10,0×, temperatura de cor de 3.000 K a 32.000 K, brilho da coroa, alcance e atenuação física da luz, matizes do vácuo e exposição ACES Filmic.
- **Cosmic Music Player** — player integrado com equalizador gráfico de 5 bandas, pré-amplificador, visualizador de espectro em tempo real, letras sincronizadas e suporte a arquivos locais e streaming.
- **Motor de áudio de síntese** — paisagem sonora gerada em tempo real com a Web Audio API, sincronizada ao estado do universo.

<div align="center">

![Saturno em primeiro plano com os anéis cruzando o Sol](docs/screenshots/saturno.jpg)

*Saturno em modo cinematográfico, com Júpiter e um cometa ao fundo.*

</div>

## Modos de câmera

| Modo | Descrição |
| --- | --- |
| **Órbita** | Gira ao redor do astro selecionado com zoom suave. |
| **Livre 6-DOF** | Voo totalmente desatrelado: `WASD` + `Espaço`/`C`, olhar em 360° com o mouse. |
| **Chase** | Persegue o planeta em movimento, acompanhando sua órbita. |
| **Solo** | Câmera sobre a superfície, olhando o horizonte do astro. |
| **Topo / Lado** | Vistas ortogonais do plano orbital. |
| **Cinemático** | Diretor autônomo com letterbox IMAX 2.39:1, legendas e cortes entre os astros. |
| **Modo Foto** | Captura em alta resolução (16:9, 2.39:1 anamórfico, 1:1 e 9:16) com pós-processamento completo. |
| **Tour Automático** | Visita guiada contínua por todos os corpos do sistema. |
| **Colisão & Explosão** | Simulação de impacto com física de fragmentos. |

<div align="center">

![Marte em silhueta contra a superfície incandescente do Sol](docs/screenshots/marte.jpg)

*Marte em silhueta contra a cromosfera solar.*

</div>

## Explorando

1. Abra **[tsak1111.github.io/SpaceTest](https://tsak1111.github.io/SpaceTest/)**.
2. Escolha um astro no seletor superior — do Sol a Plutão.
3. Troque o modo de câmera no painel lateral, ou aperte o modo **Cinemático** e deixe a direção automática conduzir a viagem.
4. Abra o **Cosmic Music Player** para ouvir música enquanto explora; o som continua tocando com o player minimizado.
5. Use o **Modo Foto** para capturar a cena em alta resolução.

<div align="center">

![Plutão em primeiro plano com as órbitas dos planetas ao fundo](docs/screenshots/plutao.jpg)

*Plutão, o planeta anão, com todo o sistema ao fundo.*

</div>

## Tecnologia

- **React 19** + **TypeScript** para a interface e o estado da simulação.
- **Three.js** (WebGL) para a renderização 3D, com shaders GLSL personalizados para Sol, atmosfera terrestre, coroa, nebulosas e pós-processamento.
- **Web Audio API** para o motor de síntese sonora, o equalizador e o visualizador de espectro.
- **Vite** para build e desenvolvimento, com publicação automática no **GitHub Pages** via GitHub Actions a cada push na `main`.

<div align="center">

![Vista ampla do sistema com cometas cruzando o plano orbital](docs/screenshots/panorama-cometas.jpg)

*Cometas cruzando o plano orbital sob a nebulosa azul.*

</div>

## Desenvolvimento local

```bash
# Instalar as dependências
npm install

# Servidor de desenvolvimento com HMR
npm run dev

# Build de produção
npm run build

# Verificação de tipos
npm run lint
```

## Estrutura

```
src/
├── App.tsx                 # Cena principal, câmeras e interface
├── audio/                  # Motor de síntese, DSP e equalizador
├── components/             # Player, painel de iluminação e overlays
├── scene/                  # Ambiente de espaço profundo e espaçonaves
├── shaders/                # Shaders cinematográficos GLSL
├── textures/               # Texturas procedurais dos astros
└── utils/                  # Astronomia, música e letras sincronizadas
```

---

<div align="center">

**[▶ Explorar o Sistema Solar agora](https://tsak1111.github.io/SpaceTest/)**

</div>


## Atualização de desempenho e exploração

- Resolução adaptativa ligada por padrão, com limite de pixels e indicação de FPS no painel de qualidade.
- Quatro presets sincronizam resolução do renderizador, bloom, pós-processamento e anti-aliasing FXAA.
- O terreno procedural tem micro-relevo filtrado por distância, melhor iluminação em mundos sem atmosfera e amostragem de altura consistente ao trocar de planeta.
- Os controles de movimento são liberados ao perder o foco da janela para evitar deslocamentos involuntários.
- A publicação automatizada valida tipos, executa testes e gera o bundle de produção antes de enviar ao GitHub Pages.

`node --import tsx --test src/utils/*.test.ts src/audio/*.test.ts src/components/*.test.ts` executa a suíte local.

## SpaceTest — evolução do observatório

### Experiência

- **Órbita:** Via Láctea procedural, núcleos galácticos e poeira interestelar, distribuição espectral de estrelas e nebulosas iluminadas. O brilho e a cor usam pós-processamento que preserva detalhes nas sombras e nos realces.
- **Mundos:** texturas materiais determinísticas e alinhadas, com relevo, crateras e rugosidade; principais luas e espaçonaves com geometria e materiais próprios. Imagens astronômicas existentes continuam sendo utilizadas quando disponíveis.
- **Exploração em primeira pessoa:** aceleração, gravidade por corpo, colisões e resistência a inclinações; saltos de duração dependente da gravidade; equipamento de exploração próximo à zona de pouso; cursor capturado opcionalmente. Nos gigantes gasosos e no Sol, a exploração representa uma sonda conceitual, não uma superfície sólida.
- **HUD:** orientação contextual de câmera, corpo selecionado, velocidade temporal, qualidade e resolução automática, com adaptação para toque e mouse.
- **Player:** fila e transporte remodelados, controles acessíveis, integração com os players oficiais de streaming e visualização do sinal de áudio local. A disponibilidade de conteúdo externo depende do provedor.
- **Desempenho:** atlas celeste filtrado, redução de cálculos por pixel, resolução dinâmica com orçamento de pixels, anti-aliasing e cache dos motores React/Three.js em chunks separados.
- **Compatibilidade:** requer navegador com WebGL 2. Em vez de uma tela preta, apresenta orientações se o contexto 3D estiver indisponível.

### Comandos da exploração

| Ação | Teclado/mouse |
|---|---|
| Movimento | WASD ou setas |
| Correr (mundo sólido) | Shift |
| Saltar / elevar sonda | Espaço |
| Agachar / baixar sonda | C |
| Alternar visão FPS (mouse capturado) | V |
| Retornar à base | R |
| Zoom óptico | Scroll |
| Sair do modo / liberar mouse | Esc |

No celular, joystick e botões exibem as ações equivalentes, com arraste para olhar e pinça para zoom.

### Desenvolvimento e validação

Use Node.js 24:

```sh
npm ci
npm run dev
npm run lint
npm test
npm run build
```

O build agora gera somente `dist/`, com fallback 404 e `.nojekyll`. O workflow do GitHub Actions testa e publica esse diretório a partir da branch `main`. A configuração de renderização é armazenada localmente no navegador; nenhum cadastro é necessário.

## Cataclismo cósmico e espaço profundo

A edição de eventos acrescenta um atlas de fenômenos distantes com três alvos
selecionáveis em câmera livre, quatro associações de estrelas, nebulosas com
camadas animadas e caudas de cometas curvas. Use **Controles → Atlas do espaço
profundo** para observar um sistema binário, uma fonte de acreção ou um
remanescente de supernova. O atlas tem controle próprio de visibilidade.

Na superfície, há correntes de poeira e nuvens específicas de cada mundo,
vegetação instanciada na Terra, auroras, relâmpagos distantes e equipamentos de
pesquisa animados na Lua e em outros mundos rochosos sem atmosfera. Os efeitos
respeitam pausa e preferências de movimento reduzido.

O botão **Supernova / Cataclismo** inicia uma sequência cinematográfica
**fictícia**, não uma previsão sobre o Sol ou o universo real:

1. Aproximação da anomalia e instabilidade das órbitas.
2. Contração estelar e intensificação da coroa.
3. Ignição e clarão único, limitado.
4. Frentes de choque esféricas, plasma e ejeção radial.
5. Gás, filamentos e nebulosa em expansão.
6. Remanescente compacto e jatos polares.
7. Reconstrução gradual dos corpos e das órbitas.
8. Epílogo com opção de repetir ou voltar à exploração.

A animação usa partículas e deformações procedurais na GPU, limites por
qualidade gráfica, estados determinísticos e restauração dos ajustes anteriores
ao encerrar. Também permite saltar para o impacto ou sair com Esc. Os efeitos
sonoros são sintetizados pelo mecanismo Web Audio já existente e respeitam o
controle de áudio; não representam propagação real de som no vácuo.

## Expedição terrestre — Vale Aurora

A exploração da Terra é um cenário procedural de vale alpino, não uma
reprodução geográfica em escala real. Entre pelo botão **1ª Pessoa** com a
Terra selecionada; a cena inicia de dia em um cume a 184 m de altitude
local, com uma vista aberta para o vale e destinos da expedição.

- Relevo contínuo de 2,4 km no campo de visão, picos geométricos em camadas,
  encostas verdes e rochosas, trilha sinuosa do cume, rio e lago. O terreno determina a
  altura de contato, áreas ribeirinhas e profundidade da água.
- Refúgio Aurora com arquitetura original, janela panorâmica, interior
  acessível, terraço amplo de observação, escadas, assentos e luminárias.
  Árvores geométricas, rochas, flores facetadas e vegetação animada.
- Direção de arte original em aquarela: céu menta e creme, nuvens pintadas,
  pigmentos corais, sombras de tinta e neblina lavanda. A textura de papel
  é procedural, o horário altera iluminação e matizes, e a noite preserva
  o céu estrelado. Não usa arte ou trilha de jogos de terceiros.
- Travessia terrestre: caminhada, corrida, resistência, agachamento, salto,
  colisão em encostas, água rasa e flutuação na água profunda. Som de passos
  procedural varia entre grama, cascalho, água e outras superfícies.
- HUD mostra localização, rumo, velocidade, estado de movimento e destinos
  realmente visitados. Sensibilidade do olhar e intensidade de movimento da
  câmera podem ser ajustadas; os controles táteis e desktop permanecem.

O ambiente terrestre tem limites de detalhe por qualidade e hardware; os
outros mundos, o observatório orbital e a sequência de cataclismo foram
preservados.

## Estúdio cinematográfico

O modo Cinema possui direção automática de 17 tomadas, seleção manual e
transições controladas, com enquadramentos monumentais do horizonte planetário,
terminador, anéis, Terra–Lua e superfície solar. A escala visual é de fotografia
cinematográfica: os astros continuam seguindo a escala ilustrativa do simulador,
sem pretensão de distâncias astronômicas reais na tela.

- **Adaptativo:** perfil cinematográfico com ajuste dinâmico.
- **Estúdio:** orçamento de renderização superior, supersampling e bloom com
  buffers maiores; selecionado por padrão.
- **Fidelidade:** máxima resolução dentro dos limites do dispositivo, capaz de
  exigir mais da GPU em troca de menor fluidez. Dispositivos móveis, renderização
  por software e memória limitada mantêm limites de segurança.

O cinema melhora o detalhe próximo de planetas e anéis, remove trajetórias
artificiais que prejudicam a composição e usa gradação cinematográfica,
difração luminosa seletiva e microcontraste. As preferências de qualidade da
exploração são preservadas ao retornar ao observatório.

O painel mostra a resolução física e FPS medidos, não um FPS garantido.
Há quatro proporções de enquadramento e captura PNG **renderizada de verdade**,
solicitada em 1080p, 1440p ou 2160p, limitada pela capacidade do dispositivo.
O enquadramento e os render targets do modo ao vivo são restaurados após a captura.

## Rotação astronômica e escala visual

Os períodos siderais de referência vêm da
[Planetary Fact Sheet (NASA/NSSDC)](https://nssdc.gsfc.nasa.gov/planetary/factsheet/)
e usam as convenções astronômicas de prógrada e retrógrada. A Terra tem
23,9345 h, Júpiter 9,9 h e Vênus aproximadamente 243 dias retrógrados.
O Sol usa uma referência média próxima ao equador e cisalhamento
diferencial por latitude ([NASA](https://science.nasa.gov/sun/facts/)).

No controle **Relógio astronômico**, escolha:

- **Exibição:** rotação a 1 hora simulada por segundo em 1×, com órbitas
  planetárias aceleradas para facilitar a exploração. A data acompanha
  as órbitas; a escala temporal não é única.
- **Tempo único:** rotação e translação seguem 1 hora de simulação por
  segundo em 1× e multiplicador axial 1×. O controle de rotação pode
  deliberadamente alterar ou pausar um astro para demonstração.

O relógio inicia com posições orbitais ilustrativas, não uma efeméride
de observação. A Lua mantém a rotação síncrona no modo normal; a pausa
individual permite demonstrar a diferença entre rotação e translação.
O sentido reverso e a pausa não dependem da taxa de quadros.

A ambientação orbital usa galáxias, nebulosas e poeira procedurais, com
faixa galáctica mais ampla e partículas de profundidade. As atmosferas
dos planetas usam duas camadas ópticas aproximadas, brilho de terminador
e auroras terrestres modeladas; anéis de gelo conservam transparência,
sombra planetária, sombra dos anéis sobre o próprio planeta e microfaixas filtradas. Mapas procedurais de tempestades,
rochas e nuvens complementam os mapas existentes.

## Terra viva: personagem, clima e gráficos independentes

A exploração terrestre mantém a direção de arte original em aquarela no
céu e na luz, mas com solo verde, rochas naturais, vegetação em camadas,
flores e florestas de horizonte. O refúgio Aurora continua no cume.

- **Câmera:** primeira pessoa, seguimento e vista frontal externa
  (atalho V na Terra). O avatar 3D procedural original tem articulações
  animadas em caminhada, corrida, agachamento, salto, queda e natação.
  Nenhuma fotografia de referência foi incorporada ao projeto. A anatomia
  facial usa uma malha adaptada do projeto MakeHuman Community, liberada
  sob [CC0](https://github.com/makehumancommunity/makehuman/blob/master/LICENSE.ASSETS.md),
  com roupagem, cabelo, materiais e proporções personalizados.
- **Clima:** céu limpo, nublado, chuva, temporal, neblina e automático.
  As transições alteram nuvens, visibilidade, luz, vento, precipitação,
  solo molhado e ondulações. O áudio de vento, chuva e trovões é sintetizado
  pelo motor e acompanha o controle de som. O temporal evita flashes repetitivos e
  respeita a preferência de movimento reduzido.
- **Gráficos da Terra:** quatro níveis, densidade de vegetação, detalhe
  de clima, sombras de contato e resolução adaptativa configuráveis.
  As preferências ficam no navegador e não alteram a exploração orbital
  ou o estúdio cinematográfico. O hardware mantém seus limites de segurança.

## Novo horizonte terrestre

A paisagem do cume possui colinas irregulares, cordilheiras mais distantes,
margens de água azul-jade e vegetação com maior diversidade e níveis de
detalhe. Pássaros e borboletas procedurais aparecem em condições favoráveis.
O terreno usa variação suave de pigmentos e microdetalhe filtrado, enquanto
a neblina se acumula no vale e dissolve o horizonte nas condições densas.
A noite tem um céu próprio, estrelas discretas e uma lua artificial
procedural com crateras, halo e iluminação local, sem alterar a órbita
da Lua do observatório solar.

## Narnia — expedição, estações e estrada de serra

A experiência terrestre passa de uma paisagem contemplativa para um pequeno
mundo de exploração. O refúgio do cume mantém a vista panorâmica; o alojamento
florestal, a estação científica à margem do lago e o observatório de crista
têm acessos próprios, pontos de interação e geometria com colisão. Os caminhos
a pé e a estrada de terra de serra compartilham a mesma superfície contínua
usada pela simulação, sem degraus ou travessias de água invisíveis.

* **Mochila:** água, frutos silvestres e ração recuperam fôlego; a lanterna
  ilumina o chão e os objetos; amostras minerais podem ser analisadas na
  estação científica para gerar relatórios. O inventário e as descobertas
  são salvos no navegador. Os itens coletados não reaparecem ao recarregar.
* **Interação:** aproxime-se dos suprimentos, das estações ou da lambreta
  e pressione **E** (ou toque no botão contextual). **I** abre e fecha a
  mochila. Os atalhos e as opções da Terra aparecem no HUD.
* **Lambreta:** modelo 3D procedural original estacionado próximo ao
  refúgio. **W/S** aceleram e recuam, **A/D** esterçam e **Espaço** freia.
  Desça do veículo quando estiver parado. No celular, use o controle
  analógico e os botões contextuais. A inclinação, a aderência, a chuva
  e os obstáculos influenciam o deslocamento.
* **Ambiente:** nuvens e neblina artísticas, lua local no céu noturno,
  chuva com impactos no chão, detalhes de pigmento e relevo no terreno,
  reflexos úmidos, pássaros e vaga-lumes. A qualidade configurável limita
  a geometria e os detalhes que poderiam causar cintilação em telas menores.
* **Áudio:** paisagem sonora procedural original em Web Audio, iniciada
  após interação do jogador: floresta, vento, água, insetos, chuva,
  trovões, abafamento em abrigos e motor da lambreta. As camadas param
  ao sair do modo terrestre e respeitam o controle de som.

O planeta e sua escala orbital continuam disponíveis separadamente; os
sistemas de exploração, inventário, clima e veículo são exclusivos da Terra.

### Expedição aprimorada: estrada, chuva e inverno

A lambreta tem aceleração, freio, marcha à ré, esterço em baixa velocidade
e recuperação de contato ao contornar bordas, sem atravessar muros ou água.
A estrada tem curvas suavizadas, cartway de aproximadamente 6,6 m e transições
de inclinação graduais; a suspensão e o avatar acompanham o movimento.
Chuva, neve e aderência do solo alteram o limite de velocidade e a frenagem.

No celular, as **setas de direção** e os **pedais independentes de aceleração,
freio e ré** funcionam simultaneamente. A barra inferior exibe quatro atalhos de
itens; toque para selecionar, use o botão `Usar` ou as teclas **1–4** e **Q**
no desktop. A mochila continua acessível com **I**.

O seletor de clima inclui **Neve**. Flocos em múltiplas camadas têm profundidade
e oclusão pelos abrigos; a cobertura se deposita gradualmente sobre o chão,
vegetação e telhados e derrete com o retorno ao tempo claro. Chuva aumenta a
umidade do solo, escurece materiais e cria reflexos e pequenas ondulações
nas regiões molhadas. A densidade de partículas, distância dos detalhes e
resolução continuam adaptativas para evitar desperdício de GPU.

### Direção de arte — calçamento, materiais e construção

O vale recebe uma biblioteca procedural original de materiais repetíveis,
com albedo, microrelevo, normais e rugosidade. A estrada de serra usa pedras
irregulares com musgo nas juntas, sem mudar a superfície física já testada.
Granito, terra, gramado e solo de floresta usam texturas distintas em escala de
metros; a chuva e a cobertura de neve modificam esses materiais. Marcos,
pedras de beira e pequenas contenções são distribuídos por instâncias fora
do espaço de condução.

A cabana e as estações usam madeira com veios, alvenaria, telhas de ardósia,
reboco, metal e tecido, com UVs em escala física. As fachadas ganham caixilhos,
peitoris, vigas, calhas e ferragens; o mobiliário e os espaços de acesso
continuam sujeitos às mesmas colisões e alturas jogáveis. Spruces, árvores
de copa larga e bétulas possuem ramificações e folhas em camadas, variantes,
casca texturizada, flores, samambaias e níveis de detalhe próximos e distantes.

Os modos Alto e Ultra da Terra usam resolução interna superior, filtragem
anisotrópica e, em hardware compatível, antialiasing SMAA e sombras direcionais
PCF de alcance local. Os perfis móveis e por software conservam a resolução
adaptativa, sombras de contato e antialiasing leve. O modo orbital e o estúdio
cinematográfico continuam com suas próprias preferências.

## Edição nativa Android — SpaceTest: Aurora

O diretório [native/](native/README.md) contém a primeira versão jogável na engine Godot 4: renderização 3D nativa, exploração orbital, expedições planetárias, Vale Aurora, inventário, pesquisa, lambreta e clima. Execute `node scripts/bake-native.mjs` para gerar os materiais a partir dos geradores do projeto. A edição web continua independente.
