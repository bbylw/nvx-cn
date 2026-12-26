---
title: 命令行
description: nvx CLI 与 scripts/nvx.py 的命令、选项、错误码和典型用法。
group: use
order: 5
---

NVX 有两个命令行入口，都从代码库根目录运行：

- `nvx` 运行微虚拟机与沙箱：`run`、`sandbox`、`snapshot capture`、`snapshot restore` 与 `download`。
- `scripts/nvx.py` 用 Python 3.10 或更新版本构建、测试、基准测试与打包 NVX。

本页使用 POSIX 写法。Windows 上改用 `nvx\target\release\nvx.exe` 与 `python scripts\nvx.py`。每个命令都接受 `-h` 或 `--help`，包括嵌套命令：

```console
nvx/target/release/nvx run --help
python3 scripts/nvx.py --help
python3 scripts/nvx.py performance gate --help
```

## nvx

`nvx` 是运行微虚拟机与沙箱的 Rust CLI。构建命令：

```bash
cargo build --release --locked --features cli \
  --manifest-path nvx/Cargo.toml --target-dir nvx/target
```

不传 `--root` 时，`nvx` 使用所在检出的 `build/` 与 `openvmm/target/release/`。发布包中的 `bin/nvx` 使用发布包自己的产物。修改 `nvx/` 后要重新构建。

`nvx` 的沙箱与快照保存在命令指定的 `--state-dir` 与 `--store-dir` 中，格式属于当前版本，不保证跨版本读取，也不自动迁移。升级时使用新的状态目录重新 provision 与捕获。

### 错误码

错误输出为 `error[CODE]: MESSAGE`，退出状态 1；用法错误输出解析器用法后跟 `PROG: error[CODE]: MESSAGE`，退出状态 2。`CODE` 是稳定标识，消息可变。常见错误码：

| 错误码 | 含义 |
| --- | --- |
| `argument-unrecognized` | 命令不认识某个参数或选项。 |
| `argument-missing` | 缺少必需参数或选项值。 |
| `argument-invalid` | 参数值不合法，例如不在允许集合内或不是数字。 |
| `unsupported` | 选项组合、值或策略无法被 NVX 接受或执行。 |
| `unavailable` | 缺少依赖，例如 hypervisor、发布包、镜像或不受支持的宿主。 |
| `artifact-missing` | OpenVMM、内核或 initramfs 不存在，或没有可用的产物根。 |
| `sandbox-not-provisioned` | `--state-dir` 不存在、不是普通目录，或没有配置。 |
| `sandbox-provisioned` | 沙箱已经 provision，或 deprovision 期间被重新 provision。 |
| `sandbox-not-running` | `exec` 或 `stop` 发现沙箱 VM 没有运行。 |
| `sandbox-running` | `start` 或 `deprovision` 发现 VM 或启动仍在运行。 |
| `sandbox-exited` | OpenVMM 在没有 `stop` 的情况下退出；`start` 可以重新启动。 |
| `sandbox-busy` | 另一条生命周期转换或 `exec` 持有锁，等待超时。 |
| `runtime-mismatch` | VM 的运行时身份与产物不同，只能 `stop`。 |
| `format-unsupported` | 记录或报告格式不是当前构建可读的版本。 |
| `exited` | OpenVMM 退出，消息会给出 outcome report 的类别与状态。 |
| `exec-refused` | 客户机代理拒绝工作负载，例如工作目录不可用。 |
| `workload-withheld` | 监督者在 `--block-fd` 结束前没有读到字节，工作负载没有运行。 |
| `timed-out` | 某个截止时间已过。 |
| `io` | 宿主 I/O 失败，或记录的 state 不可读/损坏。 |
| `not-found` | 命令指定的其他状态不存在。 |

### run

