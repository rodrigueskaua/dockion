<div align="center">

<img src="media/icon.png" alt="dockion" width="128" height="128">

# dockion

**Docker containers and Compose in the VS Code sidebar**

[![VS Marketplace](https://vsmarketplacebadges.dev/version-short/rodrigueskaua.dockion.svg?style=flat-square)](https://marketplace.visualstudio.com/items?itemName=rodrigueskaua.dockion)
[![Open VSX](https://img.shields.io/open-vsx/v/rodrigueskaua/dockion?style=flat-square&label=open%20vsx)](https://open-vsx.org/extension/rodrigueskaua/dockion)
[![Downloads](https://img.shields.io/open-vsx/dt/rodrigueskaua/dockion?style=flat-square&label=downloads)](https://open-vsx.org/extension/rodrigueskaua/dockion)
[![CI](https://img.shields.io/github/actions/workflow/status/rodrigueskaua/dockion/ci.yml?branch=main&label=ci&style=flat-square)](https://github.com/rodrigueskaua/dockion/actions/workflows/ci.yml)
[![License](https://img.shields.io/github/license/rodrigueskaua/dockion?style=flat-square&label=license)](LICENSE)

**English** · [Português (Brasil)](https://github.com/rodrigueskaua/dockion/blob/main/README.pt-br.md) · [Website](https://rodrigueskaua.github.io/dockion/)

</div>

Your Docker containers in the VS Code sidebar, grouped by Compose project. Works with Docker Desktop, OrbStack, Colima and any setup that has the `docker` CLI.

![dockion in VS Code: containers grouped by Compose project, a container's live logs, and stopping and starting one from the list](images/demo.gif)

Install it from the Extensions view (search for **dockion**) or run `code --install-extension rodrigueskaua.dockion`.

## About

I made dockion for the small things I kept opening Docker Desktop for: checking what is running, opening a port, reading a log, starting or stopping a project.

The container view of Microsoft's [Container Tools](https://marketplace.visualstudio.com/items?itemName=ms-azuretools.vscode-containers) extension can do these too. I wanted a simpler interface, closer to the container list in OrbStack, with projects first and the less common buttons out of the way. dockion is small on purpose. It does not replace Container Tools, which does a lot more (Dockerfiles, registries, debugging), and the two work side by side.

## Features

- Containers grouped by Compose project, with **Running** and **Stopped** sections and a search box
- A logo for each image (more than 90, from MySQL and Redis to Jenkins and Ollama), a letter badge for images without one, and a green or grey status dot
- Published ports as chips: click one to open it in the browser
- Memory and CPU for each running container and the total for each project. CPU is the share of all your cores, so it never goes past 100%. In a wide view they show as aligned columns with a small CPU bar
- Volumes and images, read-only: open the list, see which containers use each one, click a name to copy it. Turn either one off in the settings
- Start, stop and restart a container, or run Compose up, stop and restart for a whole project
- Logs of a whole project, for all services or the ones you pick
- Stop every running container at once, after a confirmation
- Attach VS Code to a running container (needs the Dev Containers extension)
- A details panel for each container. **Info** shows the image, address, health, ports, mounts, environment variables (values stay hidden until you click them) and Compose labels.
- Live logs in the details panel, with filter, wrap, timestamps and follow. JSON log lines are colored, tinted by level, and open as formatted JSON when you click them. They can also open in the integrated terminal, and so can a shell.
- Copy the URL or the container id, inspect, open the Compose file or the project folder, all from the more menu
- Offers to start Docker when it is not running (OrbStack, Docker Desktop, Colima and systemd)
- Updates from `docker events`, without polling
- No destructive actions: dockion never removes a container and never runs `compose down`

![Live logs of a container in the details panel](images/logs-dark.png)

It follows your color theme.

![The same views in a light theme](images/overview-light.png)

## Requirements

- VS Code 1.90 or later
- A working `docker` CLI. dockion only talks to the CLI, so it should work with Docker Desktop, OrbStack, Colima and similar setups.

If VS Code cannot find `docker`, set `dockion.dockerPath`.

## Installation

Search for **dockion** in the Extensions view, or run:

```
code --install-extension rodrigueskaua.dockion
```

It is also on the [Marketplace](https://marketplace.visualstudio.com/items?itemName=rodrigueskaua.dockion). To install a specific build, download the `.vsix` from the [releases](https://github.com/rodrigueskaua/dockion/releases) and pick **Install from VSIX...** in the `...` menu of the Extensions view.

## Usage

1. Click the dockion icon in the Activity Bar.
2. Hover a container to see its buttons. The `...` menu holds the less common actions.
3. Click a container to open its details.
4. Click a port chip to open that address in the browser.

## Settings

| Setting | Default | Description |
|---|---|---|
| `dockion.dockerPath` | `docker` | Path to the docker executable |
| `dockion.promptToStartDocker` | `true` | Offer to start Docker when it is not running |
| `dockion.showUsage` | `true` | Show memory and CPU use for running containers and the total for each project. dockion asks Docker for it every few seconds while the view is open |
| `dockion.showVolumes` | `true` | Show the Volumes list. It is read-only and only asks Docker when you open it |
| `dockion.showImages` | `true` | Show the Images list. It is read-only and only asks Docker when you open it |
| `dockion.terminalLocation` | `editor` | Open shells and terminal logs beside the details panel (`editor`) or in the bottom panel (`panel`) |

dockion also speaks Brazilian Portuguese when VS Code is set to that language (install the **Portuguese (Brazil)** language pack).

## Troubleshooting

**The view says Docker is not running.** Start Docker, or accept the prompt.

**`docker` is not found.** VS Code started from the Dock or the Start menu may not have your shell `PATH`. Set `dockion.dockerPath` to the full path, for example the result of `which docker`.

**A container is missing.** Containers without Compose labels appear under their own group. Use the search box to filter by name, image, project or service.

## Development

```
npm install
npm run build
```

Open the folder in VS Code and press F5 to launch an Extension Development Host.

```
npm run typecheck
npm test
npm run package
```

## Roadmap

- A warning when a published port is already used by another project

## Feedback

Found a bug or missing something? [Open an issue](https://github.com/rodrigueskaua/dockion/issues/new/choose). If dockion is useful to you, a [rating on the Marketplace](https://marketplace.visualstudio.com/items?itemName=rodrigueskaua.dockion&ssr=false#review-details) helps other people find it.

## Third-party notices

The brand icons come from [devicon](https://github.com/devicons/devicon) (MIT), [Simple Icons](https://simpleicons.org) (CC0) and [Dashboard Icons](https://github.com/homarr-labs/dashboard-icons) (Apache-2.0). The names and logos belong to their respective owners. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## License

[MIT](LICENSE)
