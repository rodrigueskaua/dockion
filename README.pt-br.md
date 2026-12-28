<div align="center">

<img src="media/icon.png" alt="dockion" width="128" height="128">

# dockion

**Containers Docker e Compose na barra lateral do VS Code**

[![VS Marketplace](https://vsmarketplacebadges.dev/version-short/rodrigueskaua.dockion.svg?style=flat-square)](https://marketplace.visualstudio.com/items?itemName=rodrigueskaua.dockion)
[![Open VSX](https://img.shields.io/open-vsx/v/rodrigueskaua/dockion?style=flat-square&label=open%20vsx)](https://open-vsx.org/extension/rodrigueskaua/dockion)
[![Downloads](https://img.shields.io/open-vsx/dt/rodrigueskaua/dockion?style=flat-square&label=downloads)](https://open-vsx.org/extension/rodrigueskaua/dockion)
[![CI](https://img.shields.io/github/actions/workflow/status/rodrigueskaua/dockion/ci.yml?branch=main&label=ci&style=flat-square)](https://github.com/rodrigueskaua/dockion/actions/workflows/ci.yml)
[![Licença](https://img.shields.io/github/license/rodrigueskaua/dockion?style=flat-square&label=licen%C3%A7a)](LICENSE)

[English](README.md) · **Português (Brasil)** · [Site](https://rodrigueskaua.github.io/dockion/pt-br/)

</div>

Seus containers Docker na barra lateral do VS Code, agrupados por projeto Compose. Funciona com Docker Desktop, OrbStack, Colima e qualquer ambiente que tenha o CLI `docker`.

![dockion no VS Code: containers agrupados por projeto Compose, os logs ao vivo de um container e como parar e iniciar um pela lista](images/demo.gif)

Instale pela aba de extensões (busque por **dockion**) ou rode `code --install-extension rodrigueskaua.dockion`.

## Sobre

Fiz o dockion para as coisas pequenas que me faziam abrir o Docker Desktop toda hora: ver o que está rodando, abrir uma porta, ler um log, subir ou parar um projeto.

A extensão [Container Tools](https://marketplace.visualstudio.com/items?itemName=ms-azuretools.vscode-containers), da Microsoft, também faz isso. Eu queria algo mais simples, no estilo da lista de containers do OrbStack, com os projetos na frente e os botões menos usados fora do caminho. O dockion é pequeno de propósito: não substitui o Container Tools, que faz muito mais (Dockerfile, registries, depuração), e as duas podem ficar instaladas juntas.

## Recursos

- Containers agrupados por projeto Compose, com seções **Em execução** e **Parado** e uma caixa de busca
- Um logo para cada imagem (mais de 90, do MySQL e Redis ao Jenkins e Ollama), uma letra para as imagens sem logo e um ponto de status verde ou cinza
- Portas publicadas como chips: clique em uma para abrir no navegador
- Memória e CPU de cada container em execução e o total de cada projeto. A CPU é a parte de todos os seus núcleos, então nunca passa de 100%. Em uma visão larga aparecem em colunas alinhadas, com uma barrinha de CPU
- Volumes e imagens, só para consulta: abra a lista, veja quais containers usam cada um e clique no nome para copiar. Dá para desligar qualquer um nas configurações
- Iniciar, parar e reiniciar um container, ou rodar Compose up, stop e restart em um projeto inteiro
- Logs do projeto inteiro, de todos os serviços ou só dos que você escolher
- Parar todos os containers em execução de uma vez, depois de confirmar
- Anexar o VS Code a um container em execução (precisa da extensão Dev Containers)
- Um painel de detalhes para cada container. **Info** mostra a imagem, o endereço, a saúde, as portas, os mounts, as variáveis de ambiente (os valores ficam ocultos até você clicar) e os labels do Compose.
- Logs ao vivo no painel de detalhes, com filtro, quebra de linha, horário e acompanhar. As linhas de log em JSON ganham cor, um tom conforme o nível e abrem como JSON formatado ao clicar. Também dá para abri-los no terminal integrado, e um shell também.
- Copiar a URL ou o id do container, inspecionar, abrir o arquivo Compose ou a pasta do projeto, tudo pelo menu de mais opções
- Oferece iniciar o Docker quando ele não está rodando (OrbStack, Docker Desktop, Colima e systemd)
- Atualiza a partir do `docker events`, sem polling
- Nenhuma ação destrutiva: o dockion nunca remove um container e nunca roda `compose down`

![Logs ao vivo de um container no painel de detalhes](images/logs-dark.png)

Ele segue o tema de cores do seu editor.

![As mesmas visões em um tema claro](images/overview-light.png)

## Requisitos

- VS Code 1.90 ou mais novo
- Um CLI `docker` funcionando. O dockion só conversa com o CLI, então deve funcionar com Docker Desktop, OrbStack, Colima e ambientes parecidos.

Se o VS Code não encontrar o `docker`, defina `dockion.dockerPath`.

## Instalação

Busque por **dockion** na aba de extensões, ou rode:

```
code --install-extension rodrigueskaua.dockion
```

Também está no [Marketplace](https://marketplace.visualstudio.com/items?itemName=rodrigueskaua.dockion). Para instalar uma versão específica, baixe o `.vsix` nas [releases](https://github.com/rodrigueskaua/dockion/releases) e escolha **Install from VSIX...** no menu `...` da aba de extensões.

## Como usar

1. Clique no ícone do dockion na barra de atividades.
2. Passe o mouse sobre um container para ver os botões. O menu `...` guarda as ações menos comuns.
3. Clique em um container para abrir os detalhes.
4. Clique no chip de uma porta para abrir esse endereço no navegador.

## Configurações

| Configuração | Padrão | Descrição |
|---|---|---|
| `dockion.dockerPath` | `docker` | Caminho do executável do docker |
| `dockion.promptToStartDocker` | `true` | Oferece iniciar o Docker quando ele não está rodando |
| `dockion.showUsage` | `true` | Mostra o uso de memória e CPU dos containers em execução e o total de cada projeto. O dockion pede isso ao Docker a cada poucos segundos enquanto a visão está aberta |
| `dockion.showVolumes` | `true` | Mostra a lista de Volumes. É só para consulta e só pergunta ao Docker quando você abre |
| `dockion.showImages` | `true` | Mostra a lista de Imagens. É só para consulta e só pergunta ao Docker quando você abre |
| `dockion.terminalLocation` | `editor` | Abre shells e logs de terminal ao lado do painel de detalhes (`editor`) ou no painel inferior (`panel`) |

O dockion fala português do Brasil quando o VS Code está nesse idioma (instale o pacote de idioma **Portuguese (Brazil)**).

## Solução de problemas

**A visão diz que o Docker não está rodando.** Inicie o Docker ou aceite a sugestão.

**O `docker` não é encontrado.** O VS Code aberto pelo Dock ou pelo menu Iniciar pode não ter o `PATH` do seu shell. Defina `dockion.dockerPath` com o caminho completo, por exemplo o resultado de `which docker`.

**Falta um container.** Containers sem labels do Compose aparecem em um grupo próprio. Use a caixa de busca para filtrar por nome, imagem, projeto ou serviço.

## Desenvolvimento

```
npm install
npm run build
```

Abra a pasta no VS Code e aperte F5 para abrir um Extension Development Host.

```
npm run typecheck
npm test
npm run package
```

## Roadmap

- Um aviso quando uma porta publicada já é usada por outro projeto

## Feedback

Achou um bug ou sentiu falta de algo? [Abra uma issue](https://github.com/rodrigueskaua/dockion/issues/new/choose). Se o dockion for útil para você, uma [avaliação no Marketplace](https://marketplace.visualstudio.com/items?itemName=rodrigueskaua.dockion&ssr=false#review-details) ajuda outras pessoas a encontrá-lo.

## Avisos de terceiros

Os ícones de marcas vêm do [devicon](https://github.com/devicons/devicon) (MIT), do [Simple Icons](https://simpleicons.org) (CC0) e do [Dashboard Icons](https://github.com/homarr-labs/dashboard-icons) (Apache-2.0). Os nomes e logos pertencem aos seus respectivos donos. Veja [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Licença

[MIT](LICENSE)