```text
nvx run
    [--guest {alpine,ubuntu,azurelinux}]
    [--hypervisor {auto,whp,kvm,mshv}]
    [--machine {microvm}]
    [--memory-mib MIB]
    [--processors {1,2,4,8}]
    [--cpu-profile ID]
    [--mount GUEST_TARGET,HOST_PATH[,ro|rw]]...
    [--mount-deny HOST_PATH]...
    [--mount-allow HOST_PATH]...
    [--mount-write HOST_PATH]...
    [--mount-owner {vmm,caller}]
    [--net IPV4/PREFIX]
    [--network-profile {portable}]
    [--network-egress {allow,deny}]
    [--network-ingress {allow,deny}]
    [--network-egress-allow CIDR[:PROTOCOL[:PORT[-PORT]]]]...
    [--network-egress-deny CIDR[:PROTOCOL[:PORT[-PORT]]]]...
    [--network-egress-policy-file PATH]
    [--host-loopback {allow,deny}]
    [--network-proxy IPV4:TCP-PORT]
    [--host-loopback-forward PROTOCOL:HOST_PORT:GUEST_PORT]...
    [--outcome-report PATH]
    [--cmdline TEXT]
    [--restore-snapshot NAME --store-dir PATH --state-dir PATH]
    [--layer ROLE,PATH,IMAGE_UUID]...
    [--layer-format {erofs,gpt}]
    [--scratch PATH]
    [--upper {scratch,ram}]
    [--ram-upper-percent PERCENT]
    [--entrypoint PATH]
    [--arg VALUE]...
    [--hostname NAME]
    [--workload-user UID:GID]
    [--timeout SECONDS]
    [--dry-run]
```

| 选项 | 默认值 | 说明 |
| --- | --- | --- |
| `--guest` | `alpine` | 选择 Alpine、Ubuntu 或 Azure Linux 用户态；恢复快照时拒绝此选项。 |
| `--hypervisor` | `auto` | Windows 选 WHP，其他平台选 KVM；可以在 Linux 上显式选 MSHV。 |
| `--machine` | `microvm` | 固定拓扑微虚拟机，共享状态边沿中断。 |
| `--memory-mib` | 按用户态 | Alpine 128，Ubuntu/Azure Linux 512；恢复默认 256，且必须是 128 的倍数。 |
| `--processors` | `1` | 1、2、4 或 8；恢复使用快照在线的处理器。 |
| `--cpu-profile` | `auto` | 内置配置档、`host` 开发配置档或 `auto`。 |
| `--mount` | 无 | 把宿主目录或单个文件映射到客户机目标，末尾追加 `ro` 或 `rw`。 |
| `--net` | 无 | 静态 IPv4 地址与前缀；需要同时指定 `--network-profile portable`。 |
| `--network-egress` | `allow` | 默认出站策略；允许用 `--network-egress-allow` 添加规则，拒绝优先。 |
| `--network-ingress` | `deny` | 默认入站策略；`allow` 发布客户机监听端口。 |
| `--host-loopback` | 由映射决定 | 控制客户机与宿主回环之间的访问。 |
| `--network-proxy` | 无 | 代理专用网络；要求出站与回环都拒绝。 |
| `--restore-snapshot` | 无 | 从命名快照一次性恢复；需要 `--store-dir` 与 `--state-dir`。 |
| `--layer` | 无 | 恢复时附加 `distro` 镜像；格式由 `--layer-format` 指定，默认 EROFS。 |
| `--upper` | `scratch` | `scratch` 使用 ext4 镜像，`ram` 使用 tmpfs。 |
| `--entrypoint` | `/bin/sh` | 恢复或沙箱工作负载的绝对入口。 |
| `--workload-user` | `65534:65534` | 非 root 工作负载身份。 |
| `--timeout` | `60` | 控制请求与 VM 退出的秒数。 |
| `--dry-run` | 关闭 | 只打印生成的 OpenVMM 命令，不启动；恢复拒绝。 |

`nvx run` 会先检查选项，打印冷启动的 OpenVMM 命令，然后在一个私有临时 VM 目录中运行。控制台 `hvc1` 接到标准输入输出，内核早期日志通过 `hvc0` 进入标准错误。错误状态 1，用法错误 2，Ctrl-C 130，否则返回 OpenVMM 的状态。

