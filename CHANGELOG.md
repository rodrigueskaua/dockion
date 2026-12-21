# Changelog

All notable changes to dockion are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

- Memory and CPU for each running container and for each project, with a CPU bar when the view is wide (setting `dockion.showUsage`)
- JSON log lines are colored and tinted by level, and a click opens them as formatted JSON
- More than 90 logos, including Jenkins, GitLab, Ollama, Mailpit, Nextcloud and Jellyfin
- Images without a logo get a letter badge instead of the generic whale

### Changed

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
