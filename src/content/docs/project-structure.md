---
title: 项目结构
description: NVX 代码库的目录、构建产物、源码边界与各个子系统。
group: dev
order: 2
---

NVX 代码库把版本固定的 Linux、OpenVMM 与 Rust 客户机工具链，以及补丁、客户机源码、构建工具与基准放在一起。`openvmm/` 是 `microsoft/openvmm` 的 Git 子模块，跟踪 `feature/microvm/dev`。

## 目录布局

| 路径 | 作用 |
| --- | --- |
| `.github/workflows` | CI、夜间失败报告、测试变更标记、模块图、发布验证、对抗性活动与 Copilot 环境。 |
| `.github/actions` | 可复用的本地 CI action。 |
| `.github/skills` | NVX 工作流的 Copilot skills，包括 bug 复现与 issue 修复。 |
| `.github/agents` | Copilot 自定义代理：有边界的对抗策略师。 |
| `.github/specula` | 增量形式化验证适配器与运行器设置。 |
| `doc` | 用户与贡献者文档。 |
| `docker` | 可复现的客户机构建环境。 |
| `kernel` | 可复现配置与完整 Linux 补丁系列。 |
| `guest` | 通用与发行版专用客户机脚本。 |
| `ubuntu` | 固定 Ubuntu 补充二进制包锁。 |
| `azurelinux` | 校验和固定的 Azure Linux 补充 RPM 锁。 |
| `nvx` | `nvx` 包：机制库与 NVX 自己的程序。 |
| `openvmm` | `microsoft/openvmm` 子模块，跟踪 `feature/microvm/dev`。 |
| `data` | 跟踪的性能历史与生成的基准数据。 |
| `scripts/nvx_tools` | `nvx.py` 命令实现。 |
| `scripts/nvx.py` | 构建、运行、测试、基准与打包 CLI。 |
| `scripts/agentic_issue.py` | 手动 issue-to-PR 工作流的保护、资格、恢复与补丁范围检查。 |
| `scripts/setup` | 开发宿主与 GitHub Actions runner 的 bootstrap 脚本、工具版本清单与 Azure runner 置备包。 |
| `.cache/linux` | 生成并验证/打补丁的 Linux 树；被 Git 忽略。 |
| `build/sources` | 生成的 Linux、Alpine 与 Ubuntu 发布源码；被 Git 忽略。 |

## 目录树

```text
nvx/
|-- .github/
|   |-- ISSUE_TEMPLATE/
|   |-- actions/
|   |-- agents/
|   |-- skills/
|   |-- specula/
|   |-- workflows/
|   |-- actionlint.yaml
|   |-- copilot-instructions.md
|   `-- pull_request_template.md
|-- guest/
|   |-- common/
|   `-- ubuntu/
|-- ubuntu/
|   `-- packages.lock.json
|-- azurelinux/
|   `-- packages.lock.json
|-- data/
|-- build/                   生成，忽略
|-- dist/                    生成，忽略
|-- docker/
|   `-- Dockerfile
|-- doc/
|   |-- design/
|   |-- guests/
|   |-- modules/
|   |-- openvmm-upstream-roadmap/
|   |-- acceptance-case-matrix.md
|   |-- adversarial-testing.md
|   |-- benchmarks.md
|   |-- build.md
|   |-- ci.md
|   |-- contribute.md
|   |-- distribution.md
|   |-- guest-agent-guidelines.md
|   |-- library.md
|   |-- project-structure.md
|   |-- run.md
|   |-- setup.md
|   `-- usage.md
|-- kernel/
|   |-- config-microvm
|   |-- config-microvm.derived
|   `-- patches/
|-- nvx/
|   |-- src/
|   |   |-- host/
|   |   |-- guest/
|   |   |-- protocol/
|   |   |-- guest_restore/
|   |   |-- net/
|   |   |-- testing/
|   |   `-- bin/
|   |-- examples/
|   |-- tests/
|   |-- public-api/
|   |-- Cargo.toml
|   `-- Cargo.lock
|-- openvmm/                 子模块
|-- scripts/
|-- README.md
|-- SECURITY.md
|-- SOURCE-MANIFEST.json
|-- THIRD_PARTY_NOTICES.md
|-- VERSION
`-- rust-toolchain.toml
```

