---
title: NVX crate
description: nvx Rust crate 的 feature、模块、客户机程序与测试边界。
group: use
order: 7
---

`nvx` 既是包名，也是库名。库提供运行 OpenVMM 微虚拟机所需的机制与值类型；包内的二进制是 NVX 自己的程序，对外只暴露一个隐藏的 `main`。包不放在代码库根的 workspace 中，因为它会与嵌套的 `openvmm/` workspace 相互影响，所以它有自己的 `nvx/Cargo.lock`。

crate 以 preview 形式发布到 crates.io，API 可能在任意版本变化。需要固定版本时使用精确要求：

```toml
[dependencies]
nvx = "=0.2.0-alpha.1"
```

Cargo 会把 `nvx = "0.2.0-alpha.1"` 解析到 `0.2.0` 的最新预发布版，因此要固定一个版本必须写 `=`。

## Feature

| Feature | 内容 |
| --- | --- |
| `host`（默认） | `host` 模块，包含宿主侧的运行时、VM、快照、恢复与网络/文件系统下沉；启用 `serde`。 |
| `guest` | Linux 客户机的 `guest` 模块与十个客户机程序，使用 `guest` profile 构建静态 `x86_64-unknown-linux-musl` 可执行文件。 |
| `serde` | `net::Ipv4Cidr` 的 serde 形式。 |
| `agent` | `host::agent`：分层 root 的客户机代理客户端；启用 `host`。 |
| `cli` | NVX 自己的 `nvx` 二进制；不增加库 API，启用 `host` 与 `agent`。 |
| `testing` | `nvx-fake-openvmm` 测试二进制；不增加 API。 |

没有默认 feature 时，crate 只保留 `protocol`、`guest_restore`、`net`、`uuid` 与错误类型；启用 `serde` 时只依赖 `serde`，启用 `guest` 时依赖 `nix` 与 `getrandom`。

## 模块

| 模块 | 作用 |
| --- | --- |
| `nvx::protocol` | 宿主与客户机共享的 payload 与启动 token，例如 `MAPS`；控制台的 NVXS 会话与 NVXC 保持私有。 |
| `nvx::guest_restore` | 分层 root 的客户机恢复记录、规范编码，以及 Ready 报告。 |
| `nvx::net` | CIDR 网络与减法、主机名、客户机地址与网关。 |
| `nvx::uuid` | GPT 磁盘与文件系统的 UUID，规范文本与 GPT 布局。 |
| `nvx::Error` | 错误、`ErrorKind` 与 `Result`；CLI 打印稳定错误码。 |
| `nvx::host::runtime` | `Runtime`：每次启动共享的运行时文件、身份、hypervisor 与探测、启动选项。 |
| `nvx::host::vm` | 私有 VM 目录、冷启动/捕获/恢复准备、受拥有的启动命令、验证过的分离启动、确认停止、控制与 console 连接。 |
| `nvx::host::agent` | `Agent`：客户机代理客户端，映射宿主路径、运行工作负载、停止 VM。 |
| `nvx::host::snapshot` | 严格私有快照、退出后完成捕获、验证元数据、VM 兼容性、捕获的 NIC 地址与时间契约。 |
| `nvx::host::config` | `VmConfig` 与 `CaptureConfig`：纯配置、冷启动内核/OpenVMM 参数、长度检查与捕获身份。 |
| `nvx::host::restore` | 由调用方驱动的恢复，直到 Ready，不依赖 I/O 或时钟；以及 peer-verified restore-ready listener。 |
| `nvx::host::network` | 把网络姿态下沉为 OpenVMM 选项的唯一实现。 |
| `nvx::host::filesystem` | 通过 virtio-fs 导出的宿主路径计划、检查与下沉，以及客户机路径约定。 |
| `nvx::host::process` | 对 OpenVMM 进程的验证引用，用于等待与结束。 |
| `nvx::host::report` | OpenVMM 的 outcome report。 |
| `nvx::guest` | 客户机侧库，以及 NVX 自己的客户机程序。 |
| `nvx::guest::mappings` | 宿主映射与映射表，供任意客户机 init 或代理使用。 |
| `nvx::guest::control` | 客户机侧的 `Connection`：在控制台上与宿主程序交换有序字节。 |
| `nvx::guest::terminal` | 客户机代理提供会话的终端。 |
| `nvx::guest::time` | x86_64：时间 ABI v1 的启动步骤，作为调用方进程中的类型化调用。 |
| `nvx::guest::snapshot` | x86_64：有界 Fresh 捕获、内联恢复修复与分阶段失败处置。 |
| `nvx::guest::restore` | x86_64：每个 clone 的无 fence 客户机恢复。 |
| `nvx::guest::reseed` | 恢复的新鲜熵，以及内核随机数生成器的重播。 |

