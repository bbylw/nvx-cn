---
title: 构建
description: 构建 nvx CLI、客户机产物与 OpenVMM，并理解生成文件的来源。
group: use
order: 2
---

NVX 的构建分两层：`nvx` CLI 由 Cargo 直接构建；客户机产物与 OpenVMM 由 `scripts/nvx.py` 驱动，可走 Docker 或原生路径。

## 构建 nvx CLI

从代码库根目录执行：

```bash
cargo build --release --locked --features cli \
  --manifest-path nvx/Cargo.toml --target-dir nvx/target
```

产物在 `nvx/target/release/nvx`，Windows 上为 `nvx.exe`。`--target-dir` 确保即使设置了 `CARGO_TARGET_DIR`，可执行文件仍留在这个位置。

修改 `nvx/` 后重新执行这条命令。发布包已经带有 `bin/nvx`，解压后可以直接运行，不需要 Rust。

## 构建客户机与 OpenVMM

默认的可移植工作流下载固定版本的 Linux 归档，校验 SHA-256，应用 `kernel/patches` 中的补丁，然后在 Docker 中构建 Linux 与选定的客户机产物。Alpine 是默认用户态。OpenVMM 在宿主上构建：

```bash
python3 scripts/nvx.py build-guest
python3 scripts/nvx.py build-openvmm
```

构建全部客户机产物，包括 Ubuntu EROFS 发行版层：

```bash
python3 scripts/nvx.py build-guest --guest all
```

在 Windows 上，`build-guest` 与 `build` 接受 `--wsl DISTRO`，用 WSL 2 中的 Docker Engine 执行同一组构建目标；OpenVMM 仍在 Windows 上构建：

```powershell
python scripts\nvx.py build-guest --wsl Ubuntu-24.04 --guest all
python scripts\nvx.py build --backend whp --wsl Ubuntu-24.04 --guest all
```

### 原生构建

Linux 宿主可以用 `--native` 绕过 Docker，构建内核以及 Alpine 或 Ubuntu initramfs。它需要[环境准备](/docs/setup/)中列出的宿主软件包。Azure Linux 只在 Docker 中构建，因此原生路径拒绝 `--guest azurelinux` 与 `--guest all`：

```bash
python3 scripts/nvx.py build-guest --native
python3 scripts/nvx.py build-guest --native --guest ubuntu
```

原生构建不会生成 Ubuntu EROFS 发行版层；需要时单独运行：

```bash
python3 scripts/nvx.py build-distro-layer \
  --guest ubuntu \
  --output build/ubuntu-distro.erofs
```

`--replace` 只在明确要覆盖已有输出时使用。

## 构建产物

默认构建生成：

```text
build/vmlinux
build/vmlinux.config
build/vmlinux.provenance.json
build/initramfs.cpio.gz
build/initramfs.cpio.gz.packages.json
build/initramfs.provenance.json
build/openvmm.provenance.json
openvmm/target/release/openvmm[.exe]
```

Ubuntu 还会生成：

```text
build/initramfs-ubuntu.cpio.gz
build/initramfs-ubuntu.cpio.gz.packages.json
build/ubuntu-distro.erofs
build/ubuntu-distro.erofs.manifest.json
build/ubuntu-smoke-scratch.ext4
```

Azure Linux 生成 `build/initramfs-azurelinux.cpio.gz` 及其包清单。

## 客户机二进制

十个 Rust 客户机程序由同一套固定工具链、`x86_64-unknown-linux-musl` 目标与 `guest` profile 构建。它们使用 `--locked`、全新的目标目录、关闭增量编译，并移除链接器构建 ID。一次 Cargo 调用构建全部十个程序，每个结果都必须通过静态 ELF 检查：

```bash
python3 scripts/nvx.py build-guest-binaries --output build/guest-binaries
```

输出的 `manifest.json` 记录工具链、目标、profile、每个二进制的 SHA-256，以及 `nvx` 包客户机输入的总摘要。Alpine、Ubuntu 与 Azure Linux 镜像都把十个程序安装在 `/sbin/nvx-*`。

## 来源与可复现性

内核来源信息绑定固定的归档、补丁集、输入配置、生成的配置与输出哈希；initramfs 与包清单绑定固定的 Alpine、Ubuntu 或 Azure Linux 输入、Rust 客户机输入和源文件；OpenVMM 绑定干净的 gitlink 修订与可执行文件哈希。打包会拒绝缺失、脏、过期或不匹配的来源信息。

客户机镜像使用固定时间戳、稳定文件顺序和固定所有权；同一组输入应生成相同的字节。可以运行：

```bash
python3 scripts/nvx.py verify-guest-determinism
```

## 内核配置

`kernel/config-microvm` 只启用 NVX 机器配置档需要的功能。配置检查与变更流程由 `scripts/nvx.py kernel-config` 与 `check-kernel-config` 维护；详细清单与理由见 [Kernel configuration](https://github.com/microsoft/nvx/blob/dev/doc/build.md#kernel-configuration)。

## 发布包

发布包由 CI 的打包作业生成，包含平台的 OpenVMM、`nvx` 与同一组客户机产物。`nvx download` 把发布包安装到检出的 `build/` 与 `openvmm/target/release/`，不会替换检出中的 `nvx`。来源信息与校验和随包发布；分发细节见[打包与交付](/docs/distribution/)。
