---
title: Ubuntu 用户态
description: NVX 如何在自己的 Linux 内核上运行 Ubuntu 用户态，以及 initramfs 与 EROFS 发行版层的构造方式。
group: guest
order: 1
---

NVX 在自己的 Linux 内核上运行 Ubuntu 用户态。它从同一个固定的 Ubuntu Base root 文件系统构建两个产物：

- `initramfs-ubuntu.cpio.gz`：供 `nvx run --guest ubuntu` 启动交互式 Ubuntu shell。
- `ubuntu-distro.erofs`：供 `nvx sandbox` 作为非 root 工作负载的只读 `distro` 层。

两个产物都不启动 Ubuntu 内核、固件或 systemd，也不改变[机器与设备 ABI](/docs/design/)。

## 角色

| 产物 | 使用方 | 启动监督者 |
| --- | --- | --- |
| `initramfs-ubuntu.cpio.gz` | `nvx run --guest ubuntu` | Ubuntu initramfs 内的通用 NVX `/init` |
| `ubuntu-distro.erofs` | `nvx sandbox --layer distro,...` | Alpine initramfs 的通用 `/init` 启动的 `nvx-init` |

Alpine 仍是 `run` 的默认用户态，也是 `sandbox` 唯一的控制环境。沙箱启动器始终引导 Alpine initramfs；把受信代理留在 Alpine，可以让它不受 Ubuntu 发布周期影响，也保持沙箱快照契约不变。

NVX 从 Ubuntu Base 开始，而不是 Ubuntu cloud image。cloud image 是带自己的内核、bootloader 与 cloud-init 策略的 UEFI/GPT 磁盘，这些都不是无固件的 Linux direct boot 所需要的。

## 内核策略

两个产物都启动与 Alpine 相同的 `build/vmlinux`。这个内核提供 Ubuntu 用户态在这台机器上需要的能力：

- Linux direct boot 与 Intel MP tables，不使用 ACPI；
- devtmpfs、procfs、sysfs 与 tmpfs；
- virtio-mmio 块、网络、控制台与文件系统设备；
- ext4、EROFS 与 overlayfs；
- 内存与进程数 cgroup，以及客户机程序可以使用的 PID、mount、UTS 与网络命名空间。

内核补丁加入 xe9 早期/交互控制台与共享 virtio-mmio 中断状态，避免 HVC 控制台在中断与轮询线程并发读取时丢失输入，并防止调度器在一次宿主挂起后给运行中的任务记上超过一秒的运行时间。Hyper-V 客户机支持被收敛到时间 ABI 的 reference time：reference TSC page 失效时内核停止，而不是读取一个微虚拟机不会提供的计数器。

客户机配置只启用机器配置档需要的功能，省略 PCI、user、IPC、time 命名空间、fanotify、SquashFS、swap 与 crypto API。模块支持只为严格模块内存保护而启用；NVX 不提供模块，`/init` 会在启动其他进程前禁用模块加载。因此 Ubuntu 支持是 **NVX 内核策略下的 Ubuntu 用户态**，不是对所有 Ubuntu 工作负载的兼容承诺。

## Root 文件系统构建器

构建器为两个产物准备一棵树，可在 Linux 原生运行，也可在 Docker 构建中运行，两者使用同一套逻辑。输入固定：

- **Ubuntu Base** 26.04.1 amd64，按 URL 与 SHA-256 固定；`SOURCE-MANIFEST.json` 重复这个 pin，`scripts/nvx.py verify` 会在不一致时失败。
- **补充包**来自 `ubuntu/packages.lock.json`，加入 `busybox-static`、`iputils-ping`、`net-tools` 与 `netcat-openbsd` 及其依赖，使通用 `/init` 无需修改即可工作。每个条目记录精确 URL、SHA-256、版本、架构、源包与依赖；构建器从不从在线软件源解析包。

构建器会：

1. 拒绝不保留 POSIX 权限的工作目录，例如 WSL 下的 Windows 盘；
2. 校验 base 归档摘要，用自己的解包器提取，拒绝绝对路径、父目录逃逸、越界链接、设备节点、FIFO、socket 以及不同类型的重复路径；
3. 检查 `/etc/os-release` 与固定发行版一致；
4. 校验并解包每个补充 `.deb`，记录到包数据库；从不运行 maintainer scripts；
5. 在存在 Python 标准库时按 maintainer scripts 的方式字节编译，使只读 root 不必每次启动重新编译；
6. 以固定模式创建 `/root`、`/tmp`、`/run` 与 `/nonexistent`，为空 `/etc/resolv.conf` 留位，并建立 `nc`、`netcat`、`mdev` 等链接；
7. 移除包缓存、日志、临时文件、machine ID、随机种子与 SSH host key；
8. 要求一个 `root` 账户、UID 65534 的 `nobody` 账户与 `/nonexistent` home、`nogroup` 组，以及 usr-merged 的 `/bin`、`/sbin`、`/lib`、`/lib64` 链接；
9. 安装 `guest/common` 与 `guest/ubuntu` 的脚本，以及 `nvx` 包的十个静态客户机程序。