模块依赖图见[模块图](/docs/modules/)，完整 API 契约见 crate 的 rustdoc。

## 客户机程序

`guest` feature 为每个程序构建一个二进制，全部由 `nvx::guest` 中对应模块的隐藏 `main` 驱动。Alpine、Ubuntu 与 Azure Linux 镜像在既有的 `/sbin/nvx-*` 路径放全部十个：

| 程序 | 作用 |
| --- | --- |
| `nvx-console-pending DEVICE` | 打印设备上等待读取的字节数，例如控制台。 |
| `nvx-mmio-write ADDRESS VALUE` | 通过 `/dev/mem` 在物理地址写入 32 位值（x86_64）。 |
| `nvx-reseed [--generation-only] SEED_FILE [PREVIOUS]` | 从 seed 文件重播内核熵并检查 VM generation ID；`--sample` 打印随机样本。 |
| `nvx-exit [CODE]` | 通过 OpenVMM 的 `0x604` 控制端口以 8 位状态停止 VM（x86_64）。 |
| `nvx-device-io file ...` | 文件与 UDP 往返基准辅助程序，输出一行 JSON；`map` 通过共享映射写入文件。 |
| `nvx-managed-agent CONTROL_TTY ROOTFS HOSTNAME UID GID USER HOME` | 提供受管控制会话并监督顺序工作负载（x86_64）。 |
| `nvx-ingress [inherit|start] GATEWAY_IPV4` | 向可移植网络网关宣告可到达的 TCP/UDP 端口。 |
| `nvx-time [--report-only] COMMAND` | 执行时间 ABI v1 一致性检查、恢复后修复、发布状态并运行守护进程（x86_64）。 |
| `nvx-time-probe latency|warp|clock ...` | 诊断时钟读取延迟、跨 CPU TSC 偏移、时钟事件与 MSR。 |
| `nvx-init TIME_DAEMON [ANNOUNCER]` | 从分层 root 的早期启动接管 PID 1，收集子进程状态并在 `sync` 后结束 VM（x86_64）。 |

每个二进制的命令行、退出状态与字节输出都是兼容契约。`nvx-init` 在恢复平台捕获后保留一次客户机恢复；它从 restore packet 读取记录，应用 root 与网络、挂载运行时、按需启动 announcer，并在宿主请求 Ready 前完成。

## 构建与测试

包的二进制按 feature、profile 与 target 构建：

| 二进制 | Feature | Profile / target |
| --- | --- | --- |
| `nvx` | `cli` | `release`；Linux 静态 musl，Windows 静态 CRT 的 MSVC。 |
| `nvx-fake-openvmm` | `testing` | 测试 profile，不随包发布。 |
| 十个客户机程序 | `guest` | `guest` profile，静态 `x86_64-unknown-linux-musl`。 |

`guest` profile 使用 `opt-level = "s"`、fat LTO、单 codegen unit、`panic = "abort"`、strip 与关闭增量编译，以得到小而无调试信息的静态程序。客户机构建会清空继承的 `RUSTFLAGS` 与 `CARGO_PROFILE_*`，确保 profile 按 manifest 生效。

测试覆盖公开 API、协议一致性向量、快照 key、客户机程序与 OpenVMM 的 fake 实现。CI 会对 Linux 与 Windows 的公开 API 快照做检查，也会用最旧支持的 Rust 版本构建 crate。具体测试布局见[持续集成](/docs/ci/)与 `nvx/README.md#testing`。
