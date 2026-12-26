# NVX：超轻量微虚拟机沙箱

NVX 是一个超轻量微虚拟机沙箱，用硬件强制隔离运行不受信任的工作负载。它构建在 OpenVMM 之上，客户机运行 Linux。

NVX 由 [MSR Systems Research Group][msr-systems] 与 [Azure Research - Systems][azure-systems] 联合开发，基于 [Nanvix](https://github.com/nanvix) 系统的研究成果。

[msr-systems]: https://www.microsoft.com/en-us/research/group/systems-research-group-redmond/
[azure-systems]: https://www.microsoft.com/en-us/research/group/azure-research-systems/

本项目包含 Linux、OpenVMM 与 Rust 客户机工具链的版本固定，以及使用 NVX 所需的补丁、客户机源码、构建工具与基准。Alpine、Ubuntu 与 Azure Linux 在统一的 `/sbin/nvx-*` 路径提供来自 [`nvx`](https://nvx.ndjp.net/docs/nvx/) 的十个静态客户机二进制。

## 快速开始

需要 Git 与 Rust；用 [rustup](https://rustup.rs/) 安装 Rust，它会同时安装 Cargo。下面的命令克隆 NVX，构建 [`nvx`](https://nvx.ndjp.net/docs/usage/)（NVX 命令行界面），然后运行一台微虚拟机。首次运行会下载宿主平台的预构建 NVX 包：优先使用 CI 从克隆修订构建的发布，否则使用最近的第一父提交祖先发布，因此客户机与 OpenVMM 无需本地构建。下载使用宿主的 `curl` 与 `tar`，Windows 10 及以上已包含它们。拉取较新提交后，`nvx download` 会安装对应发布；`run` 只在完全没有产物的检出中下载。

成功启动会打印 `NVX-GUEST-BOOT-OK: alpine` 并打开 root shell。包中也包含 Ubuntu 与 Azure Linux 用户态：在 `nvx run` 后加 `--guest ubuntu` 或 `--guest azurelinux`，即可用同一个 NVX 内核启动。在客户机内用 `/sbin/nvx-exit 0` 干净退出。详细前提与运行时选项见[环境准备](https://nvx.ndjp.net/docs/setup/)与[运行](https://nvx.ndjp.net/docs/run/)。不想安装 Rust 时，可解压[开发发布](https://github.com/microsoft/nvx/releases)的包并运行其中的 `bin/nvx`。若要从源码构建 NVX，先[初始化](https://nvx.ndjp.net/docs/setup/)下面的克隆所省略的 `openvmm` 子模块。

> ℹ️ 若要在自己的程序中通过 `nvx` 库运行微虚拟机，见[库指南](https://nvx.ndjp.net/docs/library/)；若直接集成 OpenVMM 而不使用 `nvx`，见[直接运行 OpenVMM](https://nvx.ndjp.net/docs/run/)。

### Linux / KVM

需要 [KVM 配置为对 `/dev/kvm` 有读写权限](https://nvx.ndjp.net/docs/setup/)。

```bash
git clone https://github.com/microsoft/nvx.git && cd nvx
cargo build --release --locked --features cli \
  --manifest-path nvx/Cargo.toml --target-dir nvx/target
nvx/target/release/nvx run
```

### Linux / MSHV

需要 [MSHV 配置为对 `/dev/mshv` 有读写权限](https://nvx.ndjp.net/docs/setup/)。

```bash
git clone https://github.com/microsoft/nvx.git && cd nvx
cargo build --release --locked --features cli \
  --manifest-path nvx/Cargo.toml --target-dir nvx/target
nvx/target/release/nvx run --hypervisor mshv
```

### Windows / WHP

需要[启用 Windows Hypervisor Platform](https://nvx.ndjp.net/docs/setup/)。

```powershell
git clone https://github.com/microsoft/nvx.git; Set-Location nvx
cargo build --release --locked --features cli `
    --manifest-path nvx/Cargo.toml --target-dir nvx/target
nvx\target\release\nvx.exe run
```

## 文档

### 使用

- [环境准备](https://nvx.ndjp.net/docs/setup/) - 设置开发环境的说明。
- [构建](https://nvx.ndjp.net/docs/build/) - 构建 NVX 的说明。
- [运行](https://nvx.ndjp.net/docs/run/) - 运行 NVX 的说明。
- [基准测试](https://nvx.ndjp.net/docs/benchmarks/) - 对 NVX 做基准测试的说明。
- [命令行参考](https://nvx.ndjp.net/docs/usage/) - 完整的 `nvx` 与 `scripts/nvx.py` 命令和选项参考。
- [NVX Rust crate](https://nvx.ndjp.net/docs/nvx/) - `nvx` crate：程序用来运行 NVX 微虚拟机的机制与值类型库，以及 NVX 自己的私有程序。
- [库指南](https://nvx.ndjp.net/docs/library/) - 通过 `nvx` 库完成冷启动、恢复与重新附着，以及调用方拥有什么。
- [客户机代理规范](https://nvx.ndjp.net/docs/guest-agent/) - NVX 客户机中的 init agent 拥有什么：它的空间、它的执行，以及它在捕获与恢复中的职责。

### 开发

- [架构设计](https://nvx.ndjp.net/docs/design/) - NVX 微虚拟机及其单工作负载客户机运行时的架构。
- [Ubuntu 用户态](https://nvx.ndjp.net/docs/guests/ubuntu/) - NVX 如何在自己的内核上运行 Ubuntu 用户态。
- [Azure Linux 用户态](https://nvx.ndjp.net/docs/guests/azurelinux/) - NVX 如何在自己的内核上运行 Azure Linux 用户态。
- [项目结构](https://nvx.ndjp.net/docs/project-structure/) - NVX 代码库布局总览。
- [模块图](https://nvx.ndjp.net/docs/modules/) - `nvx` crate 的模块及其依赖关系图。
- [持续集成](https://nvx.ndjp.net/docs/ci/) - 运行与维护 NVX CI 的说明。
- [用例矩阵](https://nvx.ndjp.net/docs/case-matrix/) - NVX 删除 runtime adapter 之前，adapter、CI 与文档的每个测试，以及每个微虚拟机场景的去向。
- [Copilot 驱动的对抗性测试](https://nvx.ndjp.net/docs/adversarial-testing/) - 有界自适应压力与容纳活动。
- [打包与交付](https://nvx.ndjp.net/docs/distribution/) - 打包与分发 NVX 的说明。
- [参与贡献](https://nvx.ndjp.net/docs/contribute/) - 向 NVX 贡献的规范。
- [OpenVMM 合并路线图](https://nvx.ndjp.net/docs/openvmm-roadmap/) - 把 OpenVMM fork 的 microVM 提交合入 OpenVMM 主线的计划。

## 许可证

NVX 以 MIT License 发布。第三方组件及其许可证见 `THIRD_PARTY_NOTICES.md`。
