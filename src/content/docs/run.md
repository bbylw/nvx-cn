---
title: 运行
description: 启动、退出、网络、挂载、快照、沙箱与直接运行 OpenVMM。
group: use
order: 3
---

用 Cargo 构建 [`nvx`](/docs/build/#构建-nvx-cli)，然后从代码库根目录运行：

```bash
nvx/target/release/nvx run
```

`run` 启动一台微虚拟机并把客户机控制台接在终端上。Windows 上使用 `nvx\target\release\nvx.exe run`。

## 首次运行与产物

首次运行会从发布包下载宿主平台的 OpenVMM 与客户机产物：内核和 initramfs 安装到 `build/`，OpenVMM 安装到 `openvmm/target/release/`。因此客户机与 OpenVMM 都不需要本地编译。下载使用宿主的 `curl` 与 `tar`。

拉取新提交后，用下面的命令安装对应发布包：

```bash
nvx/target/release/nvx download
```

`run` 只在检出中完全没有产物时自动下载；如果检出里已经有部分本地构建，它会给出警告并让缺失的产物失败，避免覆盖本地文件。设置 `NVX_AUTO_DOWNLOAD=0` 可以关闭自动下载。私有发布源需要 `GH_TOKEN` 或 `GITHUB_TOKEN`。

## 选择用户态

默认是 Alpine：

```bash
nvx/target/release/nvx run --guest alpine
```

Ubuntu 用户态使用同一个 NVX 内核：

```bash
nvx/target/release/nvx run --guest ubuntu
```

它默认 512 MiB，启动后打印 `NVX-GUEST-BOOT-OK: ubuntu`。这是运行在 NVX 内核上的 Ubuntu 用户态，不是 Ubuntu 原生内核或 systemd 虚拟机。Azure Linux 3.0 用同样方式启动：

```bash
nvx/target/release/nvx run --guest azurelinux
```

Azure Linux 的 rootfs 解包到 RAM 文件系统，上限为客户机内存的一半，因此默认也是 512 MiB。失败时不会自动回退到 Alpine。

在客户机内干净退出：

```sh
/sbin/nvx-exit 0
```

## 资源与拓扑

```bash
nvx/target/release/nvx run \
  --memory-mib 256 \
  --processors 4
```

Alpine 默认 128 MiB，Ubuntu 与 Azure Linux 默认 512 MiB。处理器数量只能是 1、2、4 或 8；切换数量需要匹配的客户机内核。微虚拟机使用固定设备拓扑、共享中断状态页和共享状态边沿触发的 virtio 中断。

CPU 配置档默认是 `auto`。它选择宿主 CPU 的内置配置档；没有匹配项时，在 Intel 或 AMD 上回退到宿主派生的开发配置档并打印警告。可以用 `--cpu-profile host` 显式选择开发配置档，或传入内置配置档 ID。

## 网络

网络需要显式选择 `portable` 能力配置：

```bash
nvx/target/release/nvx run \
  --net 10.0.0.2/24 \
  --network-profile portable
```

省略 `--net` 或 `--network-profile portable` 中的任何一个，冷启动都会在 OpenVMM 启动前被拒绝。KVM、MSHV 与 WHP 使用同一个进程内数据平面。

默认出站允许、入站拒绝。可以用规则收窄出站：

```bash
nvx/target/release/nvx run \
  --net 10.0.0.2/24 --network-profile portable \
  --network-egress deny \
  --network-egress-allow 203.0.113.0/24:tcp:443 \
  --network-egress-allow 198.51.100.7:udp:53
```

`--network-ingress allow` 把客户机监听的 TCP/UDP 端口发布到宿主的私有网络；`--host-loopback allow` 允许客户机访问宿主回环，并需要前缀不长于 `/29`。代理模式要求 `--network-egress deny` 与 `--host-loopback deny`：

```bash
nvx/target/release/nvx run \
  --net 10.0.0.2/24 --network-profile portable \
  --network-egress deny --host-loopback deny \
  --network-proxy 10.0.0.1:8080
```

## 挂载宿主目录

`--mount` 把宿主目录或单个普通文件映射到客户机。目标必须是绝对、规范化路径，不能是 `/`，也不能覆盖 `/bin`、`/boot`、`/dev`、`/etc`、`/lib`、`/proc`、`/root`、`/run`、`/sbin`、`/sys`、`/usr`、`/var` 或 `/init`：

```bash
nvx/target/release/nvx run \
  --mount /work,/srv/work,rw \
  --mount /config/app.toml,/etc/nvx/app.toml,ro
```

`--mount-deny` 在可写或只读映射中隐藏路径，`--mount-allow` 再把其中一条路径暴露出来，`--mount-write` 把可写范围收窄到指定路径。`--mount-owner caller` 让文件操作使用客户机调用方的 UID/GID，而不是 OpenVMM 的身份；它需要 Linux 宿主。

挂载通过一个聚合的 virtio-fs 设备完成，客户机在目标路径绑定各个共享。内核命令行中的共享 token 必须落在 1024 字节预算内。

## 快照

命名快照保存在调用方指定的 store 中。捕获：

```bash
nvx/target/release/nvx snapshot capture baseline \
  --store-dir /private/snapshots \
  --hypervisor kvm
```

快照目录只包含 `key.bin`、`snapshot.json` 与 `openvmm/`，不可变，已存在的名字不会被替换。默认启动内存 256 MiB、1 个 vCPU、1024 MiB 镜像容量与 64 MiB scratch；可以用 `--memory-mib`、`--processors`、`--image-capacity-mib` 与 `--scratch-mib` 调整。`--net` 是让快照带有 NIC 的唯一方式。

从快照恢复一个受管沙箱：

```bash
nvx/target/release/nvx snapshot restore baseline \
  --store-dir /private/snapshots \
  --state-dir /private/sandboxes/restored \
  --layer distro,/images/distro.erofs,UUID \
  --upper ram \
  --hypervisor kvm
```

恢复会重建 VM、应用客户机修复、刷新熵并等待 Ready，然后运行工作负载。快照只能在捕获它的后端上恢复；运行时身份或契约版本不同会以 `unsupported` 拒绝，需要重新捕获。一次性的恢复可以直接用：

```bash
nvx/target/release/nvx run \
  --restore-snapshot baseline \
  --store-dir /private/snapshots \
  --state-dir /private/sandboxes/once \
  --layer distro,/images/distro.erofs,UUID \
  --upper ram
```

## 实验性单工作负载沙箱

`sandbox` 在 EROFS 或 GPT 镜像之上运行工作负载，使用私有 ext4 scratch 或 tmpfs 作为可写上层。默认的 `sandbox run` 不保留状态：

```bash
nvx/target/release/nvx sandbox run \
  --layer distro,/images/ubuntu-distro.erofs,UUID \
  --scratch /images/scratch.ext4 \
  --entrypoint /bin/sh \
  --arg=-c \
  --arg='echo hello'
```

受管生命周期把状态保存在 `--state-dir`：

```bash
nvx/target/release/nvx sandbox provision \
  --layer distro,/images/ubuntu-distro.erofs,UUID \
  --scratch /images/scratch.ext4 \
  --state-dir /private/sandboxes/app

nvx/target/release/nvx sandbox start --state-dir /private/sandboxes/app
nvx/target/release/nvx sandbox exec --state-dir /private/sandboxes/app -- /bin/sh -c 'id'
nvx/target/release/nvx sandbox stop --state-dir /private/sandboxes/app
nvx/target/release/nvx sandbox deprovision --state-dir /private/sandboxes/app
```

`--upper ram` 使用 tmpfs，VM 停止后写入丢失。工作负载默认以 `65534:65534` 运行，使用独立的进程组；需要时可以请求 PID、UTS、mount 命名空间隔离，或用 cgroup 限制内存与任务数。详细选项见[命令行](/docs/usage/)的 `sandbox` 一节。

## 直接运行 OpenVMM

发布包是自包含的。解压与宿主匹配的归档，在 `nvx-VERSION-PLATFORM` 目录中运行：

```bash
./bin/openvmm \
  --single-process \
  --machine microvm \
  --processors 1 \
  --hypervisor kvm \
  --memory 128M \
  --kernel guest/vmlinux \
  --initrd guest/initramfs.cpio.gz \
  --virtio-console console
```

Windows/WHP：

```powershell
.\bin\openvmm.exe `
  --single-process `
  --machine microvm `
  --processors 1 `
  --hypervisor whp `
  --memory 128M `
  --kernel guest\vmlinux `
  --initrd guest\initramfs.cpio.gz `
  --virtio-console console
```

Linux/MSHV 使用 `linux-mshv` 归档并把 `kvm` 换成 `mshv`。`--machine microvm` 运行时间 ABI v1，客户机时钟是 Hyper-V reference TSC page；缺少它会以状态 193 关机。内核 panic 触发 triple fault 时，OpenVMM 默认停机；加上 `--guest-crash-action exit:196` 可以让它直接以状态 196 退出。

## 升级

CLI 的沙箱与快照格式不保证向后兼容，也不做迁移。升级 `nvx` 或替换发布产物后，使用新的 state/store 重新 provision 与捕获；旧快照会因为运行时身份不同而拒绝恢复。CLI 会明确指出差异字段。