## 源码目录

### `.github/`

工作流覆盖主 CI、微虚拟机测试、平台基准、发布打包、夜间报告、覆盖率、变异测试、模块图、issue 链接与对抗性活动。`.github/actions` 中的复合 action 把质量检查、NVX 构建、CLI 验证与 OpenVMM 二进制构建拆成可复用步骤。Copilot 的代码库指令、skills 与自定义 agent 也在版本控制中。

### `guest/`、`ubuntu/` 与 `azurelinux/`

`guest/common` 是通用 `/init`、快照与探测脚本；`guest/ubuntu` 是 Ubuntu 交互式 shell 的启动策略。`ubuntu/packages.lock.json` 与 `azurelinux/packages.lock.json` 分别固定两个发行版的补充包闭包，构建器不会从在线软件源解析版本。

### `data/`

`data/` 保存各平台、CPU 厂商与 ABI 的滚动性能历史 CSV，以及 `*-host.json` 中的基准宿主信息。历史值不是文档中的示例数字；比较回归时使用同一系列。

### `docker/`

Dockerfile 定义可复现的客户机构建环境。Azure Linux 只在 Docker 中构建；Ubuntu 与 Alpine 也支持 Linux 原生构建，但 Azure Linux 不支持。

### `kernel/`

`kernel/config-microvm` 是受支持的微虚拟机内核配置，`kernel/config-microvm.derived` 记录 Kconfig 派生出的符号，`kernel/patches` 是完整的 Linux 补丁系列。`scripts/nvx.py kernel-config` 与 `check-kernel-config` 维护一致性。

### `nvx/`

`nvx/` 是代码库唯一的 Cargo 包。它的库是发布到 crates.io 的 crate；二进制包括 `nvx` CLI、`nvx-fake-openvmm` 与十个客户机程序。包不加入根 workspace，因为它会与嵌套的 `openvmm/` workspace 相互影响，所以有自己的锁文件。

`src/host/` 是宿主侧机制：运行时、VM 目录、配置、快照、恢复、网络与文件系统下沉、进程与报告。`src/guest/` 是客户机侧机制与程序。`src/protocol/` 是宿主与客户机共享的 payload 与启动 token。`src/guest_restore/` 是客户机恢复记录。`src/net/` 与 `src/uuid.rs` 是无宿主依赖的基础类型。`src/testing/` 是 fake OpenVMM。

### `openvmm/`

OpenVMM 子模块承载机器配置、设备、hypervisor 后端与 NVX 微虚拟机补丁。NVX 固定一个修订；升级通过 [pin promotion](/docs/contribute/#openvmm-pin-提升) 完成，不在普通改动中随意移动 gitlink。

### `scripts/`

`scripts/nvx.py` 是规范 CLI；`scripts/nvx_tools/` 保存各命令实现。`scripts/setup/` 提供 Linux、Windows 与 GitHub Actions runner 的 bootstrap；`scripts/nvx_adversarial_executor.py` 是无数凭据对抗执行器的协议入口。

## 根文件

| 文件 | 作用 |
| --- | --- |
| `README.md` | 项目介绍、快速开始与文档索引。 |
| `SECURITY.md` | 漏洞报告方式；不要在公开 issue 中报告安全问题。 |
| `SOURCE-MANIFEST.json` | 发布源码与固定输入清单。 |
| `THIRD_PARTY_NOTICES.md` | 第三方 crate、运行时与许可证。 |
| `VERSION` | 当前版本。 |
| `rust-toolchain.toml` | 固定 Rust 发布版。 |
| `pyproject.toml` | Python 工具与 lint 配置。 |
| `requirements-dev.txt` | 开发 Python 依赖。 |

## 生成目录

`build/`、`dist/`、`.cache/`、`nvx/target/` 与 `openvmm/target/` 都是生成目录，不进入版本控制。`build/` 保存内核、initramfs、来源信息与打包输入；`dist/` 保存暂存的发布目录与归档；`nvx/target/` 保存 Cargo 构建；`openvmm/target/` 保存 OpenVMM 构建。