### sandbox

```text
nvx sandbox
    [{run,provision,start,exec,stop,deprovision}]
    [--layer ROLE,PATH,IMAGE_UUID]
    [--layer-format {erofs,gpt}]
    [--scratch PATH]
    [--upper {scratch,ram}]
    [--state-dir PATH]
    [--entrypoint PATH]
    [--arg VALUE]...
    [--hostname NAME]
    [--workload-user UID:GID]
    [--memory-mib MIB]
    [--processors {1,2,4,8}]
    [--timeout SECONDS]
    [--wait SECONDS]
    [--exec-timeout-ms MILLISECONDS]
    [--cwd GUEST_PATH]
    [--isolate] [--memory-max BYTES] [--pids-max N]
    [--environment KEY=VALUE]...
    [--environment-file PATH]
    [--inherit-default-environment]
    [--hypervisor {auto,whp,kvm,mshv}]
    [--cpu-profile ID]
    [--mount GUEST_TARGET,HOST_PATH[,ro|rw]]...
    [--mount-deny HOST_PATH]...
    [--mount-allow HOST_PATH]...
    [--mount-write HOST_PATH]...
    [--mount-owner {vmm,caller}]
    [--net IPV4/PREFIX]
    [--network-profile {portable}]
    [--network-egress {allow,deny}]
    [--network-ingress {allow,deny}]
    [--network-egress-allow CIDR[:PROTOCOL[:PORT[-PORT]]]]...
    [--network-egress-deny CIDR[:PROTOCOL[:PORT[-PORT]]]]...
    [--network-egress-policy-file PATH]
    [--host-loopback {allow,deny}]
    [--network-proxy IPV4:TCP-PORT]
    [--host-loopback-forward PROTOCOL:HOST_PORT:GUEST_PORT]...
    [--outcome-report PATH]
    [--json-status-fd FD]
    [--block-fd FD]
    [--cmdline TEXT]
    [--dry-run]
```

| 操作 | 说明 |
| --- | --- |
| `run` | 启动临时 VM，运行一次工作负载，结束后删除 VM 目录；不保留状态。 |
| `provision` | 记录沙箱配置，不启动 VM；需要 `--layer` 与 `--state-dir`。 |
| `start` | 启动已 provision 的沙箱，等待客户机 Ready。 |
| `exec` | 在运行中的沙箱执行一个工作负载，输出流式返回。 |
| `stop` | 请求客户机停止 VM，并在超时后终止进程。 |
| `deprovision` | 结束 VM 并删除沙箱状态目录。 |

`--layer` 只接受一个 `distro` 镜像；`--layer-format` 必须显式指定 `erofs` 或 `gpt`，不探测文件内容。`--scratch` 必须是一个独立的预格式化 ext4 镜像，不能与 distro 层相同。`--upper ram` 使用 tmpfs，默认上限为内存的 50%，可用 `--ram-upper-percent` 调整到 1–90。

`--isolate` 把执行放进新的 PID、UTS、mount 命名空间，并拥有私有 `/proc`。`--memory-max` 与 `--pids-max` 创建 cgroup 限制；无法应用限制时工作负载不会启动。环境变量默认继承客户机默认环境；提供 `--environment` 或 `--environment-file` 时会替换，除非加上 `--inherit-default-environment`。

### snapshot capture

```bash
nvx/target/release/nvx snapshot capture baseline \
  --store-dir /private/snapshots \
  --hypervisor kvm
```

捕获一台没有工作负载或分层 root 的 VM，启动资源默认 1 个 vCPU、256 MiB。`--image-capacity-mib` 默认 1024，`--scratch-mib` 默认 64。`--processor-capacity` 与 `--memory-capacity-mib` 可以预留更大的恢复容量；启动内存与容量必须是 128 MiB 的倍数。

