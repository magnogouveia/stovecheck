# Changelog

## [0.3.0] - 2026-12-17

### Added

- Linux and WSL support, not fully tested yet.

### Changed

- The panel, the band and the list that `/stovecheck` prints show an icon in place of the kind of service, such as 🐍 for Python. A kind without an icon still shows its name.

## [0.2.0] - 2026-12-17

### Added

- Two options in `/config`: `start` chooses whether a session starts in the last mode used, open or closed, and `position` chooses the side panel or the bottom band. The defaults keep the behaviour of earlier versions.

### Changed

- `/stovecheck` without a mode opens at the configured `position`. The default is still the side panel.

## [0.1.2] - 2026-12-17

### Added

- The bottom band shows the name of the mod and a separator line, like the prompt's.
- README in Brazilian Portuguese and Spanish.
- Changelog, contributing guide and bug report template.

### Changed

- The mod no longer scans processes in sessions without a person at the prompt, such as `claude -p`.

### Fixed

- The list that `/stovecheck` prints is marked as display only, so that it stays out of the requests to the model.
- After `▶`, the mod claims only the services that the same command had started, and no longer any service of the same kind and port as a stopped one.
- The READMEs and the privacy policy now match the code in the points where they were wrong or incomplete.

## [0.1.1] - 2026-12-17

### Added

- Privacy policy and security policy.
- Examples, troubleshooting and support sections in the README.

## [0.1.0] - 2026-12-17

### Added

- First public version: side panel, bottom band, services of the session, followed services, nicknames, stop and start, Docker containers, and an interface in English, Brazilian Portuguese and Spanish.
