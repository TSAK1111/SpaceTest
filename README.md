# Sistema Solar 3D — Edição Definitiva Supernova

Simulação 3D interativa e ultra-realista do Sistema Solar em WebGL / Three.js com shaders personalizados (GLSL), atmosfera Rayleigh na Terra, luzes noturnas da cidade no hemisfério escuro, coroa e plasma dinâmico no Sol, rastros orbitais Keplerianos, Modo Foto 4K, Modo Diretor Cinemático, Câmera Livre 6-DOF desatrelada e Cosmic Music Player estilo Spotify com Equalizador Gráfico de 5 bandas e Amplificador Web Audio API.

---

## 🌐 Hospedagem no GitHub Pages (Opção `main` e `/ (root)`)

O repositório já está **100% pré-compilado e estruturado na raiz** para funcionar imediatamente com o GitHub Pages direto da branch **`main`** e diretório **`/ (root)`**, sem necessidade de configurar servidores de build ou Actions!

### Passo a passo rápido:

1. **Suba os arquivos para o seu repositório no GitHub:**
   ```bash
   git add .
   git commit -m "feat: Sistema Solar 3D pronto para GitHub Pages"
   git push origin main
   ```

2. **Ative o GitHub Pages:**
   - No GitHub, abra seu repositório e vá em **Settings** (Configurações).
   - No menu lateral esquerdo, clique em **Pages**.
   - Em **Build and deployment**:
     - **Source**: selecione `Deploy from a branch`
     - **Branch**: selecione `main`
     - **Folder**: selecione `/ (root)`
   - Clique em **Save**.

3. **Pronto!** Em poucos segundos, o GitHub Pages publicará seu site em:
   ```
   https://<seu-usuario>.github.io/<nome-do-repositorio>/
   ```

---

## 💡 Estúdio de Iluminação & Controle Individual do Sol

Uma aba dedicada na interface (`[☀️ ILUMINAÇÃO & SOL]`, atalho de teclado `[L]`) permite controlar todos os parâmetros fotométricos e astronômicos da cena:
- **Intensidade Individual do Sol (PointLight)**: De 0.0x até 10.0x com botões de atalho (0.5x Suave, 2.0x Natural, 3.5x Real, 6.0x Forte, 10.0x Supernova).
- **Espectro e Temperatura de Cor Estelar (Kelvin)**:
  - ☀️ **Solar Padrão (5.778 K - G2V)**: Espectro solar realista
  - ⚪ **Branco Radiante (9.600 K - A0V)**: Estilo Sirius / Vega
  - 🟠 **Anã Laranja (4.400 K - K5V)**: Estilo Alpha Centauri B
  - 🔵 **Supergigante Azul (32.000 K - O9)**: Estilo Rigel / Radiação UV
  - 🔴 **Anã Vermelha (3.000 K - M3V)**: Estilo Proxima Centauri
- **Brilho da Coroa & Erupções Solares**: Ajuste contínuo das proeminências e da coroa do Sol.
- **Alcance & Atenuação Física (Decay)**: Distância de iluminação de 4.000 a 25.000 unidades com expoente de decaimento ajustável.
- **Luz Ambiente do Vácuo Profundo**: Intensidade e 4 matizes cósmicos (Vácuo Cósmico, Nebulosa Azul, Espaço Violeta, Breu Absoluto).
- **Luz de Borda & Difusão Galáctica (Rim Light & Hemisphere)**: Realce dos contornos em crescente dos planetas na escuridão do espaço.
- **Exposição Tone Mapping (ACES Filmic)**: Ajuste fino de exposição cinematográfica sem saturação ou corte de brancos.

---

## 🌟 Melhorias Gráficas Implementadas

- **Sol com Granulação e Coroa Animada**: Shader de convecção de plasma solar multi-oitavas (`SunShader`), escurecimento de limbo cromosférico e coroa estelar com proeminências solares radiais (`SunCoronaShader`).
- **Terra Realista e Luzes Noturnas da Cidade**: Shaders dedicados com dispersão de Rayleigh no horizonte (`EarthAtmosphereShader`), nuvens tridimensionais rotativas e luzes noturnas douradas das metrópoles ativadas unicamente no hemisfério oposto ao Sol (`EarthNightShader`). Zero anéis incorretos na Terra.
- **Campo Estelar Multi-Espectral e Via Láctea 3D**: Mais de 20.000 estrelas com temperaturas de cor astronômicas (estrelas tipo O, B, A, F, G, K, M) e plano galáctico inclinado com núcleo denso.
- **Anéis de Saturno com Divisões Reais**: Textura de anéis com a Divisão de Cassini e intervalo de Encke nítidos.
- **Pós-processamento Cinemático HDR**: Unreal Bloom Pass ajustado, vinheta suave e filtros colorimétricos cinematográficos (Aesthetic Pink, Neon Cyberpunk, Warm Kodak, Cool Sci-Fi, Deep Void).

---

## 🎧 Cosmic Music Player Integrado

- **Upload de Áudio Local**: Carregue arquivos MP3, WAV, FLAC, OGG, M4A do seu computador.
- **Reprodução Contínua**: A música continua tocando em segundo plano quando você minimiza o player para explorar o cosmos.
- **Equalizador Gráfico de 5 Bandas**: Controles individuais de Sub-Bass (60Hz), Bass (250Hz), Mid (1kHz), Presence (4kHz) e Treble (12kHz).
- **Master Preamp & Amplificador**: Ganho ajustável de 0.5x até 3.0x com visualizador de espectro sonoro em tempo real.
- **Suporte a Playlist do YouTube / Streaming**: Integração direta para colar URLs ou IDs de vídeos/playlists.

---

## 📷 Modos de Câmera

- **Câmera Livre (Free Cam)**: Totalmente desatrelada de qualquer planeta. Voe pelo espaço com WASD / Espaço / C e olhe em 360° com o mouse.
- **Modo Cinemático**: Câmera autônoma de direção com cortes dinâmicos de aproximação, sobrevoo de horizonte e panorama solar.
- **Modo Foto**: Captura screenshots em alta resolução (16:9, 2.39:1 anamórfico, 1:1, 9:16) com pós-processamento completo.

---

## 💻 Desenvolvimento Local

Caso queira fazer alterações no código:

```bash
# Instalar dependências
npm install

# Iniciar servidor local de desenvolvimento (com HMR)
npm run dev

# Recompilar para GitHub Pages (atualiza a raiz automaticamente)
npm run build
```
