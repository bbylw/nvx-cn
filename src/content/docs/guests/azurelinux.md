---
title: Azure Linux 用户态
description: NVX 如何在自己的 Linux 内核上运行 Azure Linux 3.0 用户态，以及 initramfs 的构造与验证。
group: guest
order: 2
---

NVX 在自己的 Linux 内核上运行 Azure Linux 3.0 用户态。它构建一个产物 `initramfs-azurelinux.cpio.gz`，由 `nvx run --guest azurelinux` 启动交互式 shell 或工作负载。该产物不启动 Azure Linux 内核、固件或 systemd，也不改变[机器与设备 ABI](/docs/design/)。

## 角色

Azure Linux initramfs 是工作负载客户机，不是沙箱控制环境。Alpine 仍是 `run` 的默认用户态，也是 `sandbox` 唯一的控制环境：

- 微虚拟机测试对 Azure Linux 拒绝沙箱控制场景；
- `build-distro-layer` 只接受 Ubuntu，因此没有 Azure Linux 沙箱层。

恢复从捕获的 RAM 与机器契约取得客户机，所以 `run` 拒绝把 `--guest azurelinux` 与 `--restore-snapshot` 一起使用。

## 内核策略

initramfs 启动与 Alpine、Ubuntu 相同的 `build/vmlinux`。内核提供与省略的功能见 [Ubuntu 用户态的内核策略](/docs/guests/ubuntu/#内核策略)。Azure Linux 支持是 NVX 内核策略下的 Azure Linux 用户态，不是对所有 Azure Linux 工作负载的兼容承诺。

## Root 文件系统构建器

initramfs 只在 Docker 中构建：`build-initramfs --guest azurelinux` 与选中 Azure Linux 的 `build-guest` 都走 Docker，`build-guest --native` 拒绝 Azure Linux。

`docker/Dockerfile` 从固定的输入构建：

- **基础镜像**：MCR 上的 Azure Linux 3.0 `base/core` 容器镜像，按 digest 固定。`SOURCE-MANIFEST.json` 重复发行版、镜像与包锁摘要，`scripts/nvx.py verify` 会在不一致时失败。
- **补充包**：来自 `azurelinux/packages.lock.json`，加入 `busybox` 与 `util-linux`（`setpriv` 的来源）及其依赖。每个条目记录 RPM 名称、版本、release、架构、URL 与 SHA-256。锁必须与构建使用同一发行版、架构与基础镜像，每个 URL 必须指向 `packages.microsoft.com` 上的 Azure Linux 3.0 base 软件源。

构建会：

1. 下载每个锁定的 RPM 并校验 SHA-256；
2. 在固定基础镜像中导入 Microsoft RPM 签名密钥，校验每个 RPM 签名，安装 RPM，并要求 `ldd`、`setpriv` 与 BusyBox 存在；
3. 记录 RPM 清单供包清单使用；
4. 安装通用 NVX `/init`、它需要的客户机脚本，以及与 Alpine、Ubuntu 相同的十个静态 Rust 程序；
5. 建立共享脚本需要的 BusyBox applet 链接，包括 `/bin/sh`；其他命令解析到 Azure Linux 包；
6. 给 UID 65534 的 `nobody` 账户 `/nonexistent` 作为 home，而不是 `/dev/null`，因为工作负载身份需要存在的 home 目录；
7. 移除 RPM 与包管理器数据库、缓存，它们会记录安装时状态。

归档以 root 所有权、Unix epoch 时间戳、排序文件顺序与无压缩时间戳打包，因此相同输入应生成相同字节。与 Ubuntu 不同，目前没有自动重建两次并比较摘要的检查。

## Azure Linux initramfs

机器层的启动方式与其他用户态相同：OpenVMM 通过 Linux direct MP-table loader 加载内核与 initramfs，通用 `/init` 以 PID 1 运行。它执行相同的启动步骤，包括时间 ABI 的启动步骤，然后运行 `nvx_exec` 工作负载、启动受管代理、运行一次性工作负载，或打开 shell。

受管代理直接在 initramfs root 中运行工作负载，不进入单独的层。在 shell 路径上，`/init` 从 `/etc/os-release` 读取客户机身份；未知身份会停止，成功后打印 `NVX-GUEST-BOOT-OK: azurelinux` 并启动 BusyBox shell。

默认内存 512 MiB，与 Ubuntu 相同，因为内核把 initramfs 解包到上限为内存一半的 RAM 文件系统。

## 来源与发布

包清单 `initramfs-azurelinux.cpio.gz.packages.json` 记录发行版、架构、基础镜像、输入摘要与产物 SHA-256。每个包条目记录 RPM 版本、release、架构、许可证与源 RPM。清单还记录 `nvx` 包客户机输入的摘要与十个已安装客户机程序的摘要。

输入摘要是对发行版、架构、基础镜像与定义构建的检出文件做域分离 SHA-256，包括 Dockerfile、包锁、构建模块、客户机脚本与 `nvx` 包的客户机输入（其中有 `rust-toolchain.toml`）。发布暂存会拒绝与产物、基础镜像或当前输入不匹配的清单。

只有 binary-only 包携带这两个 Azure Linux 文件；发布的平台包是 binary-only，`nvx download` 会安装它们。`collect-sources` 不收集 Azure Linux 对应源码，所以 `package --include-source` 会省略该客户机。

## 验证

CI 在输入变化时用 Docker 重建 initramfs。微虚拟机测试在每个后端运行 Azure Linux 的启动、身份、控制台退出、网络、网络快照、工作负载身份与受管生命周期场景，使用一个处理器。Azure Linux 不参与性能门禁。
