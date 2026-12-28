# Changelog

All notable changes to dockion are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

## [0.5.0] - 2026-12-28

### Added

- Logs of a whole project, for all services or the ones you pick
- Attach Visual Studio Code to a running container
- Stop all running containers at once
- Loading placeholders while the first list loads

### Fixed

- Starting a project now keeps its env files, and warns when its folder or a Compose file is missing
- A Docker engine that fails to start says why right away
- The play button of a project responds on the first click

## [0.4.0] - 2026-12-21

### Added

- Notification when a container exits with an error, runs out of memory or becomes unhealthy. It shows the exit code and the last log lines, and stopping a container yourself never notifies. Turn it off with `dockion.notifyOnProblems`
- Warning before starting a project when a port it publishes is already used by a running container of another project. Turn it off with `dockion.warnPortConflicts`

### Fixed

- Starting a project now passes the same compose files and project directory it was created with, so projects started with several `-f` files come up with the right configuration
- A compose label with commas, such as several config files, was cut at the first comma
- The list no longer reloads on every healthcheck run. Only events that change the list trigger a reload, and a reload also runs every minute as a safety net
- When the events stream drops, dockion now resumes from the last event it saw instead of missing what happened in between

- CPU could show more than 100% for a project. It was counted per core, so three busy containers read 300%. It is now the share of all your cores and stops at 100%
- The Portuguese store name had lost the word dockion and showed as " - Containers Docker e Compose"

### Changed

- The project icon is now a pile of isometric boxes instead of a folder. It grows with the project, from one box to three, and the boxes light up in your theme's link color according to how many of the project's containers are running. They move apart a little when the project is open. While a project starts or stops, the boxes light up one after the other instead of showing a spinner
- The Volumes and Images counts show up from the start, without opening each tab first
- Volumes and Images are now one segmented control with a quieter list, and the volume rows lost the grey circle behind the icon
- The extension homepage is now the project page, https://rodrigueskaua.github.io/dockion/
- More search tags on the Marketplace and Open VSX: container, docker-compose, docker logs, sidebar, tools and multi-root ready

### Security

- `dockion.dockerPath` can only be set in your user settings. A project can no longer choose which program dockion runs through its `.vscode/settings.json`
- dockion declares that it works in a workspace you have not trusted, since it no longer reads anything from the project
- Only `http` and `https` addresses are opened from a port chip

## [0.3.0] - 2026-12-21

### Added

- Brazilian Portuguese: the whole interface, the commands and the settings follow the VS Code display language. The README is also available in Portuguese
- Memory and CPU for each running container and for each project, with a CPU bar when the view is wide (setting `dockion.showUsage`)
- JSON log lines are colored and tinted by level, and a click opens them as formatted JSON
- More than 90 logos, including Jenkins, GitLab, Ollama, Mailpit, Nextcloud and Jellyfin
- Images without a logo get a letter badge instead of the generic whale
- Read-only **Volumes** and **Images** lists under the containers, with the containers that use each one. Click a name to copy it. Settings `dockion.showVolumes` and `dockion.showImages` hide them
- A search icon and a clear button in the search boxes, and a button next to the search that opens the dockion settings
- Icons on the **Info** and **Logs** tabs, and a hover state so they look clickable

### Changed

- The log toolbar is made of icons: wrap, timestamps and follow sit inside the filter box, and copy, save, clear and terminal sit on the right
- The details panel uses thin dividers instead of filled cards, and **Stop** is no longer the highlighted button
- The open-in-browser button shows a link icon instead of a globe
- A stopped container has a neutral grey dot instead of a red one
- **Running** and **Stopped** headings have a status dot and a count badge
- Hover, pressed and selected rows have their own, softer shades
- In a narrow sidebar the rows drop details step by step instead of overlapping
- Images are matched by their repository name, so `ubuntu` no longer shows the Node.js logo and `node-exporter` shows Prometheus
- Logos are centered and sized by how solid they are, and sit a little larger inside the circle
- Logos with weak contrast get a light or dark plate that follows the theme

## [0.2.1] - 2026-12-21

### Changed

- New store name, description and keywords, so dockion shows up when searching for Docker containers and Compose
- The store icon is the mark alone, without the white tile
- The README opens with a short demo and an install command
- Questions and answers on the Marketplace now go to the GitHub issues

## [0.2.0] - 2026-12-21

First public release.

### Added

- Sidebar view with containers grouped by Compose project, **Running** and **Stopped** sections and a search box
- Brand icon for each image and a green or red status dot
- Published ports as chips that open in the browser
- Start, stop and restart for a container, and Compose up, stop and restart for a project, with a loading state while the action runs
- Details panel with an **Info** tab (image, address, health, ports, mounts, environment variables, Compose labels) and a **Logs** tab with filter, wrap, timestamps and follow
- Logs and an interactive shell in the integrated terminal, with the `dockion.terminalLocation` setting
- Copy the URL or the container id, inspect, open the Compose file and open the project folder from the more menu
- Offer to start Docker when it is not running (OrbStack, Docker Desktop, Colima and systemd)
- Live updates from `docker events`
- Settings `dockion.dockerPath` and `dockion.promptToStartDocker`
- Light and dark themes, and reduced motion support
