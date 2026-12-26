---
title: 环境准备
description: 在 Linux/KVM、Linux/MSHV 或 Windows/WHP 上准备 NVX 的构建与运行环境。
group: use
order: 1
---

NVX 在 Linux 上支持 KVM 与 MSHV，在 Windows 上支持 Windows Hypervisor Platform（WHP）。先满足共享前置条件，再按宿主提供的后端继续。

## 前置条件

三个平台都需要 Git。运行 NVX 的 [CLI](/docs/usage/) 需要 Rust；用 [rustup](https://rustup.rs/) 安装 Rust 时会一并安装 Cargo。构建、测试、基准测试或打包还需要 Python 3.10 或更新版本。

`nvx download` 与首次运行的自动下载使用宿主的 `curl` 和 `tar`。Windows 10 及以上已经包含这两个程序。

## 初始化

从源码构建测试需要 OpenVMM 子模块。快速开始中的预构建包不需要它，因此可以省略 `--recurse-submodules`：

```bash
git clone --recurse-submodules https://github.com/microsoft/nvx.git nvx
cd nvx
python3 scripts/nvx.py verify
```

如果已经克隆但没有子模块，在检出目录中执行：

```bash
python3 scripts/nvx.py init
python3 scripts/nvx.py verify
```

Windows PowerShell 使用 `python` 启动 Python 3：

```powershell
git clone --recurse-submodules https://github.com/microsoft/nvx.git nvx
Set-Location nvx
python scripts\nvx.py verify
```

## Linux / KVM

在宿主固件中启用 Intel VT-x 或 AMD-V。Linux 通常会在启动时加载匹配的 KVM 模块并暴露 `/dev/kvm`。手动配置时，把当前用户加入 `kvm` 组：

```bash
sudo usermod -aG kvm "$USER"
```

更改组后注销并重新登录，再检查读写权限：

```bash
test -r /dev/kvm && test -w /dev/kvm
```

自动配置脚本会安装构建工具并设置设备组访问权限：

```bash
sh scripts/setup/setup-linux.sh --backend kvm
```

## Linux / MSHV

宿主必须是 Microsoft Hypervisor 根分区，并运行暴露 `/dev/mshv` 的 MSHV 内核。如果根驱动是模块，先加载：

```bash
sudo modprobe mshv_root
```

手动授予当前用户访问权限并验证：

```bash
sudo setfacl -m "u:$(id -un):rw" /dev/mshv
test -r /dev/mshv && test -w /dev/mshv
```

基于 RPM 的 MSHV 宿主还需要构建固定版本的 `cargo-nextest` 所需的原生工具：

```bash
sudo tdnf install -y \
  gcc glibc-devel kernel-headers binutils make \
  pkgconf pkgconf-pkg-config openssl-devel libarchive
cargo install --locked cargo-nextest --version \
  "$(sed -n 's/^cargo_nextest\.version=//p' scripts/setup/tool-versions.conf)"
```

### 原生构建依赖

在 Debian 或 Ubuntu 上手动构建 Linux 客户机时，安装：

```bash
sudo apt-get update
sudo apt-get install -y \
  bc binutils bison build-essential ca-certificates cpio curl e2fsprogs \
  erofs-utils flex gzip libelf-dev libssl-dev python3 rsync tar xz-utils zstd
```

原生客户机构建使用 `rust-toolchain.toml` 固定的 Rust 版本与 musl 标准库目标：

```bash
toolchain=$(sed -n 's/^channel = "\([^"]*\)".*/\1/p' rust-toolchain.toml)
rustup toolchain install "$toolchain" --profile minimal
rustup target add --toolchain "$toolchain" x86_64-unknown-linux-musl
```

## Windows / WHP

Windows 需要 Rust、Visual Studio 2022 C++ 生成工具与 Windows SDK。只有构建客户机时才需要 Linux 容器引擎，可以使用 WSL 2 中的 Docker Engine、面向 Linux 容器的 Windows Docker CLI，或 Linux 宿主生成的客户机产物包。

以管理员身份启用 Windows Hypervisor Platform，然后重启：

```powershell
Enable-WindowsOptionalFeature -Online -FeatureName HypervisorPlatform -All
```

自动配置脚本会安装缺失工具、启用 WHP，并在本机构建 OpenVMM：

```powershell
.\scripts\setup\setup-windows-whp.ps1
```

只检查工具、不修改宿主时：

```powershell
.\scripts\setup\setup-windows-whp.ps1 -CheckOnly -SkipBuild
```

用 WSL 2 构建客户机时，选择带自身 Docker Engine 与 Buildx 的 x86-64 发行版，然后在 Windows 检出目录运行：

```powershell
wsl.exe -d Ubuntu-24.04 --exec /usr/bin/docker info
python scripts\nvx.py build-guest --wsl Ubuntu-24.04 --guest all
```

WSL 必须能访问 Windows 检出目录；构建直接使用该工作树作为上下文，并把产物写入 `build\`。

## 下一步

[构建 NVX](/docs/build/)、[运行微虚拟机](/docs/run/)，或配置[远程代理宿主](https://github.com/microsoft/nvx/blob/dev/doc/setup-remote.md)。提交改动前，安装[本地质量检查](/docs/contribute/#本地质量检查)所需工具。