只有成功捕获并且 VMM 在 `--timeout` 内退出的快照才会发布，目录只包含 `key.bin`、`snapshot.json` 与 `openvmm/`。已存在的名字不会被替换。`--net` 是唯一让快照带有 NIC 的方式；该 NIC 使用完整拒绝策略，避免把策略写进快照。

### snapshot restore

```bash
nvx/target/release/nvx snapshot restore baseline \
  --store-dir /private/snapshots \
  --state-dir /private/sandboxes/restored \
  --layer distro,/images/distro.erofs,UUID \
  --upper ram \
  --hypervisor kvm
```

`snapshot restore` 用 `sandbox provision` 的选项创建一个受管沙箱，然后从快照启动。恢复只能使用捕获它的后端，且快照的运行时身份必须与当前产物一致。镜像必须能放进快照的占位容量；scratch 上层必须与休眠 scratch 等长。每次启动都会重新安装网络策略。

### download

```text
nvx download
    [--repository OWNER/REPOSITORY]
    [--hypervisor {auto,whp,kvm,mshv}]
```

`download` 把发布包安装到检出的 `build/` 与 `openvmm/target/release/`，不会替换 `nvx` 本身。它先查找检出提交对应的开发发布，再回退到最近的第一父提交祖先。最多检查 20 个提交，每个一次 GitHub API 请求。

安装会校验包大小、成员名与 `SHA256SUMS`，全部成功或全部不安装。`--repository` 默认 `microsoft/nvx`，`--hypervisor` 默认 `auto`。

## scripts/nvx.py

构建、测试、基准、打包与源码收集由 Python CLI 驱动。常用命令：

| 命令 | 说明 |
| --- | --- |
| `init` | 初始化 OpenVMM 子模块及其嵌套子模块。 |
| `verify` | 校验源码、固定输入与子模块。 |
| `build-guest` | 构建 Linux 内核与选定客户机产物。 |
| `build-openvmm` | 构建 OpenVMM 发布版。 |
| `build` | 构建客户机产物与 OpenVMM。 |
| `build-guest-binaries` | 构建并摘要十个 Rust 客户机程序。 |
| `check-guest-binaries` | 针对 musl lint 与测试客户机程序。 |
| `test-guest-binaries` | 用预构建二进制运行 musl 集成测试。 |
| `download` | 安装检出或祖先提交对应的发布包。 |
| `benchmark` | 运行 OpenVMM 基准协调器。 |
| `performance` | 收集、校验、门禁并持久化性能结果。 |
| `doctor` | 检查宿主是否满足 NVX 时间 ABI。 |
| `test-microvm` | 运行真实 hypervisor 上的微虚拟机场景。 |
| `test-adversarial` | 运行 Copilot 驱动的对抗性测试活动。 |
| `package` | 暂存二进制分发内容。 |
| `archive-release` | 从暂存内容生成确定性归档。 |
| `collect-sources` | 实体化 Linux、Alpine 与 Ubuntu 的对应源码。 |

完整命令列表与每个选项的默认值由 `python3 scripts/nvx.py --help` 与对应子命令的 `--help` 给出。CI 的变更分类、产物交接、发布与覆盖率命令也在同一 CLI 中，见[持续集成](/docs/ci/)。

## CPU 配置档

默认 `--cpu-profile auto` 会选择宿主 CPU 的内置配置档。内置配置档覆盖四个 Intel 代次以及 AMD EPYC Milan、Genoa 与 Turin。没有匹配项时，Intel 或 AMD 宿主回退到从宿主派生的开发配置档，并在每次冷启动时打印 `NVX-CPU-PROFILE-FALLBACK:`。可以用 `--cpu-profile host` 显式选择开发配置档。

其他厂商的 CPU 没有配置档。虚拟机监控程序不支持内置配置档时，OpenVMM 会以 `E_PROFILE_UNSUPPORTED` 失败；没有宿主配置档可用时以 `E_PROFILE_HOST_UNKNOWN` 失败。基准测试只使用内置配置档，不使用开发配置档。