构建器从不在宿主执行 Ubuntu 树中的二进制。产物以 root 所有权、固定时间戳与稳定文件顺序打包，因此相同输入应生成相同字节。

## Ubuntu initramfs

Ubuntu initramfs 在机器层与 Alpine 一样启动：OpenVMM 通过 Linux direct MP-table loader 加载内核与 initramfs，通用 `/init` 以 PID 1 运行。它禁用模块加载、执行时间 ABI 启动步骤，然后运行 `nvx_exec` 工作负载、挂载 HostFs 共享并配置静态网络，或打开交互式 shell。

Ubuntu 的 shell 是 Bash，其启动文件在准备好输入后打印 `NVX-GUEST-BOOT-OK: ubuntu`。默认内存 512 MiB，因为内核把 initramfs 解包到上限为内存一半的 tmpfs。

initramfs 支持控制台、`nvx_exec`、一次性与受管生命周期、静态 IPv4/IPv6、HostFs、SMP 与 blockless 快照，并遵守时间 ABI 的客户机义务。它与 Alpine、Azure Linux 一样在 `/sbin/nvx-*` 安装十个静态程序。

## Ubuntu 沙箱层

`build-distro-layer` 把准备好的树打包为 `ubuntu-distro.erofs`。它目前只接受 `--guest ubuntu`，没有 `--replace` 时拒绝覆盖已有层。打包前的元数据策略：

- 只允许普通文件、目录与符号链接；
- 清除 setuid 与 setgid；
- 不保留扩展属性，因此没有 file capabilities、ACL、安全标签或 overlay 属性；
- 没有 `/sbin/init`，也没有 `systemd` 包。

EROFS 文件系统 UUID 是层输入摘要的前 128 位。输入摘要是对 Ubuntu 发行版、架构、base 归档摘要、补充包摘要与客户机定制文件的域分离 SHA-256。层清单同时记录完整输入摘要、UUID 与产物 SHA-256，因此 UUID 从不被当作完整性证明。

该层在 Alpine 控制 initramfs 下作为只读 `distro` 层运行，上面是可写 scratch 磁盘。scratch 可以是一份 `ubuntu-smoke-scratch.ext4` 模板的副本，或用 `build-scratch-template` 格式化的新 ext4 镜像。

沙箱 init `nvx-init` 是静态二进制，自己在 VM root 中以普通进程运行每次执行。执行共享 nvx-init 的 mount、PID、UTS 命名空间与客户机网络命名空间；工作负载使用固定非 root 身份，默认 `65534:65534`，没有补充组、capabilities，并设置 `no_new_privs`。沙箱拒绝 systemd 入口，也拒绝清单中列有 `systemd` 包的发行版层；systemd 需要单独的兼容配置档。

## 来源与验证

每个 Ubuntu 产物旁边有包清单：`initramfs-ubuntu.cpio.gz.packages.json` 与 `ubuntu-distro.erofs.manifest.json`。它们记录发行版、架构、root 文件系统摘要、输入摘要、产物摘要与 NVX helper。每个包条目记录二进制包与源码包版本、许可证文件、补充 `.deb` 摘要，以及它来自 Ubuntu Base 还是 lock。

发布暂存会拒绝与产物或当前输入不匹配的清单。平台发布包在 `guest/` 下携带四个 Ubuntu 文件与 scratch 模板；`nvx download` 安装全部文件，`run --guest ubuntu` 在 initramfs 缺失时失败，不会回退到 Alpine。

CI 在输入变化时构建 Ubuntu 产物与 scratch 模板，并重建两次比较摘要。微虚拟机测试在每个后端运行 Ubuntu 的启动、身份、控制台、生命周期、网络与文件系统快照场景；Linux/KVM 还运行更广的生命周期、网络快照、SMP、快照与工作负载身份场景。Ubuntu 不参与性能门禁。

## 完整 systemd 用户态（提案）

完整 OS 配置档可以让 NVX 内核启动一个可写 ext4 root 磁盘，并以 systemd 作为 PID 1。它需要单独的 root 磁盘角色设计、systemd 与 udev 打包、从 `virtnet_*` token 配置网络、控制台登录、就绪与干净关机、可变 root 快照，以及特权外层客户机的安全预期。目前没有实现。
