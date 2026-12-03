# EduTrack

School management project developed with students of Colegio Nacional Bartolomé
Mitre, including the public portal, Lumi assistant, private document-review
application, and earlier implementations.

## Project files

| Directory | Contents |
| --- | --- |
| [`Edutrack/`](Edutrack/README.md) | Current portal, Lumi, Python backend, tests, assets, and deployment configuration. |
| [`edutrack/`](edutrack/README.md) | Earlier authenticated local pilot, frontend, backend, migrations, Docker configuration, scripts, and tests. |
| [`docs/`](docs/architecture.md) | Architecture, requirements, security documentation, and existing verification evidence. |
| `static/Edutrack/`, `static/Edutrack1/` | Preserved earlier static versions. |
| `public/Edutrack/`, `public/Edutrack1/` | Their tracked published copies. |

Directory capitalization is preserved from the source. `Edutrack/` and
`edutrack/` are different directories; use a case-sensitive filesystem when
checking out the complete repository.

## Source

This repository copies all 295 EduTrack-related tracked files from
[`nikcyberintel/ryuusei`](https://gitlab.com/nikcyberintel/ryuusei), at GitLab commit
`d051877273b4dbc29f091cb9974fc0e5f4ffa796` (3 December 2026).
Original source files, bundled assets, tests, and documentation are preserved
byte for byte. This is a project-file snapshot, not a mirror of the parent
repository's Git history or its unrelated portfolio projects.

The copied GitLab CI and historical integration documents describe the original
Hugo monorepository. They do not configure GitHub Actions or change the existing
GitLab Pages and Render deployments. Follow the component READMEs for local use.
Hosted database contents, private uploads, and service credentials are external
to the source repository and are not part of this source-code copy.

## Authors and contributors

See [AUTHORS.md](AUTHORS.md) for software development and architecture credits
and the student team's conceptual and creative contributions.

## License

EduTrack's original software is licensed under the
[Apache License, Version 2.0](LICENSE). See [NOTICE](NOTICE) for attribution.
Bundled third-party components retain their existing licenses and notices.
