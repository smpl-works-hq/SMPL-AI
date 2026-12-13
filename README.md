<p align="center"><img src="smpl/mark.svg" width="104" alt="SMPL AI"></p>

# SMPL AI

A local-first desktop assistant from **SMPL Works**. Work with files, run a local model, connect tools via MCP, and schedule tasks for your own agents.

## Windows x64

[Download a published release](https://github.com/smpl-works-hq/SMPL-AI/releases) once available. The first release is ready only when a Windows archive and signed manifest appear together. The GitHub source archive is for developers.

Extract the portable distribution to a writable folder and start `SMPL AI.exe`. No system-wide installation is required. The executable has no Windows publisher certificate and Windows may display a warning. Use only verified builds. Choose a local model in Settings or connect an existing Ollama or LM Studio server. Model weights and account authorizations are separate.

Open **Settings → Software Updates** to check for releases. SMPL AI checks on launch and every six hours. Each update requires your confirmation. Settings, conversations and jobs live separately from the program in `%APPDATA%\SMPL AI`. Keep that directory private.

## Development

SMPL AI follows stable releases of [Hermes Agent](https://github.com/NousResearch/hermes-agent). This independent distribution retains the original project history and [MIT license](LICENSE). Internal package names and protocol identifiers stay compatible with upstream. SMPL Works is responsible for this distribution. Use your own OAuth client for Google integrations.

Report reproducible issues without secrets or private session logs in [SMPL AI Issues](https://github.com/smpl-works-hq/SMPL-AI/issues).
